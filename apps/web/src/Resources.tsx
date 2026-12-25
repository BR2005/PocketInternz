import { useState } from "react";
import { Link } from "react-router-dom";
import { usePrograms, act } from "./api";
import { Brief } from "./Learning";
import { Go, Button, Loading, Empty } from "./ui";

const puzzles = [
  [
    "SQL",
    "Which expression counts distinct non-null customer IDs?",
    "COUNT(DISTINCT customer_id)",
    "COUNT(*)",
    "SUM(customer_id)",
    "COUNT(customer_id)",
    "DISTINCT removes repeats and COUNT(expression) ignores nulls.",
  ],
  [
    "JavaScript",
    "Which expression creates a new array without negative numbers?",
    "a.filter(n => n >= 0)",
    "a.map(Math.abs)",
    "a.every(n => n >= 0)",
    "a.pop()",
    "Filter preserves just the elements that pass the test.",
  ],
  [
    "Accessibility",
    "Which element provides keyboard activation out of the box?",
    "button",
    "div",
    "span",
    "strong",
    "A native button supports keyboard focus and activation.",
  ],
  [
    "Privacy",
    "What belongs in a public demo configuration example?",
    "Empty placeholders",
    "A database password",
    "A payment secret",
    "A session cookie",
    "Keep secrets out of examples, screenshots and repositories.",
  ],
  [
    "Python",
    "What is the result of len(set([2, 2, 5]))?",
    "2",
    "3",
    "5",
    "1",
    "A set stores unique values.",
  ],
  [
    "Data",
    "Which statistic resists a single extreme outlier best?",
    "Median",
    "Mean",
    "Range",
    "Maximum",
    "The middle value depends on order rather than the largest magnitude.",
  ],
  [
    "UX",
    "How should an invalid form field be identified?",
    "Specific inline text",
    "Color alone",
    "A disabled page",
    "A hidden tooltip",
    "Useful error text identifies the issue and how to fix it.",
  ],
  [
    "Git",
    "What shows unstaged changes to tracked files?",
    "git diff",
    "git init",
    "git branch",
    "git add",
    "The default diff compares the working tree with the index.",
  ],
  [
    "SQL",
    "Which clause filters grouped totals?",
    "HAVING",
    "WHERE",
    "FROM",
    "ORDER BY",
    "HAVING evaluates a condition on groups.",
  ],
  [
    "Python",
    "What does [1,2,3][1:] return?",
    "[2,3]",
    "[1]",
    "[1,2]",
    "3",
    "A slice starts at the given index, counting from zero.",
  ],
  [
    "JavaScript",
    "Which keyword declares a block-scoped reassignable variable?",
    "let",
    "const",
    "var",
    "return",
    "let is block scoped and permits reassignment.",
  ],
  [
    "Layout",
    "What keeps an image inside a narrower container?",
    "max-width: 100%",
    "width: 100vw",
    "min-width: 100%",
    "position: fixed",
    "A percentage maximum tracks the containing block.",
  ],
];
function Puzzle() {
  const day = Math.floor(Date.now() / 86400000);
  const [topic, question, ...options] = puzzles[day % puzzles.length];
  const reason = options.pop();
  const answer = day % options.length;
  options.splice(answer, 0, options.shift()!);
  const key = "pocket.puzzle." + day;
  const [tries, choose] = useState<number[]>(() =>
    JSON.parse(localStorage.getItem(key) || "[]"),
  );
  const won = tries.includes(answer),
    done = won || tries.length >= 3;
  let streak = 0;
  for (
    let n = day - (won ? 0 : 1);
    n >= 0 && localStorage.getItem("pocket.win." + n);
    n--
  )
    streak++;
  const result =
    "PocketInternz • " +
    topic +
    " • " +
    new Date().toISOString().slice(0, 10) +
    "\n" +
    tries.map((i) => (i === answer ? "🟩" : "🟪")).join("") +
    " • " +
    streak +
    " day streak\n" +
    location.origin +
    "/puzzle";
  return (
    <div className="card stack">
      <div className="row">
        <b className="tag">{topic}</b>
        <span>{streak} day streak</span>
      </div>
      <h2>{question}</h2>
      {options.map((v, i) => (
        <Button
          variant="outline"
          key={v}
          disabled={done || tries.includes(i)}
          onClick={() => {
            const next = [...tries, i];
            localStorage.setItem(key, JSON.stringify(next));
            if (i === answer) localStorage.setItem("pocket.win." + day, "1");
            choose(next);
          }}
        >
          {v} {tries.includes(i) ? (i === answer ? "✓" : "×") : ""}
        </Button>
      ))}
      <p role="status">
        {done
          ? (won ? "Correct! " : "Answer — " + options[answer] + ". ") + reason
          : 3 - tries.length + " tries left"}
      </p>
      {done && (
        <>
          <pre className="share-result">{result}</pre>
          <Button
            onClick={() =>
              act(() => navigator.clipboard.writeText(result), "Result copied")
            }
          >
            Copy result to share
          </Button>
        </>
      )}
      <small>
        New question at midnight UTC. Progress is saved in this browser.
      </small>
    </div>
  );
}
const guides = [
  [
    "Choose your field",
    "List two things you like doing and one skill you want to prove. Compare the first task and required tools in two tracks. Pick the one you can start with the device and time you have.",
  ],
  [
    "From offer to completion",
    "Review the deadline and requirements before joining. Download your free offer under My Internships, work through My Tasks, and respond to reviewer comments before the deadline.",
  ],
  [
    "Write a useful report",
    "Describe the problem in one sentence. Record your inputs, explain one decision, and compare the expected result with the actual output. End with a limitation and a next step.",
  ],
  [
    "Build your portfolio",
    "Show a before-and-after example and explain what you personally built. Include an accessible project link, one measurable result and credits for external materials.",
  ],
  [
    "Certificates and verification",
    "Pass every required task. Claim Python Programming for free or pay the displayed fee for another certificate. Scan the QR code and match the credential ID and status. Recognition is up to the recipient.",
  ],
  [
    "Compare an external offer",
    "Check the issuer, scope of supervision, workload, fees and evidence requirements. Verify stipend and college credit directly. PocketInternz offers private practical training and simulations.",
  ],
  [
    "Honor code",
    "Submit original work. Credit sources, disclose reused components and keep drafts. Obtain permission before sharing links. Use demonstration data only. Report errors or disputed decisions through Contact us.",
  ],
];
export default function Resources({ page }: { page: string }) {
  const { data, error } = usePrograms();
  const [field, select] = useState(""),
    [year, setYear] = useState("1"),
    [degree, setDegree] = useState("B.Tech");
  const program = data?.find((p) => p.slug === field) ?? data?.[0];
  if (page === "puzzle")
    return (
      <section className="wrap narrow stack">
        <h1>Daily tech puzzle</h1>
        <Puzzle />
        <Go outline to="/guides">
          Student guides
        </Go>
      </section>
    );
  if (!data) return error ? <Empty>Programs unavailable</Empty> : <Loading />;
  if (!program) return <Empty>No programs available</Empty>;
  const match =
    degree === "Other"
      ? data
      : data.filter((p) =>
          (+year < 2
            ? ["WD", "PY", "UX"]
            : degree === "MCA"
              ? ["FS", "JV", "DO"]
              : degree === "B.Sc"
                ? ["DS", "DA", "AI"]
                : degree === "BCA"
                  ? ["AP", "PY", "QA"]
                  : ["FS", "CC", "AI"]
          ).includes(p.code),
        );
  return (
    <section className="wrap stack narrow">
      <h1>{page === "packs" ? "Project packs" : "Student guides"}</h1>
      <div className="actions">
        <Link className="inline" to="/guides">
          Guides
        </Link>
        <Link className="inline" to="/packs">
          Project packs
        </Link>
        <Link className="inline" to="/puzzle">
          Daily puzzle
        </Link>
        <Link className="inline" to="/career-tools">
          Career tools
        </Link>
      </div>
      {page === "packs" ? (
        <>
          <label>
            Preview a program
            <select
              value={program.slug}
              onChange={(e) => select(e.target.value)}
            >
              {data.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <p>
            Download the brief, assessment checklist and report template for
            each project. Shorter tracks may include fewer tasks.
          </p>
          {program.tasks.map((t) => (
            <div key={t.id} className="card">
              <Brief task={t} />
            </div>
          ))}
          <Go to={"/programs/" + program.slug}>Choose duration</Go>
        </>
      ) : (
        <>
          <div className="card stack">
            <h2>Find a starting point</h2>
            <label>
              Degree
              <select
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
              >
                {["B.Tech", "BCA", "MCA", "B.Sc", "Other"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Year
              <select value={year} onChange={(e) => setYear(e.target.value)}>
                {[1, 2, 3, 4].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <p>Suggestions only. All programs are open to every degree.</p>
            {match.slice(0, 3).map((p) => (
              <Link key={p.id} to={"/programs/" + p.slug} className="accent">
                {p.title} · {p.tasks[0]?.title}
              </Link>
            ))}
          </div>
          {guides.map(([title, text], i) => (
            <article
              key={title}
              id={i === guides.length - 1 ? "honor" : undefined}
              className="card stack"
            >
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
          <Go to="/programs">Compare all programs</Go>
        </>
      )}
    </section>
  );
}
