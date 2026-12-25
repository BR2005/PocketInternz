import StudentOverview, { nextStep, openEnrollment } from "./StudentOverview";
import { useState, useEffect, type ReactNode } from "react";
import {
  Link,
  NavLink,
  Navigate,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Download,
  LayoutDashboard,
  Menu,
  X,
  Compass,
  BookOpen,
  ListChecks,
  Files,
  Sparkles,
  Award,
  Wallet,
  Bell,
  UserRound,
  Settings,
  LogOut,
  Shield,
  Check,
  CalendarClock,
} from "lucide-react";
import {
  Dashboard as Data,
  Submission,
  stages,
  Enrollment,
  User,
} from "@pocket/shared";
import { api, base, token, renew, act, session, useMe, useConfig } from "./api";
import {
  Button,
  Go,
  Brand,
  Empty,
  Loading,
  Theme,
  human,
  date,
  Ring,
} from "./ui";
import { Programs } from "./Home";
import { Billing } from "./Billing";
import { Profile } from "./Account";
import { Submit } from "./Learning";
import "./dashboard.css";
export const studentLinks = [
  ["Dashboard", "", LayoutDashboard],
  ["Explore Internships", "explore", Compass],
  ["My Internships", "internships", BookOpen],
  ["My Tasks", "tasks", ListChecks],
  ["Submissions", "submissions", Files],
  ["Evaluation", "evaluations", Sparkles],
  ["Certificates", "certificates", Award],
  ["Payments", "payments", Wallet],
  ["Notifications", "notifications", Bell],
  ["Profile", "profile", UserRound],
  ["Settings", "settings", Settings],
] as const;
export function Shell({
  links,
  unread = 0,
  prefix,
  children,
  user,
}: {
  links: readonly (readonly [string, string, typeof Bell])[];
  unread?: number;
  prefix: string;
  children: ReactNode;
  user: User;
}) {
  const config = useConfig().data;
  const [menuOpen, setMenuOpen] = useState(false);
  const student = prefix === "/dashboard";
  return (
    <div className={prefix === "/dashboard" ? "shell studentShell" : "shell"}>
      <aside className="sidebar">
        <Brand />
        {student && (
          <button
            type="button"
            className="studentMenu"
            aria-expanded={menuOpen}
            aria-controls="workspace-links"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />} Menu
          </button>
        )}
        <div
          id="workspace-links"
          role="navigation"
          aria-label="Workspace"
          className={menuOpen ? "expanded" : ""}
          onKeyDown={(event) => {
            if (event.key === "Escape" && menuOpen) {
              setMenuOpen(false);
              document
                .querySelector<HTMLButtonElement>(".studentMenu")
                ?.focus();
            }
          }}
        >
          {links.map(([name, url, Icon]) => (
            <NavLink
              onClick={() => setMenuOpen(false)}
              end={!url}
              key={name}
              to={prefix + (url ? "/" + url : "")}
            >
              <Icon />
              {name}
            </NavLink>
          ))}
          {student && (
            <Link to="/career-tools">
              <Sparkles />
              Career tools
            </Link>
          )}
          {["ADMIN", "REVIEWER"].includes(user.role) && (
            <Link to={prefix === "/admin" ? "/dashboard" : "/admin"}>
              <Shield />
              {prefix === "/admin" ? "Student view" : "Admin dashboard"}
            </Link>
          )}
        </div>
      </aside>
      <div className="work">
        <div className="workTop">
          <span>{config?.local ? "Local development" : "PocketInternz"}</span>
          <div className="flex gap-3 items-center">
            <Theme />
            {prefix === "/dashboard" ? (
              <>
                <Link
                  className="studentBell"
                  aria-label={"Notifications, " + unread + " unread"}
                  to="/dashboard/notifications"
                >
                  <Bell size={19} />
                  {unread > 0 && <i />}
                </Link>
                <Link
                  className="studentAccount"
                  aria-label="My profile"
                  to="/dashboard/profile"
                >
                  {user.avatar ? (
                    <img
                      referrerPolicy="no-referrer"
                      alt=""
                      src={user.avatar}
                    />
                  ) : (
                    <span>
                      {user.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((n) => n[0])
                        .join("")
                        .toUpperCase()}
                    </span>
                  )}
                  <b>{user.name}</b>
                </Link>
              </>
            ) : (
              <b>{user.name}</b>
            )}
            <button
              className="square"
              aria-label="Logout"
              onClick={() =>
                act(async () => {
                  await api("/auth/logout", {});
                  session("");
                  window.location.assign("/");
                }, "")
              }
            >
              <LogOut />
            </button>
          </div>
        </div>
        <main className="stack">{children}</main>
      </div>
    </div>
  );
}
export async function blob(path: string, retry = true): Promise<Blob> {
  const res = await fetch(base + path, {
    headers: { Authorization: "Bearer " + token() },
  });
  if (res.status === 401 && retry && (await renew())) return blob(path, false);
  if (!res.ok) throw Error("File unavailable");
  return res.blob();
}
export async function download(path: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await blob(path));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function FileLink({ file }: { file: Submission["files"][number] }) {
  const [src, set] = useState("");
  const [preview, show] = useState(file.kind.startsWith("capture"));
  useEffect(() => {
    let active = true,
      url = "";
    if (preview)
      blob("/files/" + file.id)
        .then((b) => {
          if (active) {
            url = URL.createObjectURL(b);
            set(url);
          }
        })
        .catch(() => {});
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file.id, preview]);
  return (
    <div className="stack">
      {["output", "terminal", "visualization"].includes(file.kind) && (
        <button
          className="accent"
          onClick={() => {
            set("");
            show(!preview);
          }}
        >
          {preview ? "Hide" : "Preview"} {file.kind}
        </button>
      )}
      <button
        className="accent text-left"
        onClick={() => act(() => download("/files/" + file.id, file.name), "")}
      >
        {src && (
          <img className="rounded-xl max-w-60" src={src} alt={file.kind} />
        )}
        {human(file.kind)} · {file.name}
      </button>
    </div>
  );
}
export function Result({ s }: { s: Submission }) {
  const r = s.report,
    active = ["QUEUED", "RUNNING"].includes(s.status);
  return (
    <div className="card stack">
      <div className="row">
        <h3>{s.title}</h3>
        <small className="tag">{human(s.status)}</small>
      </div>
      <small>
        Attempt {s.attempt} · {new Date(s.created_at).toLocaleString()}
      </small>
      {active && (
        <div className="stack" aria-live="polite">
          <strong>{s.stage}</strong>
          {stages
            .filter(
              (x, i) => !!s.url || i === 0 || i >= 5 || (i === 4 && !s.dataset),
            )
            .map((x) => (
              <span
                key={x}
                className={
                  "flex gap-2 items-center " +
                  (x === s.stage ? "accent font-bold" : "muted")
                }
              >
                {stages.indexOf(s.stage) > stages.indexOf(x) ? (
                  <Check size={15} />
                ) : x === s.stage ? (
                  "◉"
                ) : (
                  "○"
                )}{" "}
                {x}
              </span>
            ))}
        </div>
      )}
      {s.reason && (
        <div className="card">
          <h3>Staff decision · {s.review_score}/100</h3>
          <p>{s.reason}</p>
        </div>
      )}
      {r && (!s.reason || r.score !== null) && (
        <>
          <div className="flex gap-5 items-center">
            {r.score !== null && <Ring value={r.score} />}
            <div>
              <b>
                {r.source} · {r.grade}
              </b>
              <p>
                {s.reason
                  ? "Original assessment"
                  : r.manualReviewRequired
                    ? "Waiting for a reviewer"
                    : "Confidence " + Math.round(r.confidence * 100) + "%"}
              </p>
            </div>
          </div>
          <div className="metrics">
            {Object.entries(r.breakdown).map(([k, v]) => (
              <div key={k}>
                {human(k)}{" "}
                <b>
                  {v} / {s.policy?.rubric[k] ?? "—"}
                </b>
              </div>
            ))}
          </div>
          {Object.entries(r.checks).map(([k, v]) => (
            <small key={k}>
              {v ? "✓" : "×"} {k}
            </small>
          ))}
          {r.diagnostics?.http && (
            <p>
              HTTP {r.diagnostics.http} ·{" "}
              {r.diagnostics.errors.join(" ") || "No page errors recorded"}
            </p>
          )}
          {Object.entries({
            "Completed requirements": r.completedRequirements,
            "Missing requirements": r.missingRequirements,
            Strengths: r.strengths,
            "Suggested improvements": r.improvements,
          }).map(([title, list]) =>
            list.length ? (
              <div key={title}>
                <b>{title}</b>
                {list.map((x, i) => (
                  <p key={i}>• {x}</p>
                ))}
              </div>
            ) : null,
          )}
          <h3>Execution evidence</h3>
          <p>{r.terminal}</p>
        </>
      )}
      <div className="flex flex-wrap gap-4">
        {s.files.map((f) => (
          <FileLink file={f} key={f.id} />
        ))}
      </div>
    </div>
  );
}
function Courses({ data, tasks = false }: { data: Data; tasks?: boolean }) {
  return data.enrollments.length ? (
    <>
      {data.enrollments.map((e) => {
        const p = e.program,
          n = p.tasks.filter((t) => t.passed).length;
        return (
          <div key={e.id} className="card stack">
            <div className="row">
              <h3>{p.title}</h3>
              <small className="tag">
                {n}/{p.tasks.length} tasks · {e.status}
              </small>
            </div>
            <progress max={p.tasks.length} value={n} />
            <p className="flex gap-2 items-center">
              <CalendarClock size={16} />
              Deadline · {date(e.deadline)}
            </p>
            {!tasks && (
              <div
                className="row rounded-xl p-4"
                style={{ background: "var(--tint)" }}
              >
                <div>
                  <strong>Program offer letter</strong>
                  <p className="text-sm">
                    Your personalized enrollment PDF is ready.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    act(
                      () =>
                        download(
                          "/letters/offer/" + e.id,
                          p.slug + "-offer.pdf",
                        ),
                      "",
                    )
                  }
                >
                  <Download size={17} />
                  Download offer letter
                </Button>
              </div>
            )}
            {tasks ? (
              p.tasks.map((t) => {
                const prev = data.submissions.find((s) => s.task_id === t.id);
                return (
                  <div key={t.id} className="row">
                    <b>
                      {t.position}. {t.title}
                    </b>
                    {prev && prev.status !== "RESUBMIT" ? (
                      <Link
                        className="inline"
                        to={"/dashboard/evaluations/" + prev.id}
                      >
                        {human(prev.status)}
                      </Link>
                    ) : openEnrollment(e) ? (
                      <Go outline to={"/dashboard/tasks/" + t.id}>
                        {prev ? "Resubmit" : "Open task"}
                      </Go>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <Go
                to={
                  e.status === "COMPLETED"
                    ? "/dashboard/certificates"
                    : (nextStep(e, data.submissions)?.to ?? "/dashboard/tasks")
                }
              >
                {e.status === "COMPLETED"
                  ? "View certificates"
                  : "Continue learning"}
              </Go>
            )}
          </div>
        );
      })}
    </>
  ) : (
    <Empty>
      Start your first practical project.{" "}
      <Link className="accent" to="/programs">
        Explore programs
      </Link>
    </Empty>
  );
}
export function Chart({ rows }: { rows: { label: string; value: number }[] }) {
  return (
    <div className="card">
      <ResponsiveContainer width="100%" height={210}>
        <BarChart data={rows}>
          <XAxis dataKey="label" fontSize={11} />
          <YAxis width={45} />
          <Tooltip />
          <Bar dataKey="value" fill="#4f46e5" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Metrics({
  values,
}: {
  values: Record<string, string | number>;
}) {
  return (
    <div className="metrics">
      {Object.entries(values).map(([name, v]) => (
        <div className="card" key={name}>
          <p>{human(name)}</p>
          <h2>{v}</h2>
        </div>
      ))}
    </div>
  );
}
function Panel({ d, page, id }: { d: Data; page: string; id?: string }) {
  const [search, set] = useState("");
  const history = d.submissions;
  const enrollment = d.enrollments.find((e) =>
    e.program.tasks.some((t) => t.id === id),
  );
  switch (page) {
    case "explore":
      return (
        <>
          <input
            aria-label="Search programs"
            placeholder="Search by skill or domain"
            value={search}
            onChange={(e) => set(e.target.value)}
          />
          <Programs filter={search} />
        </>
      );
    case "internships":
      return <Courses data={d} />;
    case "tasks":
      return enrollment ? (
        <Submit
          e={enrollment}
          t={enrollment.program.tasks.find((t) => t.id === id)!}
        />
      ) : (
        <Courses data={d} tasks />
      );
    case "evaluations":
    case "submissions": {
      const s = history.find((s) => s.id === id);
      return s ? (
        <>
          <Result s={s} />
          <Go
            to={
              s.status === "RESUBMIT"
                ? "/dashboard/tasks/" + s.task_id
                : "/dashboard/tasks"
            }
          >
            {s.status === "RESUBMIT" ? "Resubmit" : "Continue to next task"}
          </Go>
        </>
      ) : history.length ? (
        history.map((s) => (
          <Link
            key={s.id}
            className="row card"
            to={"/dashboard/evaluations/" + s.id}
          >
            <b>{s.title}</b>
            <small>
              Attempt {s.attempt} · {date(s.created_at)}
            </small>
            <span className="tag">{s.status}</span>
          </Link>
        ))
      ) : (
        <Empty>Your first submission will appear here.</Empty>
      );
    }
    case "payments":
    case "certificates":
      return <Billing d={d} page={page} />;
    case "profile":
      return <Profile u={d.user} />;
    case "settings":
      return (
        <div className="card stack">
          <h3>Appearance</h3>
          <Theme />
          <Link to="/forgot" className="accent">
            Reset password
          </Link>
          <Link to="/dashboard/profile" className="accent">
            Change public name visibility
          </Link>
          <button
            className="accent text-left"
            onClick={() => {
              if (
                confirm("Send an account deletion request to staff for review?")
              )
                void act(
                  () => api("/privacy/request", {}),
                  "Request sent to staff",
                );
            }}
          >
            Request account deletion
          </button>
        </div>
      );
    case "notifications":
      return (
        <>
          <Button onClick={() => act(() => api("/notifications/read", {}))}>
            Mark all as read
          </Button>
          {d.notifications.map((n) => (
            <div key={n.id} className="card">
              <b>
                {!n.seen ? "● " : ""}
                {n.subject}
              </b>
              <p>{n.body}</p>
              <small>{date(n.created_at)}</small>
            </div>
          ))}
        </>
      );
    default:
      return <StudentOverview d={d} />;
  }
}
export default function Dashboard() {
  const { page = "", id } = useParams(),
    me = useMe(),
    { data, error } = useQuery({
      queryKey: ["dashboard", me.data?.id],
      enabled: !!me.data,
      queryFn: () => api<Data>("/dashboard"),
      refetchInterval: (q) =>
        q.state.data?.submissions.some((s) =>
          ["RUNNING", "QUEUED"].includes(s.status),
        )
          ? 1800
          : 15000,
    });
  if (me.isPending) return <Loading />;
  if (!me.data) return <Navigate to="/login" />;
  if (error) return <Empty>{error.message}</Empty>;
  if (!data) return <Loading />;
  return (
    <Shell
      user={data.user}
      links={studentLinks}
      prefix="/dashboard"
      unread={data.notifications.filter((n) => !n.seen).length}
    >
      {page && <h1>{studentLinks.find((l) => l[1] === page)?.[0]}</h1>}
      <Panel d={data} page={page} id={id} />
    </Shell>
  );
}
