import {
  Controller,
  Get,
  Param,
  Post,
  Req,
  Body,
  Headers,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  RawBodyRequest,
  NotFoundException,
} from "@nestjs/common";
import { Request } from "express";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";
import { letterPdf } from "./letters";
import { User, lorPrice } from "@pocket/shared";
import { Protected, Me } from "./auth";
import { db, Sql, audit } from "./db";
import { env, billing, local, required, testPayments } from "./config";
import { notify } from "./mail";
import { pdf } from "./certificates";
import { grade } from "./score";
import { randomBytes } from "crypto";
export function verifySignature(
  raw: Buffer | string,
  signature: string,
  secret: string,
) {
  const expected = createHmac("sha256", secret).update(raw).digest();
  if (
    !/^[a-f\d]{64}$/i.test(signature || "") ||
    !timingSafeEqual(expected, Buffer.from(signature, "hex"))
  )
    throw new ForbiddenException("Payment signature rejected");
}
async function razor(path: string, data?: object) {
  const response = await fetch("https://api.razorpay.com/v1/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(
          required("RAZORPAY_KEY_ID") + ":" + required("RAZORPAY_KEY_SECRET"),
        ).toString("base64"),
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok)
    throw new ServiceUnavailableException(
      "Razorpay is unavailable. Please retry later.",
    );
  return response.json() as Promise<Record<string, any>>;
}
async function eligible(q: Sql, id: string, user?: string) {
  const e = await q.one(
    `select e.id,e.user_id,e.completed_at,p.title,p.issuer,p.type,p.skills,coalesce(e.duration,p.days) days,p.code,p.slug,p.price,u.name,
(select round(avg(score))::integer from task_progress where enrollment_id=e.id) average
from enrollments e join users u on u.id=e.user_id join programs p on p.id=e.program_id
where e.id=$1 and e.status='COMPLETED' and exists(select 1 from task_progress where enrollment_id=e.id)
and not exists(select 1 from task_progress where enrollment_id=e.id and not passed) for update of e`,
    [id],
  );
  if (!e || (user && user !== e.user_id))
    throw new ForbiddenException(
      "Complete all tasks before ordering a certificate",
    );
  return e;
}
export const credentialId = (code: string) =>
  "PIZ-" +
  new Date().getUTCFullYear() +
  "-" +
  code +
  "-" +
  randomBytes(10).toString("hex").toUpperCase();
async function issue(
  q: Sql,
  enrollment: string,
  payment: string | null,
  simulated: boolean,
) {
  const e = await eligible(q, enrollment);
  if (
    !payment &&
    (e.price !== 0 || e.code !== "PY" || e.slug !== "python-programming")
  )
    throw new ForbiddenException("Payment required");
  const snapshot = {
    ...(payment ? {} : { freeProgram: e.slug }),
    name: e.name,
    title: e.title,
    issuer: e.issuer,
    skills: e.skills,
    type: e.type,
    days: e.days,
    completed: e.completed_at,
    grade: grade(e.average),
    simulated,
    results: await q.many<{ title: string; score: number }>(
      "select t.title,r.score from task_progress r join tasks t on t.id=r.task_id where r.enrollment_id=$1 order by t.position",
      [enrollment],
    ),
  };
  for (let i = 0; i < 5; i++) {
    const credential = credentialId(e.code);
    const issued = new Date(),
      file = await pdf(credential, snapshot, issued);
    const c = await q.one(
      "insert into certificates(credential,enrollment_id,payment_id,details,pdf,issued_at) values($1,$2,$3,$4,$5,$6) on conflict(credential) do nothing returning credential",
      [credential, enrollment, payment, JSON.stringify(snapshot), file, issued],
    );
    if (c) {
      if (payment)
        await notify(
          q,
          e.user_id,
          "Payment confirmed",
          "Your receipt is available in Payments.",
        );
      await notify(
        q,
        e.user_id,
        "Certificate issued",
        e.title + " · " + credential + " is ready to download.",
      );
      return c;
    }
  }
  throw new ConflictException("Please retry issuance");
}
const record = z.object({
  order_id: z.string(),
  id: z.string(),
  amount: z.number().int(),
  currency: z.literal("INR"),
  status: z.enum(["captured", "failed", "refunded", "authorized"]),
  amount_refunded: z.number().int().nonnegative().optional(),
});
async function processPayment(
  q: Sql,
  p: z.infer<typeof record>,
  owner?: string,
  simulated = false,
) {
  const o = await q.one(
    "select o.*,e.user_id from payment_orders o join enrollments e on e.id=o.enrollment_id where external_id=$1 for update of o",
    [p.order_id],
  );
  if (
    !o ||
    (owner && o.user_id !== owner) ||
    o.test_payment !== (testPayments || billing === "local") ||
    o.amount !== p.amount ||
    simulated !== o.external_id.startsWith("local_")
  )
    throw new ForbiddenException("Order mismatch");
  const existing = await q.one("select * from payments where provider_id=$1", [
    p.id,
  ]);
  if (existing && existing.order_id !== o.id)
    throw new ForbiddenException("Payment mismatch");
  if (p.status === "authorized") return { pending: true };
  if (p.status === "failed") {
    if (!existing)
      await q.many(
        "insert into payments(order_id,provider_id,amount,status) values($1,$2,$3,'FAILED')",
        [o.id, p.id, p.amount],
      );
    await q.many(
      "update payment_orders set status='FAILED' where id=$1 and status='CREATED'",
      [o.id],
    );
    return { failed: true };
  }
  const refunded =
    p.amount_refunded ?? (p.status === "refunded" ? p.amount : 0);
  if (refunded > p.amount) throw new BadRequestException();
  const status =
    refunded >= p.amount
      ? "REFUNDED"
      : refunded
        ? "PARTIAL_REFUND"
        : "CAPTURED";
  if (existing && existing.status !== "FAILED" && existing.refunded >= refunded)
    return { duplicate: true };
  if (!existing && !["CREATED", "FAILED"].includes(o.status))
    throw new ConflictException("Order already captured");
  const payment = await q.one(
    "insert into payments(order_id,provider_id,amount,status,refunded) values($1,$2,$3,$4,$5) on conflict(provider_id) do update set status=$4,refunded=$5 returning id",
    [o.id, p.id, p.amount, status, refunded],
  );
  await q.many("update payment_orders set status=$1 where id=$2", [
    status,
    o.id,
  ]);
  if (status === "REFUNDED") {
    await q.many(
      "update certificates set status='REVOKED',revocation='Full refund' where payment_id=$1",
      [payment.id],
    );
    return { refunded: true };
  }
  if (existing && existing.status !== "FAILED") return { updated: true };
  if (o.product === "LOR") {
    const e = await eligible(q, o.enrollment_id, owner);
    const cert = await q.one(
      "select credential,details from certificates where enrollment_id=$1 and status='VERIFIED' for update",
      [e.id],
    );
    if (!cert || refunded > 0) {
      await notify(
        q,
        e.user_id,
        "Recommendation payment under review",
        "Your payment was recorded. Contact support to resolve the certificate or refund status.",
      );
      return { pending: true };
    }
    const file = await letterPdf({
      ...cert.details,
      kind: "LOR",
      credential: cert.credential,
      simulated:
        simulated ||
        cert.details.simulated ||
        env.RAZORPAY_KEY_ID?.startsWith("rzp_test_"),
    });
    await q.many(
      "insert into program_letters(enrollment_id,kind,payment_id,pdf) values($1,'LOR',$2,$3)",
      [e.id, payment.id, file],
    );
    await notify(
      q,
      e.user_id,
      "Letter of recommendation issued",
      cert.details.title +
        " · Download your letter from Certificates. Your receipt is in Payments.",
    );
    return { issued: "LOR" };
  }
  const free = await q.one(
    "select credential from certificates where enrollment_id=$1 and payment_id is null",
    [o.enrollment_id],
  );
  if (free) {
    await notify(
      q,
      o.user_id,
      "Payment needs review",
      "Your certificate is free. Please contact support about this earlier order.",
    );
    await audit(q, o.user_id, "legacy payment after free issuance", payment.id);
    return { pending: true };
  }
  return issue(
    q,
    o.enrollment_id,
    payment.id,
    simulated || !!env.RAZORPAY_KEY_ID?.startsWith("rzp_test_"),
  );
}
@Controller("payments")
export class Payments {
  @Post("free/:id") @Protected() async claim(
    @Param("id") id: string,
    @Me() u: User,
  ) {
    return db.tx(async (q) => {
      const e = await eligible(q, id, u.id);
      if (e.price !== 0 || e.code !== "PY" || e.slug !== "python-programming")
        throw new ForbiddenException("This certificate requires payment");
      const prior = await q.one(
        "select credential,status from certificates where enrollment_id=$1",
        [id],
      );
      if (prior) {
        if (prior.status !== "VERIFIED")
          throw new ConflictException("Certificate revoked");
        return { credential: prior.credential };
      }
      const c = await issue(q, id, null, local || env.APP_MODE === "staging");
      await audit(q, u.id, "free Python certificate", c.credential);
      return c;
    });
  }

  @Post("order/:id") @Protected() async order(
    @Param("id") id: string,
    @Me() u: User,
    @Body() body: unknown = {},
  ) {
    if (billing === "disabled")
      throw new ForbiddenException("Payments are disabled");
    const { product } = z
      .object({
        product: z.enum(["CERTIFICATE", "LOR"]).default("CERTIFICATE"),
      })
      .strict()
      .parse(body ?? {});
    return db.tx(async (q) => {
      const e = await eligible(q, id, u.id);
      const lor = product === "LOR";
      if (
        lor &&
        !(await q.one(
          "select 1 from certificates where enrollment_id=$1 and status='VERIFIED' for update",
          [id],
        ))
      )
        throw new ForbiddenException(
          "A verified completion certificate is required before purchasing a recommendation.",
        );
      if (!lor && e.price === 0)
        throw new ConflictException("Claim this certificate for free");
      const amount = lor ? lorPrice : e.price;
      let o = await q.one(
        "select * from payment_orders where enrollment_id=$1 and product=$2",
        [id, product],
      );
      if (o && o.test_payment !== (testPayments || billing === "local"))
        throw new ConflictException(
          "Order belongs to a different payment environment",
        );
      if (o && !["CREATED", "FAILED"].includes(o.status))
        throw new ConflictException("Payment already processed");
      if (!o) {
        const ext =
          billing === "local"
            ? "local_" + randomUUID()
            : (
                await razor("orders", {
                  amount,
                  currency: "INR",
                  receipt: lor ? "LOR-" + id : id,
                })
              ).id;
        o = await q.one(
          "insert into payment_orders(enrollment_id,external_id,amount,product,test_payment) values($1,$2,$3,$4,$5) returning *",
          [id, ext, amount, product, testPayments || billing === "local"],
        );
      }
      return {
        order: o.external_id,
        key: env.RAZORPAY_KEY_ID,
        amount: o.amount,
        mode: billing,
      };
    });
  }
  @Post("confirm") @Protected() async confirm(
    @Me() u: User,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        razorpay_order_id: z.string(),
        razorpay_payment_id: z.string().regex(/^pay_\w+$/),
        razorpay_signature: z.string(),
      })
      .parse(body);
    const o = await db.sql.one(
      "select o.* from payment_orders o join enrollments e on o.enrollment_id=e.id where external_id=$1 and e.user_id=$2",
      [v.razorpay_order_id, u.id],
    );
    if (!o || billing !== "razorpay") throw new ForbiddenException();
    verifySignature(
      o.external_id + "|" + v.razorpay_payment_id,
      v.razorpay_signature,
      required("RAZORPAY_KEY_SECRET"),
    );
    const p = record.parse(await razor("payments/" + v.razorpay_payment_id));
    if (p.id !== v.razorpay_payment_id || p.order_id !== o.external_id)
      throw new ForbiddenException();
    return db.tx((q) => processPayment(q, p, u.id));
  }
  @Post("webhook") async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-razorpay-signature") signature: string,
    @Headers("x-razorpay-event-id") eventId: string,
  ) {
    if (
      billing === "disabled" ||
      !req.rawBody ||
      !eventId ||
      !env.RAZORPAY_WEBHOOK_SECRET
    )
      throw new BadRequestException();
    verifySignature(req.rawBody, signature, env.RAZORPAY_WEBHOOK_SECRET);
    const event = req.body;
    if (
      ![
        "payment.captured",
        "payment.failed",
        "refund.processed",
        "payment.refunded",
      ].includes(event.event)
    )
      return { ignored: true };
    return db.tx(async (q) => {
      if (
        !(await q.one(
          "insert into payment_events(event_id) values($1) on conflict do nothing returning event_id",
          [eventId],
        ))
      )
        return { duplicate: true };
      const raw =
        event.payload.payment?.entity ??
        (await razor(
          "payments/" +
            z
              .string()
              .regex(/^pay_\w+$/)
              .parse(event.payload.refund.entity.payment_id),
        ));
      const p = record.parse(raw);
      if (
        (event.event === "payment.captured" && p.status !== "captured") ||
        (event.event === "payment.failed" && p.status !== "failed")
      )
        throw new BadRequestException();
      return processPayment(q, p);
    });
  }
  @Post("local") @Protected() async simulate(
    @Me() u: User,
    @Body() body: unknown,
  ) {
    if (!local || billing !== "local") throw new NotFoundException();
    const v = z
      .object({
        order: z.string().startsWith("local_"),
        outcome: z.enum(["captured", "failed"]),
      })
      .parse(body);
    const o = await db.sql.one(
      "select amount from payment_orders where external_id=$1",
      [v.order],
    );
    if (!o) throw new NotFoundException();
    return db.tx((q) =>
      processPayment(
        q,
        {
          order_id: v.order,
          id: "sim_" + randomUUID(),
          amount: o.amount,
          currency: "INR",
          status: v.outcome,
        },
        u.id,
        true,
      ),
    );
  }
  @Get("receipt/:id") @Protected() async receipt(
    @Param("id") id: string,
    @Me() u: User,
  ) {
    const r = await db.sql.one(
      "select o.product,a.provider_id,a.status,a.created_at,a.amount,a.refunded,o.currency,o.external_id,p.title,p.issuer from payments a join payment_orders o on a.order_id=o.id join enrollments e on o.enrollment_id=e.id join programs p on p.id=e.program_id where a.id=$1 and e.user_id=$2",
      [id, u.id],
    );
    if (!r) throw new NotFoundException();
    return r;
  }
}
