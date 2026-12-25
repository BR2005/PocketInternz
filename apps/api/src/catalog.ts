import { seedTracks } from "./tracks";
import { limits } from "./config";
import { Program, Task, issuer } from "@pocket/shared";
import { db, Sql } from "./db";
import { z } from "zod";
import { env, local } from "./config";
const seed = [
  [
    "WD",
    "Web Development",
    "Build and deploy three responsive web applications.",
    "HTML,CSS,JavaScript",
    "Design mobile-first layouts,Manage application state,Deploy interactive websites",
    [
      [
        "landing",
        "Responsive Landing Page",
        "Create a live landing page with accessible navigation and client-side contact form validation. Use a demo form without external delivery.",
        "!Responsive navigation|!Hero section|Feature cards|Contact form|Footer|Mobile compatibility|!Live deployment",
      ],
      [
        "tasks",
        "Task Management Application",
        "Build a personal task tracker with a persistent local store. Make task actions accessible from the keyboard.",
        "!Create tasks|Edit tasks|Delete tasks|!Mark tasks as completed|Filter tasks|Persistent storage|Responsive interface|!Live deployment",
      ],
      [
        "shop",
        "E-Commerce Application",
        "Use demonstration products and simulated checkout only. Include prices, product details and an editable basket.",
        "!Product listing|Product search|Category filtering|Product details|!Shopping cart|Quantity management|Cart total calculation|Responsive interface|!Live deployment",
      ],
    ],
  ],
  [
    "PY",
    "Python Programming",
    "Turn everyday workflows into reliable Python tools.",
    "Python,CSV,SQLite",
    "Validate inputs,Write automated tests,Query relational data",
    [
      [
        "python",
        "Expense Tracker CLI",
        "Write a command-line ledger with sample purchases and meaningful error messages.",
        "!Add expenses|Validate amounts and dates|Filter by month|!Persist CSV records|Calculate totals by category|Test malformed rows|Document CLI usage",
      ],
      [
        "python",
        "Log Analysis Utility",
        "Parse sample application logs and export a structured summary.",
        "!Stream input file|Parse timestamps|Count severities|Handle malformed lines|Filter date range|!Export JSON report|Test with sample fixtures",
      ],
      [
        "python",
        "Inventory Manager",
        "Build a SQLite inventory tool and demonstrate changes using sample stock.",
        "!SQLite schema|Create and edit items|Prevent negative stock|Search inventory|!Record stock movements|Generate low-stock report|Unit tests|Setup instructions",
      ],
    ],
  ],
  [
    "DS",
    "Data Science",
    "Explore data, communicate patterns and validate a prediction model.",
    "Python,pandas,Visualization,scikit-learn",
    "Clean datasets,Explain trends,Measure model quality",
    [
      [
        "data",
        "Retail Data Preparation",
        "Prepare a public retail dataset and record every cleaning decision in a notebook.",
        "!Dataset citation|Profile columns|Remove duplicates|Address missing values|Validate types|!Compare before and after|Visualize missingness",
      ],
      [
        "data",
        "Exploratory Sales Analysis",
        "Explore sales over time and explain which categories drive the changes.",
        "!Research question|Aggregate by month|Segment categories|Explore outliers|!Labelled visualizations|Summarize insights|Discuss limitations",
      ],
      [
        "data",
        "Demand Prediction Study",
        "Build a baseline and a regression model for a numeric target.",
        "!Define prediction target|!Holdout split|Prevent data leakage|Compare baseline|Report MAE|Plot residuals|Explain limitations|Reproducible notebook",
      ],
    ],
  ],
] as const;
export const taskSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().min(10).max(3000),
  position: z.number().int().positive(),
  strategy: z.enum(["landing", "tasks", "shop", "python", "data", "static"]),
  repo: z.boolean(),
  requirements: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(150),
        mandatory: z.boolean(),
      }),
    )
    .min(1)
    .max(40),
  rubric: z
    .record(
      z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
      z.number().int().positive(),
    )
    .refine(
      (r) => Object.values(r).reduce((a, b) => a + b, 0) === 100,
      "Weights must total 100",
    ),
});
export async function saveTask(
  q: Sql,
  p: string,
  t: Omit<Task, "id">,
  id?: string,
) {
  const row = await q.one(
    "insert into tasks(id,program_id,title,description,position,strategy,repo) values(coalesce($1,gen_random_uuid()),$2,$3,$4,$5,$6,$7) on conflict(id) do update set title=$3,description=$4,position=$5,strategy=$6,repo=$7 where tasks.program_id=$2 returning id",
    [id ?? null, p, t.title, t.description, t.position, t.strategy, t.repo],
  );
  for (const table of ["task_requirements", "evaluation_rubrics"])
    await q.many("delete from " + table + " where task_id=$1", [row.id]);
  for (const r of t.requirements)
    await q.many("insert into task_requirements values($1,$2,$3)", [
      row.id,
      r.label,
      r.mandatory,
    ]);
  for (const [k, v] of Object.entries(t.rubric))
    await q.many("insert into evaluation_rubrics values($1,$2,$3)", [
      row.id,
      k,
      v,
    ]);
}
export async function seedPrograms() {
  await db.tx(async (q) => {
    await q.many("lock table programs in exclusive mode");
    for (const [code, name] of [
      ...seed,
      ["AI", "Artificial Intelligence"],
      ["CS", "Cybersecurity"],
      ["CC", "Cloud Computing"],
    ])
      await q.many(
        "insert into program_domains values($1,$2) on conflict do nothing",
        [code, name],
      );
    if (!local && env.SEED_PROGRAMS !== "true") return;
    if (!(await q.one("select id from programs limit 1")))
      for (const [code, title, desc, skills, outcomes, tasks] of seed) {
        const p = await q.one(
          "insert into programs(title,slug,code,description,difficulty,days,skills,outcomes,pass,price,type,issuer,published,flexible,category) values($1,$2,$3,$4,$5,30,$6,$7,60,$10,$8,$9,true,true,$11) returning id",
          [
            title,
            title.toLowerCase().replaceAll(" ", "-"),
            code,
            desc,
            code === "DS" ? "Intermediate" : "Beginner",
            skills.split(","),
            outcomes.split(","),
            code === "WD" ? "Virtual job simulation" : "Practical training",
            issuer,
            code === "PY" ? 0 : limits.price * 100,
            code === "DS" ? "Data & AI" : "Development",
          ],
        );
        for (const [i, [strategy, name, description, req]] of tasks.entries()) {
          const rubric: Record<string, number> =
            code === "WD"
              ? {
                  requirements: 30,
                  functionality: 25,
                  ui_ux: 15,
                  responsiveness: 10,
                  terminal: 10,
                  consistency: 10,
                }
              : code === "PY"
                ? {
                    requirements: 30,
                    logic: 30,
                    code_quality: 15,
                    terminal: 10,
                    consistency: 15,
                  }
                : {
                    requirements: 30,
                    methodology: 30,
                    visualizations: 20,
                    reproducibility: 10,
                    consistency: 10,
                  };
          await saveTask(q, p.id, {
            title: name,
            description,
            strategy,
            position: i + 1,
            repo: false,
            rubric,
            requirements: req.split("|").map((x) => ({
              label: x.replace(/^!/, ""),
              mandatory: x.startsWith("!"),
            })),
          });
        }
      }
    await seedTracks(q);
  });
}
export const catalogQuery = `select p.*,d.title as domain,coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object(
'requirements',(select jsonb_agg(jsonb_build_object('label',label,'mandatory',mandatory) order by mandatory desc,label) from task_requirements r where r.task_id=t.id),
'rubric',(select jsonb_object_agg(criterion,marks) from evaluation_rubrics r where r.task_id=t.id)) order by t.position)
from tasks t where t.program_id=p.id),'[]') as tasks from programs p join program_domains d on d.code=p.code `;
export function catalog(q = db.sql, all = false) {
  return q.many<Program>(
    catalogQuery +
      (all ? "" : "where p.published ") +
      " order by p.created_at, case p.code when 'WD' then 1 when 'PY' then 2 when 'DS' then 3 else 4 end,p.title",
  );
}
