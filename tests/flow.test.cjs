const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http");
const { randomUUID, createHmac } = require("node:crypto");
const sharp = require("sharp");
const folder = ".local/test-" + randomUUID();
Object.assign(process.env, {
  EVALUATION_MODE: "AUTOMATED",
  AI_EVALUATION_ENABLED: "true",
  ISOLATED_BROWSER_ENABLED: "true",
  AI_DAILY_LIMIT: "4",
  APP_MODE: "local",
  NODE_ENV: "test",
  DATA_DIR: folder,
  MEMORY_DB: "1",
  DATABASE_URL: process.env.PI_TEST_PG || "",
  REDIS_URL: process.env.PI_TEST_REDIS || "",
  PG_SSL: "false",
  RAZORPAY_KEY_ID: "",
  RAZORPAY_WEBHOOK_SECRET: randomUUID(),
  EVALUATOR_SECRET: randomUUID(),
});
const demo = http.createServer(async (req, res) => {
  let raw = "";
  for await (const b of req) raw += b;
  const data = JSON.parse(raw);
  if (data.description.includes("offline")) {
    res.writeHead(503);
    res.end();
    return;
  }
  const fail = data.description.includes("incomplete");
  const jpg = (
    await sharp({
      create: { width: 210, height: 120, channels: 3, background: "blue" },
    })
      .jpeg()
      .toBuffer()
  ).toString("base64");
  for (const event of [
    { stage: 1 },
    { stage: 2 },
    { stage: 3 },
    {
      checks: { "Live deployment": true },
      captures: { desktop: jpg, mobile: jpg, tablet: jpg },
      http: 200,
      errors: [],
    },
    { stage: 4 },
    { stage: 5 },
    { stage: 6 },
    {
      finding: {
        confidence: 0.91,
        manualReviewRequired: false,
        breakdown: Object.fromEntries(
          Object.entries(data.policy.rubric).map(([k, v]) => [k, fail ? 0 : v]),
        ),
        completedRequirements: data.policy.requirements.map((r) => r.label),
        strengths: ["Test fixture"],
        improvements: [],
        terminal: "Test fixture",
      },
    },
  ])
    res.write(JSON.stringify(event) + "\n");
  res.end();
});
test(
  "registration to revocation, failure, retries, duplicate webhook and private downloads",
  { timeout: 90000 },
  async () => {
    await new Promise((ok) => demo.listen(0, "127.0.0.1", ok));
    process.env.EVALUATOR_URL = "http://127.0.0.1:" + demo.address().port;
    const { start } = require("../apps/api/dist/main"),
      { db } = require("../apps/api/dist/db");
    const { stop, app } = await start(0),
      url = (await app.getUrl()) + "/api";
    let jwt = "",
      cookie = "";
    async function call(p, b, status = 200, headers = {}) {
      const form = b instanceof FormData;
      const r = await fetch(url + p, {
        method: b === undefined ? "GET" : "POST",
        headers: {
          ...(!form && b ? { "Content-Type": "application/json" } : {}),
          ...(jwt ? { authorization: "Bearer " + jwt } : {}),
          ...headers,
        },
        body: form ? b : JSON.stringify(b),
      });
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      if (r.headers.get("content-type")?.includes("application/pdf")) {
        assert.equal(r.status, 200);
        return Buffer.from(await r.arrayBuffer());
      }
      const result = await r.json();
      assert.ok(
        r.status === status || (status === 200 && r.status === 201),
        p + " " + r.status + " " + JSON.stringify(result).slice(0, 300),
      );
      return result;
    }
    try {
      async function account(email, referral) {
        const data = {
          email,
          referral,
          password: randomUUID(),
          name: "Alex Example",
        };
        await call("/auth/register", data);
        const mail = fs
          .readFileSync(path.resolve(folder, "mail.ndjson"), "utf8")
          .trim()
          .split("\n")
          .map((s) => JSON.parse(s))
          .filter((m) => m.to === email && m.link.includes("verify-email"))
          .pop();
        await call("/auth/verify-email", {
          token: new URL(mail.link).searchParams.get("token"),
        });
        return (await call("/auth/login", data)).access;
      }
      jwt = await account("student@example.test");
      const old = cookie;
      await call("/auth/refresh", {}, 200, { cookie: old });
      const rotated = cookie;
      await call("/auth/refresh", {}, 401, { cookie: old });
      await call("/auth/refresh", {}, 401, { cookie: rotated });
      const student = jwt,
        p = (await call("/programs"))[0];
      assert.equal(p.code, "WD");
      await call("/admin/overview", undefined, 403);
      await call("/privacy/request", {});
      await db.sql.many(
        "update platform_settings set value=2 where key='enrollment_gate'",
      );
      await call("/enroll/" + p.id, {}, 403);
      await db.sql.many(
        "update platform_settings set value=1 where key='enrollment_gate'",
      );
      const en = await call("/enroll/" + p.id, {});
      await db.sql.many(
        "update program_letters set template_version=1,pdf=$2 where enrollment_id=$1 and kind='OFFER'",
        [en.id, Buffer.from("legacy")],
      );
      assert.equal(
        (await call("/letters/offer/" + en.id)).subarray(0, 4).toString(),
        "%PDF",
      );
      assert.equal(
        (
          await db.sql.one(
            "select template_version from program_letters where enrollment_id=$1 and kind='OFFER'",
            [en.id],
          )
        ).template_version,
        4,
      );
      await call("/letters/lor/" + en.id, undefined, 404);
      await call("/payments/order/" + en.id, { product: "LOR" }, 403);
      await call("/enroll/" + p.id, {}, 409);
      await call("/payments/order/" + en.id, {}, 403);
      const img = await sharp({
        create: { width: 300, height: 210, channels: 3, background: "white" },
      })
        .png()
        .toBuffer();
      async function submit(i, desc, want) {
        const data = new FormData();
        for (const key of ["output", "terminal"])
          data.append(
            key,
            new Blob([img], { type: "image/png" }),
            "sample.png",
          );
        data.append("description", "Development integration test " + desc);
        data.append("url", "https://demo.example.test/");
        data.append("aiConsent", "on");
        data.append("authorized", "on");
        const result = await call("/submit/" + p.tasks[i].id, data);
        for (let n = 0; n < 40; n++) {
          await new Promise((r) => setTimeout(r, 550));
          const d = await call("/dashboard");
          const s = d.submissions.find((s) => s.id === result.id);
          if (!["QUEUED", "RUNNING"].includes(s.status)) {
            assert.equal(s.status, want, JSON.stringify(s.report));
            return s;
          }
        }
        throw Error("Job did not settle");
      }
      await submit(0, "incomplete", "RESUBMIT");
      assert.equal((await submit(0, "revised", "PASSED")).attempt, 2);
      await submit(1, "complete", "PASSED");
      const last = await submit(2, "offline", "MANUAL_REVIEW");
      assert.match(last.report.improvements[0], /quota/);
      const admin = await account(
        "admin@example.test",
        (await call("/career")).invite_code,
      );
      await db.sql.many(
        "update users set role='ADMIN' where email='admin@example.test'",
      );
      jwt = admin;
      assert.equal(Number((await call("/admin/overview")).active_students), 1);
      await call("/admin/settings", { key: "enrollment_gate", value: 2 });
      await call("/staff/reviews/" + last.id, {
        reason: "Verified mandatory project evidence",
        mandatoryChecked: true,
        status: "PASSED",
        score: 86,
      });
      jwt = student;
      assert.equal(
        (await call("/dashboard")).enrollments[0].status,
        "COMPLETED",
      );
      await call("/payments/order/" + en.id, { product: "LOR" }, 403);
      await call(
        "/payments/order/" + en.id,
        { product: "CERTIFICATE", amount: 1 },
        400,
      );
      await call("/payments/free/" + en.id, {}, 403);
      const o = await call("/payments/order/" + en.id, {});
      assert.equal(o.amount, 10000);
      await call("/payments/local", { order: o.order, outcome: "failed" });
      assert.equal((await call("/payments/order/" + en.id, {})).order, o.order);
      const { credential } = await call("/payments/local", {
        order: o.order,
        outcome: "captured",
      });
      assert.ok(credential);
      const addOn = await call("/payments/order/" + en.id, { product: "LOR" });
      assert.equal(addOn.amount, 5000);
      assert.notEqual(o.order, addOn.order);
      await call("/payments/local", { order: addOn.order, outcome: "failed" });
      await call("/letters/lor/" + en.id, undefined, 404);
      assert.equal(
        (await call("/payments/order/" + en.id, { product: "LOR" })).order,
        addOn.order,
      );
      await call("/payments/local", {
        order: addOn.order,
        outcome: "captured",
      });
      await call("/payments/order/" + en.id, { product: "LOR" }, 409);
      assert.equal(
        (await call("/letters/lor/" + en.id)).subarray(0, 4).toString(),
        "%PDF",
      );
      assert.equal(
        (await call("/dashboard")).enrollments[0].lor_available,
        true,
      );
      await call("/payments/order/" + en.id, {}, 409);
      assert.equal(
        (await call("/certificate/" + credential)).subarray(0, 4).toString(),
        "%PDF",
      );
      jwt = admin;
      assert.equal(Number((await call("/admin/overview")).month_revenue), 0);
      await call("/certificate/" + credential, undefined, 404);
      await call("/letters/offer/" + en.id, undefined, 404);
      await call("/letters/lor/" + en.id, undefined, 404);
      jwt = "";
      const verified = await call("/verify/" + credential);
      assert.equal(verified.status, "VERIFIED");
      assert.equal(verified.name, null);
      assert.equal(verified.email, undefined);
      assert.equal(verified.enrollment_id, undefined);
      assert.equal((await call("/verify/bad")).status, "INVALID");
      jwt = admin;
      await call("/admin/revoke/" + credential, {
        reason: "Revoked during integration test",
      });
      jwt = student;
      await call("/letters/lor/" + en.id, undefined, 404);
      jwt = "";
      assert.equal((await call("/verify/" + credential)).status, "REVOKED");
      const event = {
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_unit",
              status: "failed",
              order_id: "order_fixture",
              amount: 10000,
              currency: "INR",
            },
          },
        },
      };
      const headers = {
        "x-razorpay-event-id": randomUUID(),
        "x-razorpay-signature": createHmac(
          "sha256",
          process.env.RAZORPAY_WEBHOOK_SECRET,
        )
          .update(JSON.stringify(event))
          .digest("hex"),
      };
      await call("/payments/webhook", event, 403, {
        ...headers,
        "x-razorpay-signature": "invalid",
      });
      await db.sql.many(
        "update payment_orders set external_id='order_fixture' where enrollment_id=$1 and product='CERTIFICATE'",
        [en.id],
      );
      await call("/payments/webhook", event, 200, headers);
      assert.equal(
        (await call("/payments/webhook", event, 200, headers)).duplicate,
        true,
      );
      assert.equal(
        Number((await db.sql.one("select count(*) n from certificates")).n),
        1,
      );

      jwt = admin;
      await call("/admin/settings", { key: "enrollment_gate", value: 1 });
      jwt = student;
      assert.equal(Number((await call("/career")).joined), 1);
      const portfolio = {
        name: "Student test",
        role: "Developer",
        bio: "",
        photo: "",
        link: "",
        experience: "",
        education: "",
        skills: "Python",
        projects: [],
      };
      const published = await call("/career/portfolio", {
        action: "publish",
        data: portfolio,
      });
      jwt = "";
      assert.deepEqual(
        await call("/career/portfolio/" + published.public_id),
        portfolio,
      );
      jwt = student;
      await call("/career/portfolio", { action: "unpublish", data: portfolio });
      await call("/career/portfolio/" + published.public_id, undefined, 404);
      assert.equal(
        (await call("/career/coach", { question: "How do I write a resume?" }))
          .source,
        "Planning tips",
      );
      await call("/career/clear", {});
      const all = await call("/programs");
      const python = all.find((p) => p.slug === "python-programming");
      const short = await call(
        "/enroll/" + all.find((p) => p.code === "UX").id,
        { days: 7 },
      );
      const py = await call("/enroll/" + python.id, { days: 15 });
      assert.equal(
        (await call("/dashboard")).enrollments.find((e) => e.id === short.id)
          .program.tasks.length,
        3,
      );
      await call("/payments/free/" + py.id, {}, 403);
      await db.sql.many(
        "update task_progress set passed=true,score=88 where enrollment_id=$1",
        [py.id],
      );
      await db.sql.many(
        "update enrollments set status='COMPLETED',completed_at=now() where id=$1",
        [py.id],
      );
      await call("/payments/order/" + py.id, {}, 409);
      jwt = admin;
      await call("/payments/free/" + py.id, {}, 403);
      jwt = student;
      const free = await call("/payments/free/" + py.id, {});
      assert.match(free.credential, /^PIZ-\d{4}-PY-/);
      assert.deepEqual(await call("/payments/free/" + py.id, {}), free);
      assert.equal(
        (
          await db.sql.many(
            "select * from payment_orders where enrollment_id=$1",
            [py.id],
          )
        ).length,
        0,
      );
      assert.equal(
        (await call("/verify/" + free.credential)).status,
        "VERIFIED",
      );
      const pyPdf = await call("/certificate/" + free.credential);
      assert.equal(pyPdf.subarray(0, 4).toString(), "%PDF");
      assert.equal(
        (pyPdf.toString("latin1").match(/\/Type \/Page\b/g) || []).length,
        2,
      );
      assert.equal(
        (await call("/payments/order/" + py.id, { product: "LOR" })).amount,
        5000,
      );
      jwt = admin;
      await call("/admin/revoke/" + free.credential, {
        reason: "Test revocation for Python",
      });
      jwt = student;
      await call("/payments/free/" + py.id, {}, 409);
    } finally {
      await stop();
      demo.close();
    }
  },
);
