import { Career } from "./career";
import "reflect-metadata";
import { NestFactory, APP_GUARD } from "@nestjs/core";
import {
  Module,
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import cookies from "cookie-parser";
import { ZodError } from "zod";
import { db } from "./db";
import { origin, env, local, hops, mode, billing, mailEnabled } from "./config";
import { documentBodies } from "./openapi";
import { Admin } from "./admin";
import { Certificates } from "./certificates";
import { Payments } from "./payments";
import { Reviews } from "./reviews";
import { jobs } from "./jobs";
import { Learning } from "./learning";
import { seedPrograms } from "./catalog";
import { Auth } from "./auth";
import { flushMail } from "./mail";
@Catch()
class Errors implements ExceptionFilter {
  catch(e: any, host: ArgumentsHost) {
    const status =
      e instanceof HttpException
        ? e.getStatus()
        : e instanceof ZodError || e.code === "22P02"
          ? 400
          : e.code === "23505"
            ? 409
            : 500;
    if (status === 500) console.error(e.name, e.code);
    host
      .switchToHttp()
      .getResponse()
      .status(status)
      .json({
        message:
          e instanceof ZodError
            ? e.issues.map((i) => i.path.join(".") + " " + i.message).join(", ")
            : e instanceof HttpException
              ? e.message
              : status === 409
                ? "Already exists"
                : status === 400
                  ? "Invalid identifier"
                  : "Unable to complete request",
      });
  }
}
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }])],
  controllers: [Career, Auth, Learning, Reviews, Payments, Certificates, Admin],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class App {}
export async function start(port = Number(env.PORT || 3000)) {
  await db.init();
  await seedPrograms();
  const app = await NestFactory.create(App, {
    rawBody: true,
    logger: ["error", "warn"],
  });
  if (hops) app.getHttpAdapter().getInstance().set("trust proxy", hops);
  app.setGlobalPrefix("api");
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: {
        directives: { "script-src": ["'self'", "'unsafe-inline'"] },
      },
    }),
    cookies(),
  );
  app.enableCors({ origin, credentials: true });
  app.useGlobalFilters(new Errors());
  SwaggerModule.setup(
    "docs",
    app,
    documentBodies(
      SwaggerModule.createDocument(
        app,
        new DocumentBuilder()
          .setTitle("PocketInternz")
          .setVersion("1")
          .addBearerAuth()
          .build(),
      ),
    ),
  );
  const stopJobs = jobs();
  const timer = setInterval(
    () => {
      if (mailEnabled)
        void flushMail().catch(() => console.error("Outbox unavailable"));
    },
    local ? 10000 : 60000,
  );
  timer.unref();
  await app.listen(port, env.BIND_HOST || (local ? "127.0.0.1" : "0.0.0.0"));
  console.log(
    "PocketInternz",
    local ? "LOCAL DEVELOPMENT" : "production",
    await app.getUrl(),
    { mode, billing, mailEnabled },
  );
  return {
    app,
    stop: async () => {
      clearInterval(timer);
      await stopJobs();
      await app.close();
      await db.close();
    },
  };
}
if (require.main === module)
  start()
    .then(({ stop }) => {
      let closing = false;
      const shutdown = async () => {
        if (closing) return;
        closing = true;
        try {
          await stop();
        } catch (e) {
          console.error("Shutdown failed", e);
          process.exitCode = 1;
        }
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    })
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
