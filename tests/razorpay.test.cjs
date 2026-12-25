const test = require("node:test"),
  assert = require("node:assert/strict");
const { createHmac, randomUUID } = require("node:crypto");
Object.assign(process.env, {
  NODE_ENV: "test",
  APP_MODE: "local",
  MEMORY_DB: "1",
  DATABASE_URL: "",
  REDIS_URL: "",
  RAZORPAY_KEY_ID: "rzp_test_" + randomUUID(),
  RAZORPAY_KEY_SECRET: randomUUID(),
  RAZORPAY_WEBHOOK_SECRET: randomUUID(),
});
const { Payments } = require("../apps/api/dist/payments");
const { db } = require("../apps/api/dist/db");
const { seedPrograms } = require("../apps/api/dist/catalog");
const sign = (raw, key) => createHmac("sha256", key).update(raw).digest("hex");
test("Razorpay provider fixture verifies capture, signed webhook replay and full refund", async () => {
  await db.init();
  const previous = global.fetch;
  try {
    await seedPrograms();
    const user = await db.sql.one(
      "insert into users(name,email,verified) values('Test Owner','fixture@example.test',true) returning id",
    );
    const e = await db.sql.one(
      "insert into enrollments(user_id,program_id,deadline,status,completed_at) select $1,id,now(),'COMPLETED',now() from programs where code='WD' returning id,program_id",
      [user.id],
    );
    await db.sql.many(
      "insert into task_progress(enrollment_id,task_id,passed,score) select $1,id,true,82 from tasks where program_id=$2",
      [e.id, e.program_id],
    );
    const payment = {
      id: "pay_fixture",
      order_id: "order_fixture",
      amount: 10000,
      currency: "INR",
      status: "authorized",
    };
    global.fetch = async (url, init) => {
      assert.ok(init.headers.Authorization.startsWith("Basic "));
      if (url === "https://api.razorpay.com/v1/orders") {
        assert.equal(JSON.parse(init.body).amount, 10000);
        return Response.json({ id: payment.order_id });
      }
      assert.equal(url, "https://api.razorpay.com/v1/payments/pay_fixture");
      return Response.json(payment);
    };
    const gateway = new Payments();
    const o = await gateway.order(e.id, user);
    assert.equal(o.mode, "razorpay");
    const request = {
      razorpay_payment_id: payment.id,
      razorpay_order_id: o.order,
      razorpay_signature: sign(
        o.order + "|" + payment.id,
        process.env.RAZORPAY_KEY_SECRET,
      ),
    };
    await assert.rejects(() =>
      gateway.confirm(user, { ...request, razorpay_signature: "bad" }),
    );
    assert.equal((await gateway.confirm(user, request)).pending, true);
    assert.equal((await db.sql.many("select * from certificates")).length, 0);
    payment.status = "captured";
    const result = await gateway.confirm(user, request);
    assert.ok(result.credential);
    const event = async (event, id) => {
      const body = { event, payload: { payment: { entity: payment } } },
        rawBody = Buffer.from(JSON.stringify(body));
      return gateway.webhook(
        { body, rawBody },
        sign(rawBody, process.env.RAZORPAY_WEBHOOK_SECRET),
        id,
      );
    };
    await event("payment.captured", "capture1");
    assert.equal((await event("payment.captured", "capture1")).duplicate, true);
    assert.equal((await db.sql.many("select * from certificates")).length, 1);
    payment.amount_refunded = 10000;
    payment.status = "refunded";
    await event("refund.processed", "refund1");
    assert.equal(
      (await db.sql.one("select status from certificates")).status,
      "REVOKED",
    );
    assert.equal(
      (await db.sql.one("select status from payments")).status,
      "REFUNDED",
    );
  } finally {
    global.fetch = previous;
    await db.close();
  }
});
