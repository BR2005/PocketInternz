const test = require("node:test"),
  assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const sharp = require("sharp");
test("Production manual mode boots without optional services and rejects unapproved live keys", () => {
  const result = spawnSync(
    process.execPath,
    [
      "-e",
      "const c=require('./apps/api/dist/config'); console.log(c.billing,c.mode,c.mailEnabled)",
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        PUBLIC_URL: "https://example.test",
        DATABASE_URL: "postgresql://localhost/test",
        JWT_SECRET: require("crypto").randomBytes(32).toString("hex"),
        STORAGE_PROVIDER: "supabase",
        SUPABASE_S3_ENDPOINT: "https://example.test",
        SUPABASE_S3_REGION: "test",
        SUPABASE_S3_KEY: "fixture",
        SUPABASE_S3_SECRET: "fixture",
        SUPABASE_BUCKET: "test",
        EVALUATION_MODE: "MANUAL",
        LIVE_PAYMENTS_ENABLED: "false",
        RAZORPAY_KEY_ID: "rzp_live_fixture",
        RAZORPAY_KEY_SECRET: "fixture",
        RAZORPAY_WEBHOOK_SECRET: "fixture",
        RESEND_API_KEY: "",
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /disabled MANUAL false/);
});
test("High-detail images fit the storage limit", async () => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    APP_MODE: "local",
    MAX_SCREENSHOT_SIZE_KB: "800",
  });
  const { compress } = require("../apps/api/dist/storage");
  const bytes = await compress(
    sharp(require("crypto").randomBytes(1800 * 1800 * 3), {
      raw: { width: 1800, height: 1800, channels: 3 },
    }),
  );
  assert.ok(bytes.length <= 800 * 1024);
});
