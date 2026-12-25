import {
  Controller,
  Get,
  Post,
  Param,
  UseInterceptors,
  UploadedFiles,
  Res,
  Body,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { AnyFilesInterceptor } from "@nestjs/platform-express";
import { Response } from "express";
import { z } from "zod";
import { User, Program } from "@pocket/shared";
import { Protected, Me } from "./auth";
import { catalog, catalogQuery } from "./catalog";
import { db, setting } from "./db";
import { notify } from "./mail";
import { createOffer } from "./letters";
import { pending } from "./score";
import { local, mode, limits, supabase } from "./config";
import { read, remove, put, validate, signed } from "./storage";
export const submissionQuery = `select s.id,s.status,s.attempt,s.enrollment_id,s.task_id,s.created_at,s.description,s.url,s.repo,s.dataset,s.policy,t.title,j.stage,a.report,m.reason,m.score as review_score,
coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'kind',f.kind,'name',f.name)) from submission_files f where submission_id=s.id),'[]') files
from submissions s join tasks t on t.id=s.task_id join enrollments e on s.enrollment_id=e.id join evaluation_jobs j on j.submission_id=s.id left join ai_evaluations a on a.submission_id=s.id left join lateral (select reason,score from manual_reviews where submission_id=s.id order by id desc limit 1) m on true `;
export const credentialsQuery = `select c.credential,c.details->'simulated' as simulated,c.issued_at,c.status,c.enrollment_id,c.details->>'title' title,c.details->>'issuer' issuer,c.details->'skills' skills,case when p.consent then c.details->>'name' end as name from certificates c join enrollments e on e.id=c.enrollment_id join student_profiles p on p.user_id=e.user_id `;
@Controller()
export class Learning {
  @Get("programs") programs() {
    return catalog();
  }
  @Post("enroll/:id") @Protected() enroll(
    @Me() u: User,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { days } = z
      .object({ days: z.number().int().optional() })
      .parse(body ?? {});
    return db.tx(async (q) => {
      const gate = await q.one(
        "select value from platform_settings where key='enrollment_gate' for update",
      );
      if (gate.value !== 1)
        throw new ForbiddenException("Enrollment is temporarily paused");
      const capacity = await q.one(
        "select count(distinct user_id) n,bool_or(user_id=$1) member from enrollments where status='ACTIVE' and deadline>now()",
        [u.id],
      );
      if (!capacity.member && Number(capacity.n) >= limits.students)
        throw new ForbiddenException("Active student capacity reached");
      const p = await q.one(
        "select * from programs where id=$1 and published and open and exists(select 1 from tasks where program_id=$1) for update",
        [id],
      );
      if (!p) throw new ForbiddenException("Enrollment closed");
      const duration = days ?? p.days;
      if (
        duration !== p.days &&
        (!p.flexible || ![7, 15, 30, 45, 60].includes(duration))
      )
        throw new BadRequestException("Unsupported duration");
      const e = await q.one(
        "insert into enrollments(user_id,program_id,deadline,duration) values($1,$2,now()+$3::integer*interval '1 day',$3) on conflict do nothing returning id,deadline",
        [u.id, id, duration],
      );
      if (!e) throw new ConflictException("Already enrolled");
      await q.many(
        "insert into task_progress(enrollment_id,task_id) select $1,id from tasks where program_id=$2 order by position limit $3",
        [
          e.id,
          id,
          p.flexible && duration === 7
            ? 3
            : p.flexible && duration === 15
              ? 4
              : null,
        ],
      );
      await createOffer(q, e.id);
      await notify(
        q,
        u.id,
        "Enrollment confirmed",
        p.title +
          " · Your free offer letter is ready in My Internships. Submit all projects by " +
          new Date(e.deadline).toISOString().slice(0, 10) +
          ".",
      );
      return e;
    });
  }
  @Get("dashboard") @Protected() async dashboard(@Me() u: User) {
    const q = db.sql;
    const enrollments = await q.many(
      "select e.*,exists(select 1 from payment_orders o where o.enrollment_id=e.id and o.product='LOR' and o.status='REFUNDED') lor_refunded,exists(select 1 from program_letters l join payments a on a.id=l.payment_id join certificates c on c.enrollment_id=l.enrollment_id where l.enrollment_id=e.id and l.kind='LOR' and a.status in ('CAPTURED','PARTIAL_REFUND') and c.status='VERIFIED') lor_available from enrollments e where e.user_id=$1 order by e.created_at desc",
      [u.id],
    );
    const programs = await q.many<Program>(
      catalogQuery +
        " where p.id in (select program_id from enrollments where user_id=$1)",
      [u.id],
    );
    const progress = await q.many(
      "select tp.* from task_progress tp join enrollments e on tp.enrollment_id=e.id where e.user_id=$1",
      [u.id],
    );
    for (const e of enrollments) {
      const p = programs.find((p) => p.id === e.program_id)!;
      e.program = {
        ...p,
        days: e.duration ?? p.days,
        tasks: p.tasks
          .filter((t) => progress.some((r) => r.task_id === t.id))
          .map((t) => ({
            ...t,
            passed: progress.find((r) => r.task_id === t.id)?.passed,
          })),
      };
    }
    return {
      user: u,
      enrollments,
      submissions: await q.many(
        submissionQuery + " where e.user_id=$1 order by s.created_at desc",
        [u.id],
      ),
      certificates: await q.many(credentialsQuery + "where e.user_id=$1", [
        u.id,
      ]),
      notifications: await q.many(
        "select id,subject,body,seen,created_at from notifications where user_id=$1 order by created_at desc limit 100",
        [u.id],
      ),
      payments: await q.many(
        "select a.*,o.product,p.title from payments a join payment_orders o on o.id=a.order_id join enrollments e on e.id=o.enrollment_id join programs p on e.program_id=p.id where e.user_id=$1 order by a.created_at desc",
        [u.id],
      ),
    };
  }
  @Post("privacy/request") @Protected() async deletion(@Me() u: User) {
    await db.sql.many(
      "insert into inquiries(name,email,message) select $1,$2,'Account deletion requested by authenticated user' where not exists(select 1 from inquiries where email=$2 and message='Account deletion requested by authenticated user' and created_at>now()-interval '1 day')",
      [u.name, u.email],
    );
    return { ok: true };
  }
  @Post("notifications/read") @Protected() async seen(@Me() u: User) {
    await db.sql.many("update notifications set seen=true where user_id=$1", [
      u.id,
    ]);
    return { ok: true };
  }
  @Get("files/:id") @Protected() async file(
    @Param("id") id: string,
    @Me() u: User,
    @Res() res: Response,
  ) {
    const f = await db.sql.one(
      "select f.*,e.user_id from submission_files f join submissions s on f.submission_id=s.id join enrollments e on s.enrollment_id=e.id where f.id=$1",
      [id],
    );
    if (!f || (f.user_id !== u.id && !["ADMIN", "REVIEWER"].includes(u.role)))
      throw new NotFoundException();
    res.set("Cache-Control", "private,no-store");
    if (!local && supabase) {
      const upstream = await fetch(await signed(f.object_key), {
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      });
      if (!upstream.ok) throw new NotFoundException();
      return res.type(f.mime).send(Buffer.from(await upstream.arrayBuffer()));
    }
    if (!local) return res.redirect(await signed(f.object_key));
    res.type(f.mime).send(await read(f.object_key));
  }
  @Post("submit/:task")
  @Protected()
  @UseInterceptors(
    AnyFilesInterceptor({
      limits: {
        files: 8,
        fileSize: 5 * 1024 * 1024,
        fields: 6,
        fieldSize: 4096,
      },
    }),
  )
  async submit(
    @Me() u: User,
    @Param("task") task: string,
    @Body() body: unknown,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    const b = z
      .object({
        description: z.string().trim().min(20).max(2500),
        repo: z
          .string()
          .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/)
          .or(z.literal(""))
          .default(""),
        url: z
          .url({ protocol: /^https?$/ })
          .max(1000)
          .or(z.literal(""))
          .default(""),
        dataset: z.string().max(800).default(""),
        aiConsent: z.literal("on").optional(),
        authorized: z.literal("on").optional(),
      })
      .parse(body);
    const data: Awaited<ReturnType<typeof validate>>[] = [];
    for (const f of files) data.push(await validate(f));
    const has = (kind: string) => data.some((f) => f.kind === kind);
    const keys: string[] = [];
    try {
      return await db.tx(async (q) => {
        await q.many("select id from users where id=$1 for update", [u.id]);
        const e = await q.one(
          "select e.* from enrollments e join task_progress r on r.enrollment_id=e.id where r.task_id=$1 and e.user_id=$2 and e.status='ACTIVE' and not r.passed and deadline>now() for update",
          [task, u.id],
        );
        if (!e)
          throw new ForbiddenException("Task unavailable or deadline passed");
        const p = await q.one<Program>(catalogQuery + "where p.id=$1", [
            e.program_id,
          ]),
          t = p.tasks.find((t) => t.id === task)!;
        const count = await q.one(
          "select count(*) n from submissions s join enrollments e on e.id=s.enrollment_id where e.user_id=$1 and s.created_at>=date_trunc('day',now(),'UTC')",
          [u.id],
        );
        if (Number(count.n) >= (await setting("daily_limit", q)))
          throw new ForbiddenException(
            "Daily submission limit reached. Try again after 00:00 UTC.",
          );
        if (
          !has("output") ||
          (t.repo && !b.repo) ||
          (p.code === "WD" && (!b.url || !b.authorized || !has("terminal"))) ||
          (p.code === "PY" &&
            (!has("terminal") || (!has("source") && !b.repo))) ||
          (p.code === "DS" &&
            (!has("notebook") || !has("visualization") || !b.dataset.trim()))
        )
          throw new BadRequestException(
            "Include all required project evidence",
          );
        const prev = await q.one(
          "select attempt,status from submissions where enrollment_id=$1 and task_id=$2 order by attempt desc limit 1",
          [e.id, task],
        );
        if (prev && prev.status !== "RESUBMIT")
          throw new ConflictException("An attempt is already open");
        if (prev && prev.attempt >= limits.attempts)
          throw new ForbiddenException("Task attempt limit reached");
        const evaluationMode =
          b.aiConsent && t.strategy !== "static" ? mode : "MANUAL";
        const row = await q.one(
          "insert into submissions(enrollment_id,task_id,attempt,description,url,repo,dataset,policy) values($1,$2,$3,$4,$5,$6,$7,$8) returning id",
          [
            e.id,
            task,
            (prev?.attempt ?? 0) + 1,
            b.description,
            b.url,
            b.repo,
            b.dataset,
            JSON.stringify({
              ...t,
              pass: p.pass,
              code: p.code,
              evaluationMode,
              aiConsent: !!b.aiConsent,
            }),
          ],
        );
        for (const f of data) await put(q, row.id, f, keys);
        await q.many("insert into evaluation_jobs(submission_id) values($1)", [
          row.id,
        ]);
        if (evaluationMode === "MANUAL") {
          await q.many(
            "update submissions set status='MANUAL_REVIEW' where id=$1",
            [row.id],
          );
          await q.many(
            "update evaluation_jobs set status='MANUAL_REVIEW',stage='MANUAL_REVIEW' where submission_id=$1",
            [row.id],
          );
          await q.many(
            "insert into ai_evaluations(submission_id,report) values($1,$2)",
            [row.id, JSON.stringify(pending("Awaiting staff review."))],
          );
        }
        await notify(
          q,
          u.id,
          "Submission received",
          t.title + " has entered the evaluation queue.",
        );
        return row;
      });
    } catch (e) {
      await Promise.allSettled(keys.map(remove));
      throw e;
    }
  }
}
