import {
  Controller,
  Body,
  Post,
  Get,
  Patch,
  Req,
  Res,
  UseGuards,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  ExecutionContext,
  CanActivate,
  applyDecorators,
  createParamDecorator,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { ApiBearerAuth } from "@nestjs/swagger";
import { JwtService } from "@nestjs/jwt";
import { OAuth2Client } from "google-auth-library";
import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "crypto";
import { z } from "zod";
import type { Request, Response } from "express";
import type { User } from "@pocket/shared";
import {
  env,
  local,
  origin,
  jwtKey,
  billing,
  limits,
  mode,
  mailEnabled,
  testPayments,
} from "./config";
import { db, setting, Sql } from "./db";
import { notify, mail } from "./mail";
const jwt = new JwtService({
  secret: jwtKey,
  signOptions: { expiresIn: "15m", issuer: "pocketinternz" },
});
const email = z
  .email()
  .max(254)
  .transform((x) => x.toLowerCase());
const password = z.string().min(10).max(128);
const name = z.string().trim().min(2).max(90);
const random = () => randomBytes(40).toString("hex");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export const passwordHash = async (p: string, salt = random()) =>
  salt +
  ":" +
  (await new Promise<string>((ok, fail) =>
    scrypt(p, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 }, (e, b) =>
      e ? fail(e) : ok(b.toString("hex")),
    ),
  ));
const cookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: !local,
  path: "/api/auth",
};
async function issue(
  q: Sql,
  user: string,
  purpose: string,
  family = randomUUID() as string,
) {
  const token = random();
  await q.many(
    "insert into refresh_tokens(hash,user_id,family,purpose,expires) values($1,$2,$3,$4,now()+$5::interval)",
    [
      digest(token),
      user,
      family,
      purpose,
      purpose === "refresh" ? "14 days" : "30 minutes",
    ],
  );
  return token;
}
async function session(
  q: Sql,
  res: Response,
  id: string,
  version: number,
  family?: string,
) {
  res.cookie("refresh", await issue(q, id, "refresh", family), {
    ...cookie,
    maxAge: 1209600000,
  });
  return { access: jwt.sign({ sub: id, version }) };
}
export const userSelect =
  "select u.id,u.name,u.email,u.verified,u.role,p.college,p.department,p.year,p.skills,p.github,p.linkedin,p.avatar,p.consent from users u join student_profiles p on u.id=p.user_id ";
class Guard implements CanActivate {
  async canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest();
    try {
      const data = jwt.verify(req.headers.authorization?.split(" ")[1] || "", {
        issuer: "pocketinternz",
      });
      req.user = await db.sql.one(
        userSelect + "where u.id=$1 and u.version=$2 and active and verified",
        [data.sub, data.version],
      );
      if (
        req.user &&
        (req.user.role !== "COMPANY" || env.ENABLE_COMPANIES === "true")
      )
        return true;
    } catch {}
    throw new UnauthorizedException("Sign in to continue");
  }
}
export const Protected = () =>
  applyDecorators(UseGuards(Guard), ApiBearerAuth());
export const Me = createParamDecorator(
  (_, ctx) => ctx.switchToHttp().getRequest().user,
);
export function staff(u: User, review = false) {
  if (u.role !== "ADMIN" && !(review && u.role === "REVIEWER"))
    throw new ForbiddenException();
}
async function link(id: string, to: string, purpose: "verify-email" | "reset") {
  const url =
    origin + "/" + purpose + "?token=" + (await issue(db.sql, id, purpose));
  await mail(
    to,
    purpose === "reset" ? "Reset your password" : "Verify your email",
    "Use this private link within 30 minutes. Ignore it if you did not request it.",
    url,
  );
  return { ok: true };
}
async function create(
  q: Sql,
  n: string,
  e: string,
  pass: string | null,
  google: string | null,
  referral?: unknown,
) {
  const u = await q.one(
    "insert into users(name,email,password,google_id,verified) values($1,$2,$3,$4,$5) on conflict do nothing returning id,version",
    [n, e, pass, google, !!google],
  );
  if (!u)
    throw new ConflictException(
      "Account exists. Sign in or reset your password.",
    );
  const code = z.uuid().safeParse(referral);
  if (code.success)
    await q.many(
      "insert into referrals(student,inviter) select $1,id from users where invite_code=$2 and active and verified and id<>$1",
      [u.id, code.data],
    );
  await q.many("insert into student_profiles(user_id) values($1)", [u.id]);
  await notify(
    q,
    u.id,
    "Welcome to PocketInternz",
    "Choose a program and build your first practical project.",
  );
  return u;
}
@Controller()
export class Auth {
  @Get("health") health() {
    return { ok: true };
  }
  @Get("config") async config() {
    return {
      local,
      google: env.GOOGLE_CLIENT_ID || "",
      limit: await setting("daily_limit"),
      billing,
      mode,
      mailEnabled,
      testPayments,
      attempts: limits.attempts,
      screenshot: limits.screenshot,
    };
  }
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("contact")
  async contact(@Body() b: unknown) {
    const v = z
      .object({ name, email, message: z.string().trim().min(8).max(4000) })
      .parse(b);
    await db.sql.many(
      "insert into inquiries(name,email,message) values($1,$2,$3)",
      [v.name, v.email, v.message],
    );
    return { ok: true };
  }
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("auth/register")
  async register(@Body() b: unknown) {
    if (!mailEnabled)
      throw new ForbiddenException(
        "Email service disabled. Use Google sign-in or contact staff.",
      );
    const v = z
      .object({ name, email, password, referral: z.unknown().optional() })
      .parse(b);
    const hash = await passwordHash(v.password);
    const u = await db.tx((q) =>
      create(q, v.name, v.email, hash, null, v.referral),
    );
    return link(u.id, v.email, "verify-email");
  }
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post("auth/login")
  async login(@Body() b: unknown, @Res({ passthrough: true }) r: Response) {
    const v = z.object({ email, password }).parse(b),
      u = await db.sql.one("select * from users where email=$1 and active", [
        v.email,
      ]);
    const hash = await passwordHash(v.password, u?.password?.split(":")[0]);
    if (
      !u?.password ||
      !timingSafeEqual(Buffer.from(hash), Buffer.from(u.password))
    )
      throw new UnauthorizedException("Incorrect email or password");
    if (!u.verified)
      throw new ForbiddenException(
        "Check your email to verify your account first.",
      );
    return session(db.sql, r, u.id, u.version);
  }
  @Post("auth/google") async google(
    @Body("credential") credential: string,
    @Body("referral") referral: unknown,
    @Res({ passthrough: true }) r: Response,
  ) {
    if (!env.GOOGLE_CLIENT_ID) throw new ForbiddenException();
    const p = (
      await new OAuth2Client()
        .verifyIdToken({ idToken: credential, audience: env.GOOGLE_CLIENT_ID })
        .catch(() => {
          throw new UnauthorizedException();
        })
    ).getPayload();
    if (!p?.email_verified || !p.email) throw new UnauthorizedException();
    const e = p.email.toLowerCase();
    return db.tx(async (q) => {
      let u = await q.one("select * from users where email=$1 for update", [e]);
      if (!u)
        u = await create(
          q,
          p.name || e.split("@")[0],
          e,
          null,
          p.sub,
          referral,
        );
      else if (!u.active || u.google_id !== p.sub)
        throw new ForbiddenException("Use your original sign-in method");
      return session(q, r, u.id, u.version);
    });
  }
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("auth/forgot")
  async forgot(@Body("email") value: string) {
    if (!mailEnabled)
      throw new ForbiddenException(
        "Email service disabled. Use Google sign-in or contact staff.",
      );
    const e = email.parse(value),
      u = await db.sql.one(
        "select id from users where email=$1 and active and password is not null",
        [e],
      );
    if (u) await link(u.id, e, "reset");
    return { ok: true };
  }
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post("auth/resend")
  async resend(@Body("email") value: string) {
    if (!mailEnabled)
      throw new ForbiddenException(
        "Email service disabled. Use Google sign-in or contact staff.",
      );
    const e = email.parse(value),
      u = await db.sql.one(
        "select id from users where email=$1 and not verified",
        [e],
      );
    if (u) await link(u.id, e, "verify-email");
    return { ok: true };
  }
  @Post("auth/verify-email") verify(@Body("token") t: string) {
    return this.consume(t, "verify-email");
  }
  @Post("auth/reset") async reset(@Body() b: unknown) {
    const v = z.object({ token: z.string(), password }).parse(b);
    return this.consume(v.token, "reset", await passwordHash(v.password));
  }
  private consume(t: string, purpose: string, hash?: string) {
    return db.tx(async (q) => {
      const row = await q.one(
        "update refresh_tokens set used=true where hash=$1 and purpose=$2 and not used and expires>now() returning user_id",
        [digest(z.string().parse(t)), purpose],
      );
      if (!row) throw new BadRequestException("Link expired or already used");
      await q.many(
        "update users set verified=true,password=coalesce($2,password),version=version+1 where id=$1",
        [row.user_id, hash ?? null],
      );
      await q.many("update refresh_tokens set used=true where user_id=$1", [
        row.user_id,
      ]);
      return { ok: true };
    });
  }
  @Post("auth/refresh") async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) r: Response,
  ) {
    if (!req.cookies.refresh) throw new UnauthorizedException();
    const result = await db.tx(async (q) => {
      const t = await q.one(
        "select t.*,u.version from refresh_tokens t join users u on u.id=t.user_id where hash=$1 and purpose='refresh' and expires>now() and active and verified for update",
        [digest(req.cookies.refresh)],
      );
      if (!t) return null;
      if (t.used) {
        await q.many("update refresh_tokens set used=true where family=$1", [
          t.family,
        ]);
        return null;
      }
      await q.many("update refresh_tokens set used=true where hash=$1", [
        t.hash,
      ]);
      return session(q, r, t.user_id, t.version, t.family);
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  @Post("auth/logout") async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) r: Response,
  ) {
    await db.sql.many(
      "update refresh_tokens set used=true where family=(select family from refresh_tokens where hash=$1)",
      [digest(req.cookies.refresh || "")],
    );
    r.clearCookie("refresh", cookie);
    return { ok: true };
  }
  @Get("me") @Protected() me(@Me() u: User) {
    return u;
  }
  @Patch("me") @Protected() profile(@Me() u: User, @Body() b: unknown) {
    const url = z
      .url({ protocol: /^https$/ })
      .max(500)
      .or(z.literal(""));
    const v = z
      .object({
        name,
        college: z.string().max(140),
        department: z.string().max(100),
        year: z.number().int().min(1950).max(2100).nullable(),
        github: url,
        linkedin: url,
        avatar: url,
        skills: z.array(z.string().max(60)).max(30),
        consent: z.boolean(),
      })
      .parse(b);
    return db.tx(async (q) => {
      await q.many("update users set name=$1 where id=$2", [v.name, u.id]);
      await q.many(
        "update student_profiles set college=$1,department=$2,year=$3,github=$4,linkedin=$5,avatar=$6,skills=$7,consent=$8,updated_at=now() where user_id=$9",
        [
          v.college,
          v.department,
          v.year,
          v.github,
          v.linkedin,
          v.avatar,
          v.skills,
          v.consent,
          u.id,
        ],
      );
      return { ok: true };
    });
  }
}
