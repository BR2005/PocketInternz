import { Controller, Get, Param, Res, NotFoundException } from "@nestjs/common";
import { Response } from "express";
import { User } from "@pocket/shared";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { origin, env } from "./config";
import { createOffer, offerTemplateVersion } from "./letters";
import { db } from "./db";
import { credentialsQuery } from "./learning";
import { Me, Protected } from "./auth";
type Details = {
  name: string;
  title: string;
  issuer: string;
  type: string;
  completed: Date;
  days: number;
  skills: string[];
  simulated: boolean;
  results?: { title: string; score: number }[];
  grade: string;
};
export async function pdf(id: string, d: Details, issue: Date) {
  const url = origin + "/verify/" + id;
  const qr = await QRCode.toBuffer(url, {
    width: 480,
    margin: 1,
    errorCorrectionLevel: "M",
  });
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 0,
    info: { Title: "PocketInternz | " + id },
  });
  const chunks: Buffer[] = [];
  const data = new Promise<Buffer>((ok, fail) => {
    doc.on("data", (b) => chunks.push(b));
    doc.on("end", () => ok(Buffer.concat(chunks)));
    doc.on("error", fail);
  });
  const navy = "#102947",
    gold = "#b58537",
    white = "#ffffff",
    muted = "#466380";
  const label = (
    s: string,
    y: number,
    size: number,
    font = "Helvetica",
    color = navy,
    x = 75,
    width = 692,
  ) => {
    doc.font(font).fontSize(size);
    while (size > 7 && doc.widthOfString(s) > width) doc.fontSize(--size);
    doc
      .fillColor(color)
      .text(s, x, y, { align: "center", width, height: 44, ellipsis: true });
  };
  const date = (s: Date) =>
    new Date(s).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  doc
    .rect(0, 0, 842, 596)
    .fill(white)
    .lineWidth(2)
    .rect(22, 22, 798, 551)
    .stroke(navy)
    .lineWidth(0.8)
    .rect(30, 30, 782, 535)
    .stroke(gold);
  for (const [x, y, turn] of [
    [0, 0, 0],
    [842, 595, 180],
  ]) {
    doc
      .save()
      .translate(x, y)
      .rotate(turn)
      .path("M0 0H178L140 17H17V140L0 178Z")
      .fill(navy)
      .path("M0 190L40 90V40H90L190 0H211L100 47H47V100L0 211Z")
      .fill(gold)
      .restore();
  }
  doc
    .save()
    .translate(326, 55)
    .scale(0.83)
    .path("M3 9L22 1L41 9V29Q41 35 22 45Q3 35 3 29Z")
    .fill(navy)
    .lineWidth(3)
    .path("M3 9L22 17L41 9M14 25L20 31L30 20")
    .stroke(white)
    .restore();
  label("PocketInternz", 63, 21, "Helvetica-Bold", navy, 363, 150);
  label(
    "A Division of ISQUARE TECH SOLUTIONS",
    101,
    10,
    "Helvetica-Bold",
    muted,
  );
  label("Certificate of Completion", 130, 43, "Times-Bold");
  label("THIS CERTIFIES THAT", 198, 11, "Helvetica-Bold", gold);
  label(d.name, 222, 36, env.CERT_FONT_PATH || "Times-Italic");
  doc.moveTo(213, 269).lineTo(629, 269).stroke(gold);
  label(
    "successfully completed the " +
      d.days +
      "-day " +
      d.type.toLowerCase() +
      " in",
    283,
    14,
  );
  label(d.title, 311, 28, "Helvetica-Bold");
  label(
    "Skills demonstrated   •   " + d.skills.join("   /   "),
    357,
    13,
    "Helvetica",
    muted,
  );
  label(
    "Grade   " +
      d.grade +
      "      |      Completed   " +
      date(d.completed) +
      "      |      Issued   " +
      date(issue),
    385,
    12,
    "Helvetica-Bold",
  );
  if (d.simulated)
    label(
      "LOCAL SIMULATION  /  NO CREDENTIAL VALUE",
      415,
      12,
      "Helvetica-Bold",
      "#b13439",
    );
  doc.image(qr, 76, 445, { width: 89 });
  label("CREDENTIAL ID", 459, 10, "Helvetica-Bold", gold);
  label(id, 478, 14, "Helvetica-Bold");
  label(url, 504, 10, "Helvetica", muted, 170, 500);
  doc.link(170, 500, 500, 24, url);
  if (env.SIGNATURE_PATH) {
    doc.image(env.SIGNATURE_PATH, 661, 437, { fit: [110, 50] });
    label("Authorized signatory", 498, 10, "Helvetica", muted, 637, 155);
  }
  if (d.results?.length) {
    for (let i = 0; i < d.results.length; i += 7) {
      doc.addPage();
      doc.rect(20, 20, 802, 555).lineWidth(2).stroke(gold);
      label("PocketInternz", 48, 18, "Helvetica-Bold");
      label("Project evaluation report", 81, 31, "Times-Bold");
      label(d.name + "  /  " + d.title, 130, 16);
      for (const [index, row] of d.results.slice(i, i + 7).entries()) {
        const y = 187 + index * 41;
        label(row.title, y, 13, "Helvetica", navy, 60, 580);
        label(row.score + " / 100", y, 13, "Helvetica-Bold", navy, 655, 120);
      }
      label(id + "    |    " + d.grade, 491, 13, "Helvetica-Bold");
      label(d.simulated ? "SIMULATION / NO CREDENTIAL VALUE" : url, 524, 10);
    }
  }
  doc.end();
  return data;
}
@Controller()
export class Certificates {
  @Get("verify/:credential") async verify(@Param("credential") value: string) {
    const id = value.toUpperCase();
    const c = await db.sql.one(credentialsQuery + " where c.credential=$1", [
      id,
    ]);
    await db.sql.many(
      "insert into certificate_verification_logs(credential,status) values($1,$2)",
      [c?.credential ?? null, c?.status || "INVALID"],
    );
    if (!c) return { status: "INVALID" };
    const { enrollment_id, ...safe } = c;
    return safe;
  }
  @Get("letters/:kind/:id") @Protected() async letter(
    @Param("id") id: string,
    @Param("kind") kind: string,
    @Me() user: User,
    @Res() res: Response,
  ) {
    if (!["offer", "lor"].includes(kind)) throw new NotFoundException();
    const file = await db.tx(async (q) => {
      const e = await q.one(
        "select id from enrollments where id=$1 and user_id=$2 for update",
        [id, user.id],
      );
      if (!e) throw new NotFoundException();
      if (
        kind === "offer" &&
        !(await q.one(
          "select 1 from program_letters where enrollment_id=$1 and kind='OFFER' and template_version >= $2",
          [id, offerTemplateVersion],
        ))
      )
        await createOffer(q, id);
      return q.one(
        "select l.pdf from program_letters l left join payments a on a.id=l.payment_id left join certificates c on c.enrollment_id=l.enrollment_id where l.enrollment_id=$1 and l.kind=$2 and (l.kind='OFFER' or (a.status in ('CAPTURED','PARTIAL_REFUND') and c.status='VERIFIED'))",
        [id, kind.toUpperCase()],
      );
    });
    if (!file) throw new NotFoundException("Letter unavailable");
    res
      .set("Cache-Control", "private,no-store")
      .attachment("PocketInternz-" + kind + ".pdf")
      .type("application/pdf")
      .send(Buffer.from(file.pdf));
  }
  @Get("certificate/:credential") @Protected() async download(
    @Param("credential") id: string,
    @Me() u: User,
    @Res() res: Response,
  ) {
    const c = await db.sql.one(
      "select c.pdf from certificates c join enrollments e on c.enrollment_id=e.id where c.credential=$1 and e.user_id=$2 and c.status='VERIFIED'",
      [id, u.id],
    );
    if (!c?.pdf) throw new NotFoundException("Certificate unavailable");
    res
      .type("application/pdf")
      .set("Cache-Control", "private,no-store")
      .attachment(id + ".pdf")
      .send(Buffer.from(c.pdf));
  }
}
