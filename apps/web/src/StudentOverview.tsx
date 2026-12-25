import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  BadgeCheck,
  ClipboardList,
  ChartNoAxesColumn,
  Award,
  Sparkles,
  CalendarDays,
  ChevronRight,
  Clock3,
  CheckCircle2,
  Circle,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type { Dashboard, Enrollment, Submission } from "@pocket/shared";
import { usePrograms } from "./api";
import { Go, date, Loading, Empty } from "./ui";
import { Art } from "./Home";
import "./overview.css";

export const openEnrollment = (e: Enrollment) =>
  e.status === "ACTIVE" && Date.parse(e.deadline) > Date.now();
export function taskLinks(e: Enrollment, history: Submission[]) {
  return e.program.tasks.map((task) => {
    const attempt = history.find(
      (s) => s.enrollment_id === e.id && s.task_id === task.id,
    );
    const retry = attempt?.status === "RESUBMIT";
    const ready = openEnrollment(e) && !task.passed && (!attempt || retry);
    const report = attempt ? "/dashboard/evaluations/" + attempt.id : "";
    const to = ready ? "/dashboard/tasks/" + task.id : report;
    const label = task.passed
      ? "Passed"
      : ready
        ? retry
          ? "Resubmit"
          : "Open task"
        : attempt && !retry
          ? attempt.status === "MANUAL_REVIEW"
            ? "In review"
            : "Evaluating"
          : "Closed";
    return { task, ready, retry, to, label, report };
  });
}
export function nextStep(e: Enrollment, history: Submission[]) {
  const rows = taskLinks(e, history);
  return rows.find((r) => r.ready && r.retry) ?? rows.find((r) => r.ready);
}
function Stat({
  label,
  value,
  icon: Icon,
  to,
  tone,
}: {
  label: string;
  value: number | string;
  icon: LucideIcon;
  to: string;
  tone: string;
}) {
  return (
    <Link className="stat" to={"/dashboard/" + to}>
      <span className={"tile " + tone}>
        <Icon size={20} />
      </span>
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </Link>
  );
}
function Discover() {
  const catalog = usePrograms();
  if (catalog.isLoading) return <Loading />;
  if (catalog.error)
    return (
      <Empty>
        Programs couldn’t load.{" "}
        <button className="accent" onClick={() => catalog.refetch()}>
          Try again
        </button>
      </Empty>
    );
  const options = catalog.data
    ?.filter((p) => p.open && p.tasks.length)
    .slice(0, 3);
  if (!options?.length)
    return (
      <Empty>
        Enrollment is closed right now. Check back for new programs.
      </Empty>
    );
  return (
    <section className="stack">
      <div className="row">
        <h2>Choose your first internship</h2>
        <Link className="inline" to="/dashboard/explore">
          Explore all <ArrowRight size={16} />
        </Link>
      </div>
      <div className="discoverGrid">
        {options.map((p) => (
          <Link className="card stack" to={"/programs/" + p.slug} key={p.id}>
            <div className={"thumb " + p.code}>
              <Art code={p.code} />
            </div>
            <div>
              <h3>{p.title}</h3>
              <p>
                {p.days} days · {p.tasks.length} tasks · {p.difficulty}
              </p>
            </div>
            <b className="accent flex items-center gap-2">
              View program <ArrowRight size={16} />
            </b>
          </Link>
        ))}
      </div>
    </section>
  );
}
function CourseFocus({ e, d }: { e: Enrollment; d: Dashboard }) {
  const rows = taskLinks(e, d.submissions),
    next = nextStep(e, d.submissions);
  const count = rows.filter((r) => r.task.passed).length;
  const waiting = rows.find((r) => !r.task.passed && r.report);
  return (
    <section className="focusCard">
      <div className="courseHead">
        <div className="courseText">
          <small>
            {next?.retry
              ? "Revision requested"
              : next
                ? "Continue learning"
                : "Awaiting evaluation"}
          </small>
          <h2>{e.program.title}</h2>
          <p>
            {count} of {rows.length} tasks passed
          </p>
          <progress
            aria-label={e.program.title + " progress"}
            value={count}
            max={rows.length}
          />
          <Go to={next?.to || waiting?.report || "/dashboard/tasks"}>
            {next?.retry
              ? "Resubmit project"
              : next
                ? "Continue task"
                : "Check status"}
          </Go>
        </div>
        <Art code={e.program.code} />
      </div>
      <div className="assignmentList">
        {rows.map(({ task, label, to, retry, ready }) => {
          const Icon = task.passed
            ? CheckCircle2
            : retry
              ? RotateCcw
              : ready
                ? Circle
                : Clock3;
          return (
            <Link
              className={
                "assignment " + (task.passed ? "passed" : retry ? "revise" : "")
              }
              to={to || "/dashboard/tasks"}
              key={task.id}
            >
              <Icon size={19} />
              <div>
                <small>Task {task.position}</small>
                <strong>{task.title}</strong>
              </div>
              <span>{label}</span>
              <ChevronRight size={17} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
function Feedback({ d }: { d: Dashboard }) {
  const recent = d.submissions
    .filter((s) => s.status === "PASSED" || s.status === "RESUBMIT")
    .slice(0, 3);
  return (
    <section className="card stack feedbackList">
      <div className="row">
        <h2>Recent feedback</h2>
        <Link className="accent" to="/dashboard/evaluations">
          View all
        </Link>
      </div>
      {recent.length ? (
        recent.map((s) => (
          <Link key={s.id} to={"/dashboard/evaluations/" + s.id}>
            <b>{s.title}</b>
            <p>
              {s.reason ||
                s.report?.improvements[0] ||
                s.report?.strengths[0] ||
                "Open evaluation"}
            </p>
            <small>
              {s.reason ? "Staff review" : "AI evaluation"} ·{" "}
              {date(s.created_at)}
            </small>
          </Link>
        ))
      ) : (
        <div className="quiet">
          <Sparkles size={22} />
          <p>
            {d.submissions.length
              ? "Feedback will appear when your evaluation is ready."
              : "Submit a project to get feedback on your work."}
          </p>
        </div>
      )}
    </section>
  );
}
export default function StudentOverview({ d }: { d: Dashboard }) {
  const active = d.enrollments
    .filter(openEnrollment)
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  const complete = d.enrollments.filter((e) => e.status === "COMPLETED");
  const focus =
    active.find((e) => nextStep(e, d.submissions)?.retry) ??
    active.find((e) => nextStep(e, d.submissions)) ??
    active[0];
  const scores = d.submissions
    .filter((s) => s.status === "PASSED" || s.status === "RESUBMIT")
    .flatMap((s) => {
      const score = s.review_score ?? s.report?.score;
      return typeof score === "number"
        ? [{ score, title: s.title + " · Attempt " + s.attempt }]
        : [];
    });
  const average = scores.length
    ? Math.round(scores.reduce((n, r) => n + r.score, 0) / scores.length)
    : null;
  const chart = scores
    .slice(0, 10)
    .reverse()
    .map((s, i) => ({ ...s, index: i + 1 }));
  return (
    <div className="overview stack">
      <div className="row intro">
        <div>
          <h1>Welcome, {d.user.name.split(" ")[0]}!</h1>
          <p>
            {focus
              ? "Here’s where you left off."
              : complete.length
                ? "Your completed work and results are ready to view."
                : "Pick a program and build your first project."}
          </p>
        </div>
        <span className="today">
          <CalendarDays size={17} />
          {date(new Date().toISOString())}
        </span>
      </div>
      <div className="studentStats">
        <Stat
          label="Enrolled"
          value={d.enrollments.length}
          icon={BookOpen}
          to="internships"
          tone="indigo"
        />
        <Stat
          label="Completed"
          value={complete.length}
          icon={BadgeCheck}
          to="internships"
          tone="green"
        />
        <Stat
          label="Pending tasks"
          value={
            active.flatMap((e) => e.program.tasks).filter((t) => !t.passed)
              .length
          }
          icon={ClipboardList}
          to="tasks"
          tone="orange"
        />
        <Stat
          label="Avg. score"
          value={average === null ? "—" : average + "%"}
          icon={ChartNoAxesColumn}
          to="evaluations"
          tone="blue"
        />
        <Stat
          label="Certificates"
          value={d.certificates.filter((c) => c.status === "VERIFIED").length}
          icon={Award}
          to="certificates"
          tone="purple"
        />
      </div>
      {!d.enrollments.length ? (
        <Discover />
      ) : (
        <div className="studyGrid">
          <div className="stack">
            {focus ? (
              <CourseFocus e={focus} d={d} />
            ) : (
              <section className="card stack">
                <h2>
                  {complete.length ? "Program complete" : "Enrollment ended"}
                </h2>
                <p>
                  {complete.length
                    ? "Your evaluation results stay available for free. Get your certificate and optional letter of recommendation in Certificates."
                    : "You can still view previous submissions and feedback."}
                </p>
                <Go
                  to={
                    complete.length
                      ? "/dashboard/certificates"
                      : "/dashboard/explore"
                  }
                >
                  {complete.length ? "View certificates" : "Explore programs"}
                </Go>
              </section>
            )}
            {chart.length > 0 && (
              <section className="card stack">
                <h2>Evaluation scores</h2>
                <p>Recent graded attempts, oldest to newest · out of 100</p>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={chart}>
                    <CartesianGrid vertical={false} stroke="var(--line)" />
                    <XAxis dataKey="index" tickLine={false} axisLine={false} />
                    <YAxis
                      domain={[0, 100]}
                      width={35}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      labelFormatter={(value) =>
                        chart[Number(value) - 1]?.title
                      }
                      contentStyle={{
                        background: "var(--paper)",
                        borderColor: "var(--line)",
                      }}
                    />
                    <Bar
                      name="Score"
                      dataKey="score"
                      maxBarSize={45}
                      fill="#4f46e5"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </section>
            )}
          </div>
          <div className="stack">
            <section className="card stack">
              <h2>Upcoming deadlines</h2>
              {active.length ? (
                active.map((e) => (
                  <Link
                    key={e.id}
                    className="deadline"
                    to={nextStep(e, d.submissions)?.to || "/dashboard/tasks"}
                  >
                    <span>
                      <b>{new Date(e.deadline).getDate()}</b>
                      {new Date(e.deadline).toLocaleDateString("en-IN", {
                        month: "short",
                      })}
                    </span>
                    <div>
                      <strong>{e.program.title}</strong>
                      <p>
                        {new Date(e.deadline).toLocaleTimeString("en-IN", {
                          hour: "numeric",
                          minute: "2-digit",
                          timeZoneName: "short",
                        })}
                      </p>
                    </div>
                    <ChevronRight size={16} />
                  </Link>
                ))
              ) : (
                <p>You have no upcoming deadlines.</p>
              )}
            </section>
            <Feedback d={d} />
          </div>
        </div>
      )}
    </div>
  );
}
