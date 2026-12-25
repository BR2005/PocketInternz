// Opt-in local integration run. Uses disposable containers on random loopback ports.
const { execFileSync, spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const docker = (...args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    timeout: 180000,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const containers = [];
function run(image, port, options = []) {
  const id = docker(
    "run",
    "--rm",
    "--detach",
    "-p",
    "127.0.0.1::" + port,
    ...options,
    image,
  );
  if (!/^[a-f0-9]{64}$/.test(id)) throw Error("Unexpected container id");
  containers.push(id);
  return docker("port", id, port + "/tcp")
    .split(":")
    .pop();
}
async function main() {
  try {
    const password = randomUUID();
    const pg = run("postgres:16-alpine", 5432, [
      "-e",
      "POSTGRES_PASSWORD=" + password,
    ]);
    const redis = run("redis:7-alpine", 6379);
    let ready = false;
    for (let i = 0; i < 45 && !ready; i++) {
      await new Promise((ok) => setTimeout(ok, 1000));
      ready =
        spawnSync("docker", [
          "exec",
          containers[0],
          "pg_isready",
          "-h",
          "127.0.0.1",
          "-U",
          "postgres",
        ]).status === 0;
    }
    if (!ready) throw Error("Database did not become ready");
    execFileSync(process.execPath, ["--test", "tests/flow.test.cjs"], {
      stdio: "inherit",
      env: {
        ...process.env,
        PI_TEST_PG:
          "postgresql://postgres:" +
          password +
          "@127.0.0.1:" +
          pg +
          "/postgres",
        PI_TEST_REDIS: "redis://127.0.0.1:" + redis,
      },
    });
  } finally {
    for (const id of containers) docker("stop", id);
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
