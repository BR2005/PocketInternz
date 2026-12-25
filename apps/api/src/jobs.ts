import { Queue, Worker } from "bullmq";
import { stages, Report } from "@pocket/shared";
import { z } from "zod";
import { db, setting, Sql } from "./db";
import { env, local, mode, limits, redisUrl } from "./config";
import { put, read, remove, compress } from "./storage";
import { pending, score } from "./score";
import { notify } from "./mail";
import sharp from "sharp";
export async function decision(
  q: Sql,
  id: string,
  status: Report["status"],
  marks: number | null,
) {
  const s = await q.one(
    "update submissions set status=$2 where id=$1 returning enrollment_id,task_id",
    [id, status],
  );
  const e = await q.one("select * from enrollments where id=$1 for update", [
    s.enrollment_id,
  ]);
  await q.many(
    "update evaluation_jobs set status=$2,stage=$3,updated_at=now() where submission_id=$1",
    [id, status === "MANUAL_REVIEW" ? "MANUAL_REVIEW" : "DONE", status],
  );
  await q.many(
    "update task_progress set passed=$3,score=$4,updated_at=now() where enrollment_id=$1 and task_id=$2",
    [e.id, s.task_id, status === "PASSED", marks],
  );
  await notify(
    q,
    e.user_id,
    status === "MANUAL_REVIEW"
      ? "Manual review pending"
      : status === "PASSED"
        ? "Evaluation completed"
        : "Resubmission required",
    "Open My Tasks to view the current result and feedback.",
  );
  if (
    !(await q.one(
      "select 1 from task_progress where enrollment_id=$1 and not passed",
      [e.id],
    ))
  ) {
    await q.many(
      "update enrollments set status='COMPLETED',completed_at=coalesce(completed_at,now()) where id=$1",
      [e.id],
    );
    if (!e.completed_at)
      await notify(
        q,
        e.user_id,
        "Program completed",
        "All tasks passed. Your optional certificate is available in Certificates.",
      );
  } else if (e.completed_at)
    await q.many(
      "update enrollments set status='ACTIVE',completed_at=null where id=$1",
      [e.id],
    );
}
const eventSchema = z.object({
  stage: z.number().int().min(0).max(6).optional(),
  review: z.string().optional(),
  retry: z.string().optional(),
  checks: z.record(z.string(), z.boolean()).optional(),
  captures: z
    .record(z.enum(["desktop", "tablet", "mobile"]), z.string().max(3500000))
    .optional(),
  errors: z.array(z.string()).optional(),
  http: z.number().int().optional(),
  finding: z.unknown().optional(),
  usage: z
    .object({
      tokens: z.number().int().nonnegative(),
      model: z.string(),
      cost: z.number().nonnegative().nullable(),
    })
    .optional(),
});
async function evaluate(id: string) {
  const s = await db.sql.one("select * from submissions where id=$1", [id]);
  if (!["WD", "PY", "DS"].includes(s.policy.code))
    return pending("This domain requires staff evaluation.");
  if (
    mode === "MANUAL" ||
    !s.policy.aiConsent ||
    s.policy.evaluationMode !== mode
  )
    return pending("Staff review required.");
  if (!env.EVALUATOR_URL || !env.EVALUATOR_SECRET)
    return pending(
      "Local development · evaluator unconfigured. A staff member must review this submission.",
    );
  const reserved = await db.sql.one(
    "insert into ai_daily_usage(day,calls) values((now() at time zone 'UTC')::date,1) on conflict(day) do update set calls=ai_daily_usage.calls+1 where ai_daily_usage.calls<$1 returning calls",
    [limits.dailyAI],
  );
  if (!reserved)
    return pending("Daily AI quota reached. Staff review required.");
  const files = [];
  for (const f of await db.sql.many(
    "select * from submission_files where submission_id=$1 and kind not like 'capture%'",
    [id],
  ))
    files.push({
      kind: f.kind,
      data: (await read(f.object_key)).toString("base64"),
    });
  const r = await fetch(env.EVALUATOR_URL + "/evaluate", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.EVALUATOR_SECRET,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      mode,
      consent: true,
      policy: s.policy,
      description: s.description,
      url: s.url,
      repo: s.repo,
      dataset: s.dataset,
      files,
    }),
    signal: AbortSignal.timeout(145000),
  });
  if (!r.ok || !r.body) throw Error("Evaluator unavailable");
  let buffer = "",
    checks: Record<string, boolean> = {},
    uncertain = false,
    captured = false,
    diagnostics: Report["diagnostics"] = undefined;
  const decoder = new TextDecoder();
  for await (const bytes of r.body) {
    buffer += decoder.decode(bytes, { stream: true });
    if (buffer.length > 11000000) throw Error("Oversized evaluation");
    while (buffer.includes("\n")) {
      const pos = buffer.indexOf("\n"),
        evt = eventSchema.parse(JSON.parse(buffer.slice(0, pos)));
      buffer = buffer.slice(pos + 1);
      if (evt.stage !== undefined)
        await db.sql.many(
          "update evaluation_jobs set stage=$2,updated_at=now() where submission_id=$1",
          [id, stages[evt.stage]],
        );
      if (evt.retry) throw Error("Retry requested");
      if (evt.review) return { ...pending(evt.review), checks, diagnostics };
      if (evt.checks) checks = evt.checks;
      if (evt.captures) {
        captured = true;
        diagnostics = { http: evt.http ?? 0, errors: evt.errors ?? [] };
        uncertain = !!evt.errors?.length;
        for (const [name, b64] of Object.entries(evt.captures)) {
          const kind = "capture-" + name;
          if (
            !(await db.sql.one(
              "select 1 from submission_files where submission_id=$1 and kind=$2",
              [id, kind],
            ))
          )
            await put(
              db.sql,
              id,
              {
                kind,
                name: name + ".jpg",
                mime: "image/jpeg",
                data: await compress(
                  sharp(Buffer.from(b64, "base64"), {
                    limitInputPixels: 2000000,
                  }),
                ),
              },
              [],
            );
        }
      }
      if (evt.usage)
        await db.sql.many(
          "insert into ai_usage_logs(submission_id,model,tokens,cost_paise) values($1,$2,$3,$4)",
          [id, evt.usage.model, evt.usage.tokens, evt.usage.cost],
        );
      if (evt.finding)
        return {
          ...score(
            s.policy,
            evt.finding,
            checks,
            mode === "AI_ASSISTED" ||
              uncertain ||
              (s.policy.code === "WD" && !captured),
          ),
          diagnostics,
        };
    }
  }
  throw Error("Empty assessment");
}
export async function processJob(id: string) {
  const j = await db.tx(async (q) => {
    const job = await q.one(
      "update evaluation_jobs set status='RUNNING',updated_at=now(),attempts=attempts+1 where submission_id=$1 and status='QUEUED' returning attempts",
      [id],
    );
    if (job)
      await q.many("update submissions set status='RUNNING' where id=$1", [id]);
    return job;
  });
  if (!j) return;
  let report: Report;
  try {
    report = await evaluate(id);
  } catch {
    if (j.attempts < 3) {
      await db.sql.many(
        "update evaluation_jobs set status='QUEUED',stage='Retrying evaluation',updated_at=now() where submission_id=$1",
        [id],
      );
      return;
    }
    report = pending(
      "Evaluation unavailable after retries. Staff review required.",
    );
  }
  await db.tx(async (q) => {
    const a = await q.one(
      "insert into ai_evaluations(submission_id,report) values($1,$2) on conflict do nothing returning id",
      [id, JSON.stringify(report)],
    );
    if (!a) return;
    for (const [key, v] of Object.entries(report.breakdown))
      await q.many("insert into evaluation_criteria_results values($1,$2,$3)", [
        a.id,
        key,
        v,
      ]);
    await decision(q, id, report.status, report.score);
  });
}
async function maintain() {
  const q = db.sql;
  await q.many(
    "update evaluation_jobs set status='QUEUED' where status='RUNNING' and updated_at<now()-interval '5 minutes'",
  );
  await q.many(
    "update enrollments set status='EXPIRED' where status='ACTIVE' and deadline<now()",
  );
  await q.many("delete from refresh_tokens where expires<now()");
  for (const e of await q.many(
    "select * from enrollments where status='ACTIVE' and deadline<now()+interval '3 days'",
  ))
    await notify(
      q,
      e.user_id,
      "Upcoming deadline",
      "Your next program deadline is " +
        new Date(e.deadline).toISOString().slice(0, 10),
      e.id,
    );
  const retention = await setting("retention_days");
  for (const f of await q.many(
    "select f.* from submission_files f join submissions s on s.id=f.submission_id where s.status in ('PASSED','RESUBMIT') and f.created_at<now()-$1::integer*interval '1 day' limit 100",
    [retention],
  )) {
    await remove(f.object_key);
    await q.many("delete from submission_files where id=$1", [f.id]);
  }
}
export function jobs() {
  let queue: Queue | undefined,
    worker: Worker | undefined,
    busy = false;
  if (redisUrl && mode !== "MANUAL") {
    const url = new URL(redisUrl),
      connection = {
        host: url.hostname,
        port: Number(url.port || 6379),
        username: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        ...(url.protocol === "rediss:" ? { tls: {} } : {}),
      };
    queue = new Queue("assess", {
      connection: {
        ...connection,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
      },
    });
    queue.on("error", (e) =>
      console.warn("Optional Redis unavailable", e.name),
    );
    worker = new Worker("assess", (job) => processJob(job.data.id), {
      connection,
      concurrency: 2,
    });
    worker.on("error", (e) => console.error("Queue unavailable", e.name));
  }
  let next = 0;
  const timer = setInterval(
    async () => {
      if (busy) return;
      busy = true;
      try {
        if (Date.now() > next) {
          next = Date.now() + 900000;
          await maintain();
        }
        for (const { submission_id: id } of await db.sql.many(
          "select submission_id from evaluation_jobs where status='QUEUED' and (attempts=0 or updated_at<now()-attempts*interval '2 seconds') order by updated_at limit 10",
        )) {
          if (queue && worker?.isRunning())
            await queue
              .add(
                "review",
                { id },
                {
                  jobId: id,
                  removeOnComplete: true,
                  removeOnFail: true,
                  attempts: 3,
                  backoff: { type: "exponential", delay: 1500 },
                },
              )
              .catch(() => processJob(id));
          else await processJob(id);
        }
      } catch (e) {
        console.error("Queue cycle failed", (e as Error).message);
      } finally {
        busy = false;
      }
    },
    local ? 1000 : mode === "MANUAL" ? 60000 : 5000,
  );
  return async () => {
    clearInterval(timer);
    while (busy) await new Promise((r) => setTimeout(r, 100));
    await worker?.close();
    await queue?.close();
  };
}
