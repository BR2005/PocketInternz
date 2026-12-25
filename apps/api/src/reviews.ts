import {
  Controller,
  Get,
  Body,
  Param,
  Post,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { User } from "@pocket/shared";
import { z } from "zod";
import { Me, Protected, staff } from "./auth";
import { db, audit } from "./db";
import { submissionQuery } from "./learning";
import { decision } from "./jobs";
@Protected()
@Controller("staff")
export class Reviews {
  @Get("reviews") list(@Me() u: User) {
    staff(u, true);
    return db.sql.many(submissionQuery + " order by s.created_at desc");
  }
  @Post("reviews/:id") review(
    @Me() u: User,
    @Param("id") id: string,
    @Body() b: unknown,
  ) {
    staff(u, true);
    const v = z
      .object({
        status: z.enum(["PASSED", "RESUBMIT"]),
        score: z.number().int().min(0).max(100),
        reason: z.string().trim().min(10).max(2000),
        mandatoryChecked: z.boolean(),
      })
      .parse(b);
    return db.tx(async (q) => {
      const s = await q.one(
        "select s.*,e.user_id from submissions s join enrollments e on s.enrollment_id=e.id where s.id=$1 for update",
        [id],
      );
      if (
        !s ||
        s.user_id === u.id ||
        ["QUEUED", "RUNNING"].includes(s.status) ||
        (await q.one(
          "select 1 from submissions where enrollment_id=$1 and task_id=$2 and attempt>$3",
          [s.enrollment_id, s.task_id, s.attempt],
        )) ||
        (await q.one(
          "select 1 from payment_orders where enrollment_id=$1 union all select 1 from certificates where enrollment_id=$1",
          [s.enrollment_id],
        ))
      )
        throw new ConflictException(
          "Only the latest assessed attempt before checkout can be reviewed by another person.",
        );
      if (
        v.status === "PASSED" &&
        (!v.mandatoryChecked || v.score < s.policy.pass)
      )
        throw new BadRequestException(
          "Confirm all mandatory requirements and passing marks",
        );
      await q.many(
        "insert into manual_reviews(submission_id,reviewer,decision,reason,score) values($1,$2,$3,$4,$5)",
        [id, u.id, v.status, v.reason, v.score],
      );
      await decision(q, id, v.status, v.score);
      await audit(q, u.id, "review", id, v);
      return { ok: true };
    });
  }
}
