const fs = require("fs"),
  crypto = require("crypto");
Object.assign(process.env, {
  NODE_ENV: "test",
  MEMORY_DB: "1",
  APP_MODE: "local",
  DATA_DIR: process.env.E2E_DIR,
  DATABASE_URL: "",
  REDIS_URL: "",
  PUBLIC_URL: "http://127.0.0.1:5182",
  EVALUATOR_URL: "",
  RAZORPAY_KEY_ID: "",
  RESEND_API_KEY: "",
  GOOGLE_CLIENT_ID: "",
});
const { start } = require("../../apps/api/dist/main");
const { db } = require("../../apps/api/dist/db");
const { passwordHash } = require("../../apps/api/dist/auth");
module.exports = async function () {
  const { stop } = await start(3092);
  const { preview } = await import("vite");
  const web = await preview({
    root: "apps/web",
    configFile: false,
    preview: {
      host: "127.0.0.1",
      port: 5182,
      strictPort: true,
      proxy: { "/api": "http://127.0.0.1:3092" },
    },
  });
  const pass = crypto.randomUUID();
  const row = await db.sql.one(
    "insert into users(email,name,password,verified,role) values('review@example.test','Review Staff',$1,true,'ADMIN') returning id",
    [await passwordHash(pass)],
  );
  await db.sql.many("insert into student_profiles(user_id) values($1)", [
    row.id,
  ]);
  fs.writeFileSync(process.env.E2E_DIR + "/staff", pass);
  return async () => {
    web.httpServer.closeAllConnections();
    await web.close();
    await stop();
  };
};
