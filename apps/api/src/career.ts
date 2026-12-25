import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  NotFoundException,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { User } from "@pocket/shared";
import { z } from "zod";
import { db, audit } from "./db";
import { Protected, Me } from "./auth";
import { mode, env, limits } from "./config";

const url = z
  .url({ protocol: /^https$/ })
  .max(450)
  .or(z.literal(""));
const portfolio = z.object({
  name: z.string().trim().min(2).max(100),
  role: z.string().max(120),
  bio: z.string().max(900),
  education: z.string().max(600),
  experience: z.string().max(1500),
  skills: z.string().max(500),
  link: url,
  photo: url,
  projects: z
    .array(
      z.object({
        title: z.string().max(120),
        text: z.string().max(750),
        link: url,
      }),
    )
    .max(12),
});

@Controller("career")
export class Career {
  @Get("portfolio/:id") async portfolio(@Param("id") id: string) {
    const row = await db.sql.one(
      "select c.published from career_workspaces c join users u on u.id=c.user_id where u.active and c.public_id=$1",
      [id],
    );
    if (!row?.published) throw new NotFoundException("Portfolio unavailable");
    return row.published;
  }
  @Protected() @Get() async workspace(@Me() u: User) {
    return db.sql.one(
      `select u.invite_code,c.public_id,c.draft,
 (select count(*) from referrals r join users f on f.id=r.student where f.verified and r.inviter=u.id) joined,
 (select count(*) from referrals r where r.inviter=u.id and exists(select 1 from certificates cert join enrollments e on e.id=cert.enrollment_id where e.user_id=r.student and cert.status='VERIFIED')) completed
 from users u left join career_workspaces c on c.user_id=u.id where u.id=$1`,
      [u.id],
    );
  }
  @Protected() @Post("portfolio") async save(
    @Me() u: User,
    @Body() body: unknown,
  ) {
    const { action, data } = z
      .object({
        action: z.enum(["save", "publish", "unpublish"]),
        data: portfolio,
      })
      .parse(body);
    return db.tx(async (q) => {
      await q.many(
        "insert into career_workspaces(user_id) values($1) on conflict do nothing",
        [u.id],
      );
      const result = await q.one(
        `update career_workspaces set draft=jsonb_set(draft,'{portfolio}',$2::jsonb),updated_at=now(),
 public_id=case when $3='publish' then coalesce(public_id,gen_random_uuid()) when $3='unpublish' then null else public_id end,
 published=case when $3='publish' then $2::jsonb when $3='unpublish' then null else published end
 where user_id=$1 returning public_id`,
        [u.id, JSON.stringify(data), action],
      );
      if (action !== "save") await audit(q, u.id, "portfolio " + action, u.id);
      return result;
    });
  }
  @Protected()
  @Post("coach")
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async coach(@Me() u: User, @Body() body: unknown) {
    const { question, consent } = z
      .object({
        question: z.string().trim().min(4).max(600),
        consent: z.boolean().default(false),
      })
      .parse(body);
    const progress = await db.sql.one(
      `select p.title,p.skills,t.title task from enrollments e join programs p on e.program_id=p.id join task_progress r on r.enrollment_id=e.id join tasks t on t.id=r.task_id where e.user_id=$1 and e.status='ACTIVE' and not r.passed order by e.created_at desc,t.position limit 1`,
      [u.id],
    );
    const task = progress?.task || "a small project from the program catalog";
    let answer = /resume|cv|portfolio|recruit/i.test(question)
      ? "Turn " +
        task +
        " into a case study. Write a one-line goal, your contribution and a measured result. Add a working link in Portfolio and print the resume."
      : /job|opportun|apply|placement/i.test(question)
        ? "Use the opportunity finder to shortlist two openings. Compare the requirements against " +
          (progress?.skills.join(", ") || "your strongest skills") +
          " and attach a relevant work sample."
        : "Start with " +
          task +
          ". Pick one requirement and turn it into a testable example. Capture the output, then check it against the rubric before submitting.";
    let source = "Planning tips";
    if (
      consent &&
      mode !== "MANUAL" &&
      env.EVALUATOR_URL &&
      env.EVALUATOR_SECRET
    ) {
      const reserved = await db.sql.one(
        "insert into ai_daily_usage(day,calls) values((now() at time zone 'UTC')::date,1) on conflict(day) do update set calls=ai_daily_usage.calls+1 where ai_daily_usage.calls<$1 returning calls",
        [limits.dailyAI],
      );
      if (reserved)
        try {
          const response = await fetch(env.EVALUATOR_URL + "/coach", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env.EVALUATOR_SECRET,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ question, task, consent: true }),
            signal: AbortSignal.timeout(20000),
          });
          if (response.ok) {
            answer = z
              .string()
              .trim()
              .min(1)
              .max(3000)
              .parse(((await response.json()) as { answer: string }).answer);
            source = "Gemini";
          }
        } catch {
          // Local guidance stays available if the provider is unavailable.
        }
    }
    const entry = { question, answer, source };
    await db.tx(async (q) => {
      await q.many(
        "insert into career_workspaces(user_id) values($1) on conflict do nothing",
        [u.id],
      );
      const current = await q.one(
        "select draft from career_workspaces where user_id=$1 for update",
        [u.id],
      );
      const history = [...(current.draft.history || []), entry].slice(-15);
      await q.many(
        "update career_workspaces set draft=jsonb_set(draft,'{history}',$2::jsonb),updated_at=now() where user_id=$1",
        [u.id, JSON.stringify(history)],
      );
    });
    return entry;
  }
  @Protected() @Post("clear") async clear(@Me() u: User) {
    await db.sql.many(
      "update career_workspaces set draft=draft-'history' where user_id=$1",
      [u.id],
    );
    return { ok: true };
  }
}
