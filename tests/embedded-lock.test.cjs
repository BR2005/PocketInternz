const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { claimEmbeddedDirectory } = require("../apps/api/dist/embedded-lock");
const { mkdtempSync, mkdirSync } = require("node:fs");
const path = require("node:path");
test("the admin CLI cannot open a running embedded database", async () => {
  mkdirSync(".local", { recursive: true });
  const dir = mkdtempSync(path.resolve(".local", "test-lock-"));
  const release = await claimEmbeddedDirectory(dir);
  try {
    const child = spawnSync(
      process.execPath,
      ["apps/api/dist/admin-cli.js", "local@example.test", "ADMIN"],
      {
        env: {
          ...process.env,
          DATA_DIR: dir,
          NODE_ENV: "test",
          APP_MODE: "local",
          MEMORY_DB: "",
          DATABASE_URL: "",
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
    assert.equal(child.status, 1);
    assert.match(child.stderr, /Embedded database is busy/);
  } finally {
    await release();
  }
  const again = await claimEmbeddedDirectory(dir);
  await again();
});
