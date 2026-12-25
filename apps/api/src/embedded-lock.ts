import { createServer } from "node:net";
import { realpathSync } from "node:fs";
import { createHash } from "node:crypto";

// Hold an OS-owned handle for the full PGlite lifetime, including migrations.
// The kernel also releases it if the process exits before graceful shutdown.
export async function claimEmbeddedDirectory(directory: string) {
  const path = realpathSync.native(directory);
  const key = createHash("sha256")
    .update(process.platform === "win32" ? path.toLowerCase() : path)
    .digest("hex")
    .slice(0, 32);
  const server = createServer((socket) => socket.destroy());
  const address =
    process.platform === "win32"
      ? { path: "\\\\.\\pipe\\pocketinternz-" + key }
      : process.platform === "linux"
        ? { path: "\0pocketinternz-" + key }
        : {
            host: "127.0.0.1",
            port: 49152 + (parseInt(key.slice(0, 4), 16) % 16384),
            exclusive: true,
          };
  await new Promise<void>((ok, fail) => {
    server.once("error", (error: NodeJS.ErrnoException) =>
      fail(
        error.code === "EADDRINUSE"
          ? new Error(
              "Embedded database is busy. Stop the local API and any other PocketInternz command before retrying.",
            )
          : error,
      ),
    );
    server.listen(address, ok);
  });
  server.unref();
  return () =>
    new Promise<void>((ok, fail) =>
      server.close((err) => (err ? fail(err) : ok())),
    );
}
