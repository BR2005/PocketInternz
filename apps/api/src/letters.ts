import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { env, origin, local } from "./config";
import { Sql } from "./db";

type Letter = {
  name: string;
  title: string;
  issuer: string;
  type: string;
  days: number;
} & (
  | { kind: "OFFER"; start: Date; deadline: Date; id: string }
  | {
      kind: "LOR";
      credential: string;
      completed: Date;
      grade: string;
      skills: string[];
      simulated: boolean;
    }
);

const date = (s: Date) =>
  new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

export const offerTemplateVersion = 4;
const accent = "#4F46E5",
  ink = "#0F172A",
  regular = "Jakarta",
  heavy = "JakartaExtraBold";
const offerTitle = "Program Offer Letter";

function drawOfferHeader(doc: PDFKit.PDFDocument) {
  doc.registerFont(
    regular,
    require.resolve("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff"),
  );
  doc.registerFont(
    heavy,
    require.resolve("@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff"),
  );
  doc.rect(0, 0, 596, 6).fill(accent);
  doc.save().rect(0, 6, 596, 105).clip();
  for (let i = 0; i < 5; i++) {
    doc
      .save()
      .translate(498 + i * 23, 16)
      .rotate(35)
      .roundedRect(-63, -63, 126, 126, 30)
      .lineWidth(1.3)
      .stroke("#DEDEFF")
      .restore();
  }
  doc.restore();
  // Match the website's pocket and check mark in public/logo.svg.
  doc
    .save()
    .translate(43, 36)
    .scale(0.91)
    .path("M3 9L22 1L41 9V29Q41 35 22 45Q3 35 3 29Z")
    .fill(accent)
    .lineJoin("round")
    .path("M3 9L22 17L41 9")
    .lineWidth(3)
    .stroke("white")
    .lineCap("round")
    .path("M14 25L20 31L30 20")
    .lineWidth(4)
    .stroke("white")
    .restore();
  doc
    .font(heavy)
    .fontSize(23)
    .fillColor(ink)
    .text("Pocket", 91, 39, { continued: true, characterSpacing: -0.8 })
    .fillColor(accent)
    .text("Internz", { characterSpacing: -0.8 });
  doc.rect(46, 110, 503, 1).fill("#E3E7F0");
}

function drawOffer(
  doc: PDFKit.PDFDocument,
  d: Extract<Letter, { kind: "OFFER" }>,
  line: (
    text: string,
    x: number,
    y: number,
    width: number,
    size: number,
    font?: string,
    color?: string,
  ) => void,
  qr: Buffer,
  link: string,
  ref: string,
) {
  const muted = "#536079";
  line(ref, 46, 132, 345, 10, heavy, muted);
  doc
    .font(regular)
    .fontSize(11)
    .text(date(d.start), 396, 131, { width: 153, align: "right" });
  doc
    .font(heavy)
    .fontSize(34)
    .fillColor(accent)
    .text("Program ", 44, 159, { continued: true, characterSpacing: -1.2 })
    .fillColor(ink)
    .text("Offer Letter", { characterSpacing: -1.2 });
  line("Dear " + d.name + ",", 46, 231, 503, 17, env.CERT_FONT_PATH || heavy);
  const paragraph = (text: string, y: number) => {
    doc
      .font(regular)
      .fontSize(11.5)
      .fillColor(ink)
      .text(text, 46, y, { width: 503, lineGap: 4 });
  };
  paragraph(
    "Congratulations! We are pleased to offer you a place in the PocketInternz program below. Your enrollment is confirmed and you can begin your first project today.",
    269,
  );
  doc
    .roundedRect(46, 332, 503, 143, 14)
    .lineWidth(1)
    .fillAndStroke("#F5F5FF", "#DEDEFF");
  line(d.type.toUpperCase(), 65, 348, 460, 9, heavy, accent);
  line(d.title, 65, 364, 463, 20, heavy);
  doc.moveTo(65, 403).lineTo(529, 403).lineWidth(0.8).stroke("#DADAF7");
  for (const [x, label, value] of [
    [65, "START DATE", date(d.start)],
    [223, "DURATION", d.days + " days"],
    [368, "SUBMIT BY", date(d.deadline) + " (IST)"],
  ] as const) {
    line(label, x, 417, 144, 9, heavy, muted);
    line(value, x, 434, 157, 12, heavy);
  }
  line("Your first project", 46, 500, 503, 15, heavy);
  paragraph(
    "Open My Tasks in your dashboard to read the project brief and check the deadline. Submit your work for feedback and make any needed revisions. To complete your program, pass every required project.",
    531,
  );
  line(
    "We look forward to seeing what you build.",
    46,
    605,
    503,
    12,
    heavy,
    accent,
  );
  if (env.SIGNATURE_PATH)
    doc.image(env.SIGNATURE_PATH, 46, 635, { fit: [120, 34] });
  doc.rect(46, 674, 130, 1).fill("#C7D2FE");
  line("Program Office", 46, 682, 205, 12, heavy);
  line("PocketInternz", 46, 701, 205, 11, heavy, accent);
  doc.image(qr, 471, 641, { width: 78 }).link(471, 641, 78, 78, link);
  line("My Internships", 339, 662, 125, 12, heavy);
  line("Scan or click to open", 339, 682, 125, 10, regular, muted);
  doc.link(337, 662, 127, 38, link);
  line(
    "Participation is free. This educational offer does not guarantee employment, compensation or placement.",
    46,
    735,
    504,
    10,
    regular,
    muted,
  );
  if (local)
    line(
      "DEVELOPMENT SAMPLE   /   NOT VALID FOR OFFICIAL USE",
      46,
      759,
      500,
      9,
      heavy,
      "#9F3046",
    );
  doc.rect(0, 784, 596, 58).fill(accent);
  doc
    .fillColor("white")
    .font(heavy)
    .fontSize(11)
    .text("PocketInternz, a division of I Square Tech Solutions", 0, 807, {
      width: doc.page.width,
      align: "center",
    });
}

export async function letterPdf(d: Letter) {
  const offer = d.kind === "OFFER",
    navy = "#102747",
    gold = "#BB8833",
    muted = "#465B74";
  const ref = offer
    ? "PIZ-OFFER-" + d.id.replaceAll("-", "").slice(0, 16).toUpperCase()
    : d.credential;
  const link = offer
    ? origin + "/dashboard/internships"
    : origin + "/verify/" + ref;
  const qr = await QRCode.toBuffer(link, { width: 360, margin: 1 });
  const title = offer ? offerTitle : "Letter of Recommendation";
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    info: { Title: title, Author: offer ? "PocketInternz" : d.issuer },
  });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((ok, fail) => {
    doc.on("data", (b) => chunks.push(b));
    doc.on("end", () => ok(Buffer.concat(chunks)));
    doc.on("error", fail);
  });
  const line = (
    text: string,
    x: number,
    y: number,
    width: number,
    size: number,
    font = offer ? regular : "Helvetica",
    color = offer ? ink : navy,
  ) => {
    doc.font(font).fontSize(size);
    while (size > 6 && doc.widthOfString(text) > width) doc.fontSize(--size);
    doc.fillColor(color).text(text, x, y, { lineBreak: false });
  };
  if (d.kind === "OFFER") {
    drawOfferHeader(doc);
    drawOffer(doc, d, line, qr, link, ref);
    doc.end();
    return result;
  }
  doc.rect(0, 0, 596, 112).fill(navy);
  doc.path("M365 112 L477 0 H596 V112Z").fill("#1D3C64");
  doc.path("M442 112 L554 0 H596 V112Z").fill("#294C76");
  doc.path("M396 112 L508 0 M510 112 L596 26").lineWidth(1.25).stroke(gold);
  doc.rect(0, 112, 596, 4).fill(gold);
  doc
    .save()
    .translate(45, 31)
    .path("M3 9L22 1L41 9V29Q41 35 22 45Q3 35 3 29Z")
    .fill("#E6BD70")
    .path("M3 9L22 17L41 9M14 25L20 31L30 20")
    .lineWidth(3)
    .stroke(navy)
    .restore();
  line("PocketInternz", 98, 34, 250, 24, "Helvetica-Bold", "white");
  line(d.issuer, 99, 66, 250, 10, "Helvetica-Bold", "#D4DEEC");
  line(ref, 46, 145, 335, 10, "Helvetica-Bold", muted);
  line(date(new Date()), 447, 145, 102, 11, "Helvetica", muted);
  line(title, 45, 179, 505, 34, "Times-Bold");
  doc.rect(46, 226, 44, 3).fill(gold);
  line("RECOMMENDED CANDIDATE", 46, 255, 500, 9, "Helvetica-Bold", muted);
  line(d.name, 46, 274, 503, 24, env.CERT_FONT_PATH || "Helvetica-Bold");
  doc.roundedRect(45, 319, 505, 93, 9).fill("#F0F4FA");
  line(d.title, 61, 335, 470, 17, "Helvetica-Bold");
  line(
    d.type + "   /   " + d.days + " days",
    61,
    359,
    465,
    11,
    "Helvetica",
    muted,
  );
  line(
    "Completed " + date(d.completed) + "     •     Grade: " + d.grade,
    61,
    382,
    470,
    11,
    "Helvetica-Bold",
  );
  const paragraphs = [
    "To whom it may concern,",
    "We recommend the candidate named above for opportunities that build on the practical skills demonstrated in this program. The candidate passed all required project assessments and earned the grade shown above.",
    "This recommendation reflects assessed project work in " +
      (d.skills.slice(0, 3).join(", ").slice(0, 95) || d.title) +
      ". It is based on the PocketInternz training record and does not attest to employment or workplace supervision.",
  ];
  let y = 437;
  for (const p of paragraphs) {
    doc
      .font("Helvetica")
      .fontSize(12)
      .fillColor(navy)
      .text(p, 46, y, { width: 503, lineGap: 4 });
    y = doc.y + 13;
  }
  if (env.SIGNATURE_PATH)
    doc.image(env.SIGNATURE_PATH, 46, 647, { fit: [120, 38] });
  line("Program Office", 46, 694, 300, 13, "Helvetica-Bold");
  line(d.issuer, 46, 714, 300, 10, "Helvetica", muted);
  doc.image(qr, 470, 647, { width: 78 }).link(470, 647, 78, 78, link);
  line("Verify certificate", 448, 731, 105, 9, "Helvetica-Bold", muted);
  if (local || d.simulated)
    line(
      "DEVELOPMENT SAMPLE   /   NOT VALID FOR OFFICIAL USE",
      46,
      753,
      500,
      10,
      "Helvetica-Bold",
      "#9F3046",
    );
  doc.rect(0, 784, 596, 58).fill(navy);
  line(
    "Learn by Doing. Prove with Projects.",
    46,
    806,
    335,
    12,
    "Times-Italic",
    "#F4D9A1",
  );
  line(new URL(origin).host, 386, 806, 168, 10, "Helvetica", "white");
  doc.end();
  return result;
}

export async function createOffer(q: Sql, enrollment: string) {
  const row = await q.one(
    "select e.id,e.created_at,e.deadline,u.name,p.title,p.issuer,p.type,coalesce(e.duration,p.days) days from enrollments e join programs p on p.id=e.program_id join users u on u.id=e.user_id where e.id=$1",
    [enrollment],
  );
  const file = await letterPdf({
    kind: "OFFER",
    id: row.id,
    start: row.created_at,
    deadline: row.deadline,
    name: row.name,
    title: row.title,
    type: row.type,
    days: row.days,
    issuer: row.issuer,
  });
  await q.many(
    "insert into program_letters(enrollment_id,kind,pdf,template_version) values($1,'OFFER',$2,$3) on conflict(enrollment_id,kind) do update set pdf=excluded.pdf, template_version=excluded.template_version where program_letters.template_version < excluded.template_version",
    [enrollment, file, offerTemplateVersion],
  );
}
