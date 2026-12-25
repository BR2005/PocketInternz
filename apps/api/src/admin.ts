import { limits, mode } from "./config";
import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { z } from "zod";
import { User, issuer } from "@pocket/shared";
import { Protected, Me, staff } from "./auth";
import { db, audit } from "./db";
import { catalog, saveTask, taskSchema } from "./catalog";
import { notify } from "./mail";
const text = z.string().trim().min(1).max(150);
const programSchema = z.object({
  id: z.uuid().optional(),
  title: text,
  slug: text.regex(/^[a-z0-9-]+$/),
  description: z.string().min(10).max(2000),
  code: z.string().regex(/^[A-Z]{2}$/),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  days: z.number().int().min(1).max(365),
  skills: z.array(text).min(1).max(20),
  outcomes: z.array(text).min(1).max(20),
  pass: z.number().int().min(1).max(100),
  price: z.number().int().min(0).max(10000000),
  thumbnail: z.url({ protocol: /^https$/ }).or(z.literal("")),
  type: z.enum(["Virtual job simulation", "Practical training"]),
  open: z.boolean(),
  published: z.boolean(),
});
const reports: Record<string, string> = {
  students:
    "select id,name,email,verified,active,created_at from users where role='STUDENT' order by created_at desc",
  enrollments:
    "select u.name,p.title,e.status,e.created_at,e.deadline,e.completed_at from enrollments e join users u on e.user_id=u.id join programs p on e.program_id=p.id order by e.created_at desc",
  payments:
    "select a.provider_id,o.test_payment,o.product,u.name,p.title,a.amount as amount_paise,a.refunded,a.status,a.created_at from payments a join payment_orders o on o.id=a.order_id join enrollments e on o.enrollment_id=e.id join users u on u.id=e.user_id join programs p on p.id=e.program_id order by a.created_at desc",
  certificates:
    "select c.credential,u.name,p.title,c.status,c.issued_at,c.revocation from certificates c join enrollments e on c.enrollment_id=e.id join users u on u.id=e.user_id join programs p on p.id=e.program_id order by c.issued_at desc",
  partners: "select name,approved,created_at from companies",
  notifications:
    "select u.name,n.subject,n.body,n.delivered,n.created_at from notifications n join users u on u.id=n.user_id order by n.created_at desc",
  inquiries:
    "select name,email,message,created_at from inquiries order by created_at desc",
  settings: "select * from platform_settings where key<>'tracks_seeded'",
  analytics:
    "select model,tokens,cost_paise,submission_id,created_at from ai_usage_logs order by created_at desc",
  audit:
    "select a.action,u.email,a.target,a.details,a.created_at from audit_logs a left join users u on u.id=a.actor order by a.id desc",
};
const summary = `select

(select count(distinct user_id) from enrollments where status='ACTIVE' and deadline>now()) active_students,
(select round(coalesce(sum(coalesce(bytes,2000000)),0)/1000000.0,2) from submission_files) evidence_mb_estimate,
(select count(*) from submission_files where bytes is null) legacy_files_estimated,
(select coalesce(sum(a.amount-a.refunded),0) from payments a join payment_orders o on a.order_id=o.id where o.test_payment=false and a.status in ('CAPTURED','PARTIAL_REFUND') and a.created_at>=date_trunc('month',now(),'UTC')) month_revenue,
(select coalesce(sum(calls),0) from ai_daily_usage where day=(now() at time zone 'UTC')::date) ai_requests_today,
(select count(*) from notifications where not delivered) unsent_notifications,

(select count(*) from users where role='STUDENT') students,
(select count(*) from enrollments where status='ACTIVE') active_enrollments,
(select count(*) from enrollments where status='COMPLETED') completed_programs,
(select count(*) from submissions where status in ('QUEUED','RUNNING','MANUAL_REVIEW')) pending_evaluations,
(select round(100*avg((status='PASSED')::int),1) from submissions where status in ('PASSED','RESUBMIT')) pass_percent,
(select count(*) from certificates) certificates_issued,
(select coalesce(sum(a.amount-a.refunded),0) from payments a join payment_orders o on a.order_id=o.id where o.test_payment=false and a.status in ('CAPTURED','PARTIAL_REFUND')) revenue,
(select sum(cost_paise) from ai_usage_logs) ai_expenses,
(select count(*) from ai_usage_logs where cost_paise is null) unpriced_calls,
(select round(100*count(c.credential)::numeric/nullif(count(*),0),1) from enrollments e left join certificates c on e.id=c.enrollment_id where e.status='COMPLETED') conversion_percent`;
@Protected()
@Controller("admin")
export class Admin {
  @Get("overview") async overview(@Me() u: User) {
    staff(u);
    return {
      ...(await db.sql.one(summary)),
      student_cap: limits.students,
      evidence_budget_mb: limits.storage,
      ai_daily_limit: limits.dailyAI,
      review_mode: mode,
      database_mb:
        (
          await db.sql
            .one(
              "select round(pg_database_size(current_database())/1000000.0,2) mb",
            )
            .catch(() => null)
        )?.mb ?? null,
    };
  }
  @Get("programs") programs(@Me() u: User) {
    staff(u);
    return catalog(db.sql, true);
  }
  @Get("reports/:name") async report(
    @Me() u: User,
    @Param("name") name: string,
  ) {
    staff(u);
    if (!Object.hasOwn(reports, name)) throw new NotFoundException();
    return db.sql.many(reports[name]);
  }
  @Post("programs") program(@Me() u: User, @Body() body: unknown) {
    staff(u);
    const v = programSchema.parse(body);
    if (v.slug === "python-programming" && v.code === "PY") v.price = 0;
    else if (v.price < 100)
      throw new BadRequestException(
        "Only Python Programming includes a free certificate",
      );
    return db.tx(async (q) => {
      if (
        v.published &&
        (!v.id ||
          !(await q.one("select id from tasks where program_id=$1", [v.id])))
      )
        throw new BadRequestException(
          "Save as draft and add tasks before publishing.",
        );
      if (
        v.id &&
        (await q.one(
          "select 1 from programs p join enrollments e on e.program_id=p.id where p.id=$1 and p.code<>$2",
          [v.id, v.code],
        ))
      )
        throw new ConflictException("Cannot change domain after enrollment");
      if (
        !(await q.one("select 1 from program_domains where code=$1", [v.code]))
      )
        throw new BadRequestException("Unknown domain");
      const r = await q.one(
        `insert into programs(id,title,slug,code,description,difficulty,days,skills,outcomes,pass,price,type,issuer,thumbnail,open,published) values(coalesce($1,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) on conflict(id) do update set title=$2,slug=$3,code=$4,description=$5,difficulty=$6,days=$7,skills=$8,outcomes=$9,pass=$10,price=$11,type=$12,thumbnail=$14,open=$15,published=$16 returning id`,
        [
          v.id ?? null,
          v.title,
          v.slug,
          v.code,
          v.description,
          v.difficulty,
          v.days,
          v.skills,
          v.outcomes,
          v.pass,
          v.price,
          v.type,
          issuer,
          v.thumbnail,
          v.open,
          v.published,
        ],
      );
      await audit(q, u.id, "program saved", r.id, v);
      return r;
    });
  }
  @Post("tasks/:program") task(
    @Me() u: User,
    @Param("program") program: string,
    @Body() body: unknown,
  ) {
    staff(u);
    const t = taskSchema.parse(body),
      id = z.object({ id: z.uuid().optional() }).parse(body).id;
    return db.tx(async (q) => {
      const p = await q.one("select * from programs where id=$1 for update", [
        program,
      ]);
      if (
        !p ||
        (id &&
          !(await q.one("select id from tasks where id=$1 and program_id=$2", [
            id,
            program,
          ])))
      )
        throw new NotFoundException();
      if (
        !(
          {
            WD: ["landing", "tasks", "shop"],
            PY: ["python"],
            DS: ["data"],
          } as Record<string, string[]>
        )[p.code]?.includes(t.strategy) &&
        !(["AI", "CS", "CC"].includes(p.code) && t.strategy === "static")
      )
        throw new BadRequestException(
          "Choose a strategy matching the program domain",
        );
      await saveTask(q, program, t, id);
      await audit(q, u.id, "task saved", program, t);
      return { ok: true };
    });
  }
  @Post("revoke/:id") revoke(
    @Me() u: User,
    @Param("id") id: string,
    @Body("reason") reason: string,
  ) {
    staff(u);
    const why = z.string().trim().min(8).max(500).parse(reason);
    return db.tx(async (q) => {
      const row = await q.one(
        "update certificates set status='REVOKED',revocation=$1 where credential=$2 and status='VERIFIED' returning enrollment_id",
        [why, id],
      );
      if (!row) throw new ConflictException("No active certificate");
      await audit(q, u.id, "revoke", id, { reason: why });
      return { ok: true };
    });
  }
  @Post("students/:id") student(
    @Me() u: User,
    @Param("id") id: string,
    @Body("active") active: boolean,
  ) {
    staff(u);
    return db.tx(async (q) => {
      if (
        !(await q.one(
          "update users set active=$1,version=version+1 where id=$2 and role='STUDENT' returning id",
          [z.boolean().parse(active), id],
        ))
      )
        throw new NotFoundException();
      await q.many("update refresh_tokens set used=true where user_id=$1", [
        id,
      ]);
      await audit(q, u.id, "student access", id, { active });
      return { ok: true };
    });
  }
  @Post("settings") settings(@Me() u: User, @Body() body: unknown) {
    staff(u);
    const v = z
      .object({
        key: z.enum(["daily_limit", "retention_days", "enrollment_gate"]),
        value: z.number().int().min(1).max(3650),
      })
      .parse(body);
    if (v.key === "enrollment_gate" && v.value > 2)
      throw new BadRequestException("Use 1 to open or 2 to pause");
    return db.tx(async (q) => {
      await q.many("update platform_settings set value=$1 where key=$2", [
        v.value,
        v.key,
      ]);
      await audit(q, u.id, "settings", v.key, v);
      return { ok: true };
    });
  }
  @Post("notifications") message(@Me() u: User, @Body() body: unknown) {
    staff(u);
    const v = z
      .object({
        email: z.email(),
        subject: text,
        body: z.string().min(2).max(1500),
      })
      .parse(body);
    return db.tx(async (q) => {
      const r = await q.one("select id from users where email=$1", [
        v.email.toLowerCase(),
      ]);
      if (!r) throw new NotFoundException();
      await notify(q, r.id, v.subject, v.body);
      await audit(q, u.id, "notification", r.id, { subject: v.subject });
      return { ok: true };
    });
  }
}
