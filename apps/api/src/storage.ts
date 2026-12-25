import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { readFile, writeFile, mkdir, rm } from "fs/promises";
import { resolve } from "path";
import { randomUUID } from "crypto";
import sharp from "sharp";
import { BadRequestException } from "@nestjs/common";
import { dir, env, local, limits, supabase } from "./config";
import { Sql } from "./db";
const store = resolve(dir, "evidence");
const client = local
  ? null
  : new S3Client({
      region: supabase ? env.SUPABASE_S3_REGION : "auto",
      forcePathStyle: supabase,
      endpoint: supabase ? env.SUPABASE_S3_ENDPOINT : env.R2_ENDPOINT,
      credentials: {
        accessKeyId: supabase ? env.SUPABASE_S3_KEY! : env.R2_KEY!,
        secretAccessKey: supabase ? env.SUPABASE_S3_SECRET! : env.R2_SECRET!,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
const object = (key: string) => ({
  Bucket: supabase ? env.SUPABASE_BUCKET : env.R2_BUCKET,
  Key: key,
});
export async function read(key: string) {
  if (!client) return readFile(resolve(store, key));
  return Buffer.from(
    await (
      await client.send(new GetObjectCommand(object(key)))
    ).Body!.transformToByteArray(),
  );
}
export async function remove(key: string) {
  if (!client) return rm(resolve(store, key), { force: true });
  await client.send(new DeleteObjectCommand(object(key)));
}
export async function signed(key: string) {
  return getSignedUrl(
    client!,
    new GetObjectCommand({
      ...object(key),
      ResponseContentDisposition: supabase ? undefined : "attachment",
    }),
    { expiresIn: 90 },
  );
}
export type Evidence = {
  kind: string;
  name: string;
  mime: string;
  data: Buffer;
};
export async function compress(img: sharp.Sharp) {
  for (const [width, quality] of [
    [2000, 88],
    [1800, 78],
    [1500, 68],
    [1200, 58],
    [900, 50],
  ]) {
    const output = await img
      .clone()
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality })
      .toBuffer();
    if (output.length <= limits.screenshot * 1024) return output;
  }
  throw new BadRequestException("Reduce screenshot dimensions and try again");
}
export async function validate(f: Express.Multer.File): Promise<Evidence> {
  const kind = f.fieldname,
    name = f.originalname.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(-100),
    data = f.buffer;
  if (kind === "source" || kind === "notebook") {
    if (
      data.length > 2_000_000 ||
      data.includes(0) ||
      !name.endsWith(kind === "source" ? ".py" : ".ipynb")
    )
      throw new BadRequestException(
        "Use a UTF-8 .py or .ipynb file under 2 MB",
      );
    try {
      const s = new TextDecoder("utf-8", { fatal: true }).decode(data);
      if (
        !s.trim() ||
        (kind === "notebook" && !Array.isArray(JSON.parse(s).cells))
      )
        throw Error();
    } catch {
      throw new BadRequestException("Unreadable source file");
    }
    return { kind, name, data, mime: "text/plain" };
  }
  if (!["terminal", "output", "visualization"].includes(kind))
    throw new BadRequestException("Unsupported file field");
  try {
    const img = sharp(data, { limitInputPixels: 16000000, failOn: "error" });
    const m = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(m.format || "")) throw Error();
    return {
      kind,
      name: name.replace(/\.[^.]+$/, "") + ".jpg",
      mime: "image/jpeg",
      data: await compress(img),
    };
  } catch {
    throw new BadRequestException(
      "Upload a readable PNG, JPEG or WebP screenshot up to 16 megapixels",
    );
  }
}
export async function put(q: Sql, id: string, f: Evidence, keys: string[]) {
  await q.many(
    "select key from platform_settings where key='retention_days' for update",
  );
  const usage = await q.one(
    "select coalesce(sum(coalesce(bytes,2000000)),0) n from submission_files",
  );
  if (Number(usage.n) + f.data.length > limits.storage * 1000000)
    throw new BadRequestException("Evidence capacity reached. Contact staff.");
  const key = randomUUID();
  if (client)
    await client.send(
      new PutObjectCommand({
        ...object(key),
        Body: f.data,
        ContentType: f.mime,
      }),
    );
  else {
    await mkdir(store, { recursive: true });
    await writeFile(resolve(store, key), f.data);
  }
  keys.push(key);
  await q.many(
    "insert into submission_files(submission_id,kind,name,object_key,mime,bytes) values($1,$2,$3,$4,$5,$6)",
    [id, f.kind, f.name, key, f.mime, f.data.length],
  );
}
