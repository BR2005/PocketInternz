import { db, audit } from "./db";
import { z } from "zod";
async function main() {
  const email = z.email().parse(process.argv[2]).toLowerCase(),
    role = z
      .enum(["ADMIN", "REVIEWER", "STUDENT"])
      .parse(process.argv[3] || "ADMIN");
  await db.init();
  try {
    await db.tx(async (q) => {
      const account = await q.one(
        "select id,verified,role from users where email=$1 for update",
        [email],
      );
      if (!account)
        throw Error(
          "No account matches that email. Register first, then verify your email.",
        );
      if (!account.verified)
        throw Error(
          "Verify this account using the email link before assigning a role.",
        );
      if (account.role === role) {
        console.log("Account already has this role.");
        return;
      }
      const u = await q.one(
        "update users set role=$2,version=version+1 where id=$1 returning id",
        [account.id, role],
      );
      await q.many("update refresh_tokens set used=true where user_id=$1", [
        u.id,
      ]);
      await audit(q, u.id, "operator role change", u.id, { role });
      console.log("Role set. Sign in again.");
    });
  } finally {
    await db.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
