import { DataSource } from "typeorm";
import { PGlite } from "@electric-sql/pglite";
import { mkdirSync, readFileSync, readdirSync } from "fs";
import { resolve } from "path";
import { dir, env, limits } from "./config";
import { claimEmbeddedDirectory } from "./embedded-lock";
type Row = Record<string, any>;
export interface Sql {
  many<T = Row>(sql: string, args?: unknown[]): Promise<T[]>;
  one<T = Row>(sql: string, args?: unknown[]): Promise<T>;
}
function adapter(run: (s: string, a: unknown[]) => Promise<Row[]>): Sql {
  return {
    many: (s, a = []) => run(s, a) as never,
    one: async (s, a = []) => (await run(s, a))[0] as never,
  };
}
class Database {
  private pg?: DataSource;
  private lite?: PGlite;
  private release?: () => Promise<void>;
  sql!: Sql;
  async init() {
    if (env.DATABASE_URL) {
      this.pg = await new DataSource({
        type: "postgres",
        url: env.DATABASE_URL,
        synchronize: false,
        extra: {
          max: limits.pool,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 10000,
        },
        ssl: env.PG_SSL === "true" ? { rejectUnauthorized: true } : undefined,
      }).initialize();
      this.sql = adapter(async (s, a) => {
        const runner = this.pg!.createQueryRunner();
        try {
          return (await runner.query(s, a, true)).records;
        } finally {
          await runner.release();
        }
      });
    } else {
      mkdirSync(dir, { recursive: true });
      if (!env.MEMORY_DB) this.release = await claimEmbeddedDirectory(dir);
      this.lite = new PGlite(env.MEMORY_DB ? "memory://" : resolve(dir, "db"));
      await this.lite.waitReady;
      this.sql = adapter(
        async (s, a) => (await this.lite!.query<Row>(s, a)).rows,
      );
    }
    const migrations = resolve(__dirname, "../migrations");
    await this.sql.many(
      "create table if not exists migrations(name text primary key, applied_at timestamptz default now())",
    );
    for (const name of readdirSync(migrations)
      .filter((x) => x.endsWith(".sql"))
      .sort()) {
      await this.tx(async (q) => {
        await q.many("lock table migrations in exclusive mode");
        if (await q.one("select name from migrations where name=$1", [name]))
          return;
        for (const statement of readFileSync(resolve(migrations, name), "utf8")
          .split(";")
          .filter((x) => x.trim()))
          await q.many(statement);
        await q.many("insert into migrations(name) values($1)", [name]);
      });
    }
  }
  tx<T>(fn: (q: Sql) => Promise<T>): Promise<T> {
    return this.pg
      ? this.pg.transaction((m) =>
          fn(
            adapter(
              async (s, a) => (await m.queryRunner!.query(s, a, true)).records,
            ),
          ),
        )
      : this.lite!.transaction((t) =>
          fn(adapter(async (s, a) => (await t.query<Row>(s, a)).rows)),
        );
  }
  async close() {
    await this.pg?.destroy();
    await this.lite?.close();
    await this.release?.();
    this.release = undefined;
  }
}
export const db = new Database();
export async function setting(key: string, q = db.sql) {
  return Number(
    (await q.one("select value from platform_settings where key=$1", [key]))
      .value,
  );
}
export async function audit(
  q: Sql,
  actor: string,
  action: string,
  target: string,
  details: unknown = {},
) {
  await q.many(
    "insert into audit_logs(actor,action,target,details) values($1,$2,$3,$4)",
    [actor, action, target, JSON.stringify(details)],
  );
}
