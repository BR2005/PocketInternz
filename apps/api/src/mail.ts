import { Resend } from "resend";
import { appendFileSync, mkdirSync } from "fs";
import { resolve } from "path";
import { db, Sql } from "./db";
import { env, local, dir, origin } from "./config";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function mail(
  to: string,
  subject: string,
  body: string,
  link = origin + "/dashboard",
  key?: string,
) {
  if (local) {
    mkdirSync(dir, { recursive: true });
    appendFileSync(
      resolve(dir, "mail.ndjson"),
      JSON.stringify({ to, subject, body, link }) + "\n",
    );
    return;
  }
  const result = await new Resend(env.RESEND_API_KEY).emails.send(
    {
      from: env.EMAIL_FROM!,
      to,
      subject: "PocketInternz · " + subject,
      text: body + "\n" + link,
      html:
        '<div style="font:16px/1.6 Arial;color:#0f172a;padding:6%;max-width:560px;margin:auto"><b style="color:#4f46e5;font-size:22px">PocketInternz</b><h2>' +
        escape(subject) +
        "</h2><p>" +
        escape(body) +
        '</p><a style="display:inline-block;background:#4f46e5;border-radius:8px;color:white;text-decoration:none;padding:12px 24px" href="' +
        escape(link) +
        '">Continue to PocketInternz</a><p>ISQUARE TECH SOLUTIONS</p></div>',
    },
    key ? { idempotencyKey: key } : undefined,
  );
  if (result.error) throw Error("Email delivery failed");
}
export async function notify(
  q: Sql,
  id: string,
  subject: string,
  body: string,
  key?: string,
) {
  await q.many(
    "insert into notifications(user_id,subject,body,dedupe) values($1,$2,$3,$4) on conflict do nothing",
    [id, subject, body, key ?? null],
  );
}
let busy = false;
export async function flushMail() {
  if (busy) return;
  busy = true;
  try {
    for (const r of await db.sql.many(
      "select n.*,u.email from notifications n join users u on n.user_id=u.id where not delivered order by n.created_at limit 40",
    )) {
      try {
        await mail(r.email, r.subject, r.body, undefined, r.id);
        await db.sql.many(
          "update notifications set delivered=true where id=$1",
          [r.id],
        );
      } catch {
        console.error("Delivery pending", r.id);
      }
    }
  } finally {
    busy = false;
  }
}
