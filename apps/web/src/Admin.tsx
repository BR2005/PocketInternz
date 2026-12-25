import { useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  ListChecks,
  Calendar,
  Files,
  Sparkles,
  ClipboardCheck,
  Wallet,
  Award,
  Building,
  ChartBar,
  Bell,
  Settings,
  ScrollText,
  Mail,
} from "lucide-react";
import { Program, Submission, Task } from "@pocket/shared";
import { Brief } from "./Learning";
import { Shell, Result, Metrics, Chart } from "./Dashboard";
import { api, useMe, act } from "./api";
import { Button, Empty, Loading, human, money } from "./ui";
const links = [
  ["Overview", "", LayoutDashboard],
  ["Students", "students", Users],
  ["Programs", "programs", BookOpen],
  ["Tasks", "tasks", ListChecks],
  ["Enrollments", "enrollments", Calendar],
  ["Submissions", "submissions", Files],
  ["AI Evaluations", "evaluations", Sparkles],
  ["Manual Reviews", "reviews", ClipboardCheck],
  ["Payments", "payments", Wallet],
  ["Certificates", "certificates", Award],
  ["Company Partners", "partners", Building],
  ["Analytics", "analytics", ChartBar],
  ["Notifications", "notifications", Bell],
  ["Inquiries", "inquiries", Mail],
  ["Settings", "settings", Settings],
  ["Audit Logs", "audit", ScrollText],
] as const;
type Row = Record<string, any>;
const asText = (x: unknown) =>
  typeof x === "object" ? JSON.stringify(x) : String(x ?? "");
function csv(data: Row[]) {
  if (!data.length) return;
  const cols = Object.keys(data[0]);
  const rows = [cols, ...data.map((r) => cols.map((c) => asText(r[c])))];
  const csv = rows
    .map((row) =>
      row
        .map(
          (cell) =>
            '"' +
            (/^[=+@\-\t\r]/.test(cell) ? "'" : "") +
            cell.replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "PocketInternz.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Reports({ page }: { page: string }) {
  const { data, error } = useQuery({
    queryKey: ["report", page],
    queryFn: () => api<Row[]>("/admin/reports/" + page),
  });
  const [search, set] = useState("");
  if (error) return <Empty>{error.message}</Empty>;
  if (!data) return <Loading />;
  const rows = data.filter((r) =>
    asText(r).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      {page === "notifications" && (
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const b = Object.fromEntries(new FormData(e.currentTarget));
            void act(
              () => api("/admin/notifications", b),
              "Notification queued",
            );
          }}
        >
          <h3>Send a notification</h3>
          {["email", "subject", "body"].map((k) => (
            <label key={k}>
              {human(k)}
              <input required name={k} />
            </label>
          ))}
          <Button>Send</Button>
        </form>
      )}
      {page === "partners" && (
        <p>
          Sponsored programs are disabled. Only approved partnerships may be
          announced.
        </p>
      )}
      <div className="card stack">
        <input
          aria-label="Filter records"
          placeholder="Filter records"
          value={search}
          onChange={(e) => set(e.target.value)}
        />
        {!rows.length ? (
          <Empty>No records found.</Empty>
        ) : (
          <>
            <Button variant="outline" onClick={() => csv(rows)}>
              Export CSV
            </Button>
            <div className="overflow-auto">
              <table>
                <thead>
                  <tr>
                    {Object.keys(rows[0]).map((c) => (
                      <th key={c}>{human(c)}</th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      {Object.keys(rows[0]).map((k) => (
                        <td key={k}>{asText(r[k])}</td>
                      ))}
                      <td>
                        {page === "students" && (
                          <Button
                            size="sm"
                            onClick={() =>
                              act(() =>
                                api("/admin/students/" + r.id, {
                                  active: !r.active,
                                }),
                              )
                            }
                          >
                            {r.active ? "Suspend" : "Reactivate"}
                          </Button>
                        )}
                        {page === "certificates" && r.status === "VERIFIED" && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              const reason = prompt(
                                "Reason for revocation (8 characters minimum)",
                              );
                              if (reason)
                                void act(() =>
                                  api("/admin/revoke/" + r.credential, {
                                    reason,
                                  }),
                                );
                            }}
                          >
                            Revoke
                          </Button>
                        )}
                        {page === "settings" && (
                          <Button
                            size="sm"
                            onClick={() => {
                              const value =
                                r.key === "enrollment_gate"
                                  ? r.value === 1
                                    ? "2"
                                    : "1"
                                  : prompt("New " + human(r.key), r.value);
                              if (value)
                                void act(() =>
                                  api("/admin/settings", {
                                    key: r.key,
                                    value: Number(value),
                                  }),
                                );
                            }}
                          >
                            {r.key === "enrollment_gate"
                              ? r.value === 1
                                ? "Pause enrollment"
                                : "Resume enrollment"
                              : "Change"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
function Overview() {
  const { data, error } = useQuery({
    queryKey: ["overview"],
    queryFn: () => api<Row>("/admin/overview"),
  });
  if (error) return <Empty>{error.message}</Empty>;
  if (!data) return <Loading />;
  return (
    <>
      <Metrics
        values={Object.fromEntries(
          Object.entries(data).map(([k, v]) => [
            k,
            v == null
              ? "—"
              : ["revenue", "month_revenue", "ai_expenses"].includes(k)
                ? money(Number(v))
                : v,
          ]),
        )}
      />
      <Chart
        rows={[
          "students",
          "active_enrollments",
          "completed_programs",
          "certificates_issued",
        ].map((k) => ({ label: human(k), value: Number(data[k]) }))}
      />
      <p>
        Revenue excludes refunds. Monthly totals use the payment month in UTC.
        Evidence estimates count older files at 2 MB each. Check actual storage
        and egress in Supabase. AI expenses include priced calls only. A dash
        indicates unavailable data.
      </p>
    </>
  );
}
function Reviews({ page }: { page: string }) {
  const { data, error } = useQuery({
    queryKey: ["staff"],
    queryFn: () => api<Submission[]>("/staff/reviews"),
  });
  if (error) return <Empty>{error.message}</Empty>;
  if (!data) return <Loading />;
  const rows = data.filter((s) =>
    page === "reviews"
      ? s.status === "MANUAL_REVIEW"
      : page === "evaluations"
        ? s.report?.source === "Gemini"
        : true,
  );
  return rows.length ? (
    <>
      <Button variant="outline" onClick={() => csv(rows)}>
        Export CSV
      </Button>
      {rows.map((s) => (
        <details className="card" key={s.id}>
          <summary>
            {s.title} · {s.status} · {s.id.slice(0, 8)}
          </summary>
          <div className="stack mt-4">
            <Brief task={s.policy} />
            <b>Pass at {s.policy.pass} / 100</b>
            <p>{s.description}</p>
            <p>{[s.url, s.repo, s.dataset].filter(Boolean).join(" · ")}</p>
            {s.url && (
              <a
                className="accent"
                target="_blank"
                rel="noopener noreferrer"
                href={s.url}
              >
                Open submitted demo
              </a>
            )}
            <Result s={s} />
            {s.report && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const b = Object.fromEntries(new FormData(e.currentTarget));
                  void act(
                    () =>
                      api("/staff/reviews/" + s.id, {
                        ...b,
                        score: Number(b.score),
                        mandatoryChecked: !!b.mandatoryChecked,
                      }),
                    "Decision recorded",
                  );
                }}
              >
                <label>
                  Decision
                  <select name="status">
                    <option value="RESUBMIT">Request resubmission</option>
                    <option value="PASSED">Approve</option>
                  </select>
                </label>
                <label>
                  Score
                  <input
                    type="number"
                    name="score"
                    min="0"
                    max="100"
                    required
                  />
                </label>
                <label>
                  <input name="mandatoryChecked" type="checkbox" /> All
                  mandatory requirements verified
                </label>
                <label>
                  Reason for decision
                  <textarea name="reason" minLength={10} required />
                </label>
                <Button>Record decision</Button>
              </form>
            )}
          </div>
        </details>
      ))}
    </>
  ) : (
    <Empty>No matching submissions.</Empty>
  );
}
const split = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
function ProgramEditor({ p }: { p?: Program }) {
  const fields = [
    "title",
    "slug",
    "description",
    "skills",
    "outcomes",
    "days",
    "pass",
    "price",
    "thumbnail",
  ] as const;
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        const b = Object.fromEntries(new FormData(e.currentTarget)) as Record<
          string,
          string
        >;
        void act(() =>
          api("/admin/programs", {
            ...b,
            id: p?.id,
            skills: split(b.skills),
            outcomes: split(b.outcomes),
            days: +b.days,
            pass: +b.pass,
            price: +b.price,
            published: !!b.published,
            open: !!b.open,
          }),
        );
      }}
    >
      {fields.map((k) => (
        <label key={k}>
          {human(k)}{" "}
          {["skills", "outcomes"].includes(k)
            ? "(comma separated)"
            : k === "price"
              ? "(paise)"
              : k === "thumbnail"
                ? "(optional HTTPS URL)"
                : ""}
          <input
            readOnly={k === "price" && p?.slug === "python-programming"}
            required={k !== "thumbnail"}
            name={k}
            defaultValue={String(
              p?.[k] ?? ({ days: 30, price: 10000, pass: 60 } as Row)[k] ?? "",
            )}
          />
        </label>
      ))}
      {Object.entries({
        code: Array.from(
          new Set(["WD", "PY", "DS", "AI", "CC", "CS", ...(p ? [p.code] : [])]),
        ),
        difficulty: ["Beginner", "Intermediate", "Advanced"],
        type: ["Virtual job simulation", "Practical training"],
      }).map(([k, opts]) => (
        <label key={k}>
          {human(k)}
          <select name={k} defaultValue={(p as Row)?.[k]}>
            {opts.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      ))}
      <label>
        <input name="open" type="checkbox" defaultChecked={p?.open ?? true} />{" "}
        Open for enrollment
      </label>
      <label>
        <input
          name="published"
          type="checkbox"
          disabled={!p?.tasks.length}
          defaultChecked={p?.published}
        />{" "}
        Published · clear to archive
      </label>
      <Button>{p ? "Save program" : "Create draft"}</Button>
    </form>
  );
}
function TaskEditor({ t, p }: { t?: Task; p: Program }) {
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        const b = Object.fromEntries(new FormData(e.currentTarget)) as Record<
          string,
          string
        >;
        void act(() =>
          api("/admin/tasks/" + p.id, {
            ...b,
            id: t?.id,
            position: +b.position,
            repo: !!b.repo,
            requirements: b.requirements
              .split("\n")
              .filter(Boolean)
              .map((s) => ({
                label: s.replace(/^!/, ""),
                mandatory: s.startsWith("!"),
              })),
            rubric: JSON.parse(b.rubric),
          }),
        );
      }}
    >
      <label>
        Title
        <input name="title" required defaultValue={t?.title} />
      </label>
      <label>
        Position
        <input
          name="position"
          type="number"
          min="1"
          required
          defaultValue={t?.position ?? p.tasks.length + 1}
        />
      </label>
      <label>
        Description
        <textarea required name="description" defaultValue={t?.description} />
      </label>
      <label>
        Evaluation strategy
        <select name="strategy" defaultValue={t?.strategy}>
          {(p.code === "WD"
            ? ["landing", "tasks", "shop"]
            : p.code === "DS"
              ? ["data"]
              : p.code === "PY"
                ? ["python"]
                : ["static"]
          ).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Requirements · one per line, prefix mandatory items with !
        <textarea
          required
          name="requirements"
          defaultValue={t?.requirements
            .map((r) => (r.mandatory ? "!" : "") + r.label)
            .join("\n")}
        />
      </label>
      <label>
        Rubric weights · JSON totaling 100
        <textarea
          name="rubric"
          required
          defaultValue={JSON.stringify(
            t?.rubric ?? { requirements: 50, quality: 50 },
            null,
            2,
          )}
        />
      </label>
      <label>
        <input type="checkbox" name="repo" defaultChecked={t?.repo} /> Require
        repository
      </label>
      <Button>Save task</Button>
    </form>
  );
}
function Catalog({ page }: { page: string }) {
  const { data, error } = useQuery({
    queryKey: ["manage"],
    queryFn: () => api<Program[]>("/admin/programs"),
  });
  if (error) return <Empty>{error.message}</Empty>;
  if (!data) return <Loading />;
  return (
    <>
      {page === "programs" && (
        <details className="card">
          <summary>New program</summary>
          <ProgramEditor />
        </details>
      )}
      {data.map((p) => (
        <details className="card" key={p.id}>
          <summary>
            {p.title} · {p.published ? "Published" : "Archived or draft"}
          </summary>
          {page === "programs" ? (
            <ProgramEditor p={p} />
          ) : (
            <>
              {p.tasks.map((t) => (
                <details key={t.id}>
                  <summary>{t.title}</summary>
                  <TaskEditor p={p} t={t} />
                </details>
              ))}
              <details>
                <summary>New task</summary>
                <TaskEditor p={p} />
              </details>
            </>
          )}
        </details>
      ))}
    </>
  );
}
export default function Admin() {
  const me = useMe(),
    { page = "" } = useParams();
  if (me.isPending) return <Loading />;
  if (!me.data || !["ADMIN", "REVIEWER"].includes(me.data.role))
    return <Navigate to="/dashboard" />;
  const review = ["reviews", "evaluations", "submissions"].includes(page),
    restricted = me.data.role === "REVIEWER";
  if (restricted && !review) return <Navigate to="/admin/reviews" />;
  return (
    <Shell
      prefix="/admin"
      links={
        restricted
          ? links.filter((l) =>
              ["reviews", "evaluations", "submissions"].includes(l[1]),
            )
          : links
      }
      user={me.data}
    >
      <h1>{links.find((l) => l[1] === page)?.[0]}</h1>
      {review ? (
        <Reviews page={page} />
      ) : ["programs", "tasks"].includes(page) ? (
        <Catalog page={page} />
      ) : !page ? (
        <Overview />
      ) : (
        <>
          {page === "analytics" && <Overview />}
          <Reports key={page} page={page} />
        </>
      )}
    </Shell>
  );
}
