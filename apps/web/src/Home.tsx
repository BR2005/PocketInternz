import {
  ArrowRight,
  Pause,
  Play,
  Trophy,
  BookOpen,
  Award,
  Check,
  ChevronRight,
  CirclePlay,
  Clock3,
  Menu,
  X,
  CodeXml,
  Sparkles,
  Bell,
  LayoutGrid,
  Layers,
  Settings,
  ListChecks,
  LockKeyhole,
  BadgeCheck,
  ShieldCheck,
  MousePointer2,
  SunMedium,
  UploadCloud,
} from "lucide-react";
import { useState, useRef, type ReactNode } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { motion, useInView, useReducedMotion, useSpring } from "framer-motion";
import { Brand, Theme, Go, Empty, Loading, Ring, money } from "./ui";
import { useConfig, usePrograms, useMe } from "./api";
const links = [
  ["Explore Programs", "/programs"],
  ["How It Works", "/how-it-works"],
  ["Verify Certificate", "/verify"],
  ["Career Tools", "/career-tools"],
  ["Guides", "/guides"],
];
export function Public() {
  const [open, set] = useState(false);
  const { data: u } = useMe();
  return (
    <>
      <header>
        <div className="wrap nav">
          <Brand />
          <nav
            id="public-links"
            className={open ? "show" : ""}
            onClick={() => set(false)}
          >
            {links.map(([name, url]) => (
              <NavLink key={url} to={url}>
                {name}
              </NavLink>
            ))}
            {!u && (
              <Link className="mobile" to="/login">
                Login
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-5">
            <Theme />
            {!u && (
              <Link className="login" to="/login">
                Login
              </Link>
            )}
            <Go to={u ? "/dashboard" : "/register"}>
              {u ? "Dashboard" : "Get Started"}
            </Go>
            <button
              aria-label="Navigation menu"
              aria-expanded={open}
              aria-controls="public-links"
              className="mobile"
              onClick={() => set(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer>
        <div className="wrap flex flex-wrap justify-between gap-8">
          <div>
            <Brand />
            <p>Learn by Doing. Prove with Projects.</p>
            <small>© {new Date().getFullYear()} ISQUARE TECH SOLUTIONS</small>
          </div>
          {[
            links,
            [
              ["For Companies", "/companies"],
              ["Daily puzzle", "/puzzle"],
              ["Project packs", "/packs"],
              ["About us", "/about"],
              ["Contact us", "/contact"],
              ["Login", "/login"],
            ],
            [
              ["Honor code", "/guides#honor"],
              ["Privacy policy", "/privacy"],
              ["Terms and conditions", "/terms"],
              ["Refund policy", "/refund"],
            ],
          ].map((group, i) => (
            <div className="stack" key={i}>
              {group.map(([n, url]) => (
                <Link key={n} to={url}>
                  {n}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </footer>
    </>
  );
}
const demo = [
  [
    "Responsive Landing Page",
    "92",
    "Great visual hierarchy and clean mobile navigation.",
  ],
  [
    "Task Management App",
    "86",
    "Nice work on task filtering and persistent storage.",
  ],
  ["E-Commerce Application", "", "Submit your project to see feedback here."],
];
function Reveal({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const section = useRef<HTMLElement>(null);
  const entered = useInView(section, {
    once: true,
    margin: "0px 0px 24px 0px",
  });
  return (
    <section ref={section} className={className} data-reveal={entered}>
      {children}
    </section>
  );
}

function Burst() {
  return (
    <span className="burst" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} style={{ transform: "rotate(" + (i * 360) / 14 + "deg)" }} />
      ))}
    </span>
  );
}

function Preview({ paused, toggle }: { paused: boolean; toggle: () => void }) {
  const board = useRef<HTMLDivElement>(null);
  const visible = useInView(board);
  const rotateX = useSpring(0, { stiffness: 145, damping: 20 });
  const rotateY = useSpring(0, { stiffness: 145, damping: 20 });
  const reduced = useReducedMotion();

  const [selected, set] = useState(1);
  return (
    <div
      ref={board}
      className="preview"
      data-visible={visible}
      onPointerMove={(event) => {
        if (paused || reduced || event.pointerType !== "mouse") return;
        const rect = event.currentTarget.getBoundingClientRect();
        rotateX.set((0.5 - (event.clientY - rect.top) / rect.height) * 9);
        rotateY.set(((event.clientX - rect.left) / rect.width - 0.5) * 12);
      }}
      onPointerLeave={() => {
        rotateX.set(0);
        rotateY.set(0);
      }}
    >
      <div className="aurora" aria-hidden="true" />
      <div className="dots" />
      <svg
        className="doodle"
        viewBox="0 0 620 490"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M30 316 C14 145 25 45 180 13 S506 -20 578 76 Q604 134 588 225"
          stroke="#9188ff"
          strokeDasharray="5 7"
          strokeWidth="1.7"
        />
        <g className="paper-plane">
          <path
            d="M-18 -15L19 0L-18 15L-11 0Z"
            fill="#5045ec"
            stroke="white"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M-11 0L12 0L-18 15Z" fill="#8775ff" />
        </g>
        <path
          d="M561 12q1 21 20 22-19 3-20 22-4-20-21-22 18-3 21-22"
          fill="#ffad32"
        />
        <path
          d="M20 324q2 13 14 14-13 2-14 15-3-14-15-15 14-3 15-14"
          fill="#8855ff"
        />
      </svg>
      <motion.div
        className="window"
        style={
          reduced || paused
            ? {}
            : { rotateX, rotateY, transformPerspective: 1100 }
        }
      >
        <div className="winTop">
          <img width="24" src="/logo.svg" alt="" />
          Student Dashboard<span className="sample">Preview</span>
          <button
            className="motion-control ml-auto"
            aria-label={paused ? "Play animations" : "Pause animations"}
            onClick={toggle}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
          <Bell size={17} />
          <b>JD</b>
        </div>
        <div className="flex">
          <aside aria-hidden="true">
            {[LayoutGrid, Layers, ListChecks, Award, Settings].map(
              (Icon, i) => (
                <Icon key={i} />
              ),
            )}
          </aside>
          <div className="windowBody">
            <div className="flex gap-3 items-center">
              <i>
                <CodeXml />
              </i>
              <div>
                <strong>Web Development</strong>
                <div className="muted mt-1">internship</div>
              </div>
            </div>
            <div className="flex justify-between mt-5 mb-2 font-semibold">
              <span>Program progress</span>
              <span className="accent">2 of 3 tasks</span>
            </div>
            <progress value={2} max={3} />
            {demo.map(([title], i) => (
              <button
                key={title}
                onClick={() => set(i)}
                className={"demoTask " + (selected === i ? "current" : "")}
                aria-pressed={selected === i}
              >
                {i < 2 ? <Check /> : <LockKeyhole />}
                {title}
                <ChevronRight className="ml-auto" size={15} />
                {selected === i && (
                  <motion.span
                    aria-hidden="true"
                    className="task-highlight"
                    layoutId={
                      reduced || paused ? undefined : "preview-selected"
                    }
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
      <div className="orbit-badge code-badge" aria-hidden="true">
        <CodeXml />
      </div>
      <div className="orbit-badge trophy-badge" aria-hidden="true">
        <Trophy />
      </div>
      <div aria-live="polite" aria-atomic="true" className="feedback-region">
        <div className="feedback" key={selected}>
          {demo[selected][1] && <Burst />}
          {demo[selected][1] ? (
            <Ring value={Number(demo[selected][1])} />
          ) : (
            <UploadCloud />
          )}
          <div>
            <strong className="flex gap-2 items-center">
              <Sparkles size={17} />
              Evaluation{" "}
              {demo[selected][1] && <small className="tag">Passed</small>}
            </strong>
            <p>{demo[selected][2]}</p>
          </div>
        </div>
      </div>
      <div className="hint">
        <MousePointer2 size={14} />
        Select a task to preview feedback
      </div>
    </div>
  );
}
export const domains: [string, string, string][] = [
  ["Web Development", "web-development", "WD"],
  ["Python Programming", "python-programming", "PY"],
  ["Data Science", "data-science", "DS"],
];
export function Art({ code }: { code: string }) {
  if (!["PY", "DS", "WD"].includes(code))
    return (
      <span aria-hidden="true" className="track-icon">
        {code}
      </span>
    );
  return (
    <img
      className="art"
      alt=""
      src={"/" + (["PY", "DS"].includes(code) ? code : "WD") + ".svg"}
    />
  );
}
export function Programs({
  filter,
  featured = false,
}: {
  filter?: string;
  featured?: boolean;
}) {
  const [search, find] = useState(""),
    [category, select] = useState("All"),
    [free, onlyFree] = useState(false),
    [compare, pick] = useState<string[]>([]);
  const { data, isError } = usePrograms();
  if (isError)
    return (
      <Empty>
        Programs are unavailable. Please check your connection and reload.
      </Empty>
    );
  if (!data) return <Loading />;
  const rows = (featured ? data.slice(0, 3) : data).filter(
    (p) =>
      (!free || p.price === 0) &&
      (category === "All" || category === p.category) &&
      (p.title + " " + p.domain + " " + p.skills.join(" "))
        .toLowerCase()
        .includes((filter ?? search).toLowerCase()),
  );
  return (
    <>
      {!featured && (
        <div className="stack">
          <div className="catalog-filter">
            {filter === undefined && (
              <input
                type="search"
                aria-label="Find programs"
                placeholder="Search by skill or field"
                value={search}
                onChange={(event) => find(event.target.value)}
              />
            )}
            <select
              aria-label="Filter by field"
              value={category}
              onChange={(event) => select(event.target.value)}
            >
              {["All", ...new Set(data.map((p) => p.category))].map((k) => (
                <option key={k} value={k}>
                  {k === "All" ? "All fields" : k}
                </option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={free}
                onChange={(e) => onlyFree(e.target.checked)}
              />{" "}
              Free certificate
            </label>
          </div>
          <p>{rows.length} programs available. Compare up to three.</p>
          {!!compare.length && (
            <div className="card stack">
              <div className="row">
                <h3>Compare programs</h3>
                <button className="accent" onClick={() => pick([])}>
                  Clear
                </button>
              </div>
              <div className="cards">
                {data
                  .filter((p) => compare.includes(p.id))
                  .map((p) => (
                    <div className="stack" key={p.id}>
                      <b>{p.title}</b>
                      <p>{p.skills.join(", ")}</p>
                      <span>
                        {p.difficulty} / {p.flexible ? "7 to 60" : p.days} days
                      </span>
                      <span>Pass at {p.pass} / 100</span>
                      <span>
                        Certificate {p.price ? money(p.price) : "Free"}
                      </span>
                      <Go to={"/programs/" + p.slug}>View tasks</Go>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
      {rows.length ? (
        <div className="cards">
          {rows.map((p) => (
            <article className="catalog-item" key={p.id}>
              <Link
                key={p.slug}
                className="card program stack"
                to={"/programs/" + p.slug}
              >
                <div className={"thumb " + p.code}>
                  {p.thumbnail ? (
                    <img
                      alt=""
                      loading="lazy"
                      decoding="async"
                      src={p.thumbnail}
                    />
                  ) : (
                    <Art code={p.code} />
                  )}
                </div>
                <small className="accent">
                  {p.difficulty} · {p.type}
                </small>
                <h3>{p.title}</h3>
                <strong className={p.price === 0 ? "tag" : "muted"}>
                  {p.price === 0
                    ? "Free certificate"
                    : "Certificate " + money(p.price)}
                </strong>
                <p>{p.description}</p>
                <small>{p.skills.join(" / ")}</small>
                <div className="flex gap-2 items-center mt-auto">
                  <Clock3 size={16} />
                  {p.days} days · {p.tasks.length} tasks{" "}
                  <ArrowRight className="ml-auto accent" size={18} />
                </div>
              </Link>
              {!featured && (
                <label>
                  <input
                    type="checkbox"
                    checked={compare.includes(p.id)}
                    disabled={compare.length >= 3 && !compare.includes(p.id)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...compare, p.id]
                          : compare.filter((id) => id !== p.id),
                      )
                    }
                  />{" "}
                  Compare {p.title}
                </label>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Empty>No matching programs. Try a different search.</Empty>
      )}
    </>
  );
}
export function Steps() {
  return (
    <Reveal className="wrap stack">
      <h2>How it works</h2>
      <div className="cards">
        {[
          ["Choose a program", "Enroll for free and get a personal deadline."],
          [
            "Build real projects",
            "Follow the briefs, submit evidence and refine your work with project feedback.",
          ],
          [
            "Prove your skills",
            "Pass every task. Keep your results for free or get a verified certificate.",
          ],
        ].map(([t, p], i) => (
          <div className="card stack" key={t}>
            <b className="accent">0{i + 1}</b>
            <h3>{t}</h3>
            <p>{p}</p>
          </div>
        ))}
      </div>
    </Reveal>
  );
}
export function Pricing() {
  const { data } = useConfig(),
    programs = usePrograms().data;
  const prices = [...new Set(programs?.map((p) => p.price))];
  return (
    <Reveal className="wrap split">
      <div className="stack">
        <h2>Enroll free and get your offer letter.</h2>
        <p>
          Enrollment and task submission are free. Evaluation and resubmissions
          are free within the limit of {data?.limit ?? 5} submissions per
          student per UTC day and {data?.attempts ?? 3} attempts per task. No
          hidden charges.
        </p>
      </div>
      <div className="card stack">
        <BadgeCheck className="accent" />
        <h3>
          {prices.includes(0)
            ? "Free certificate for Python Programming"
            : prices.length > 1
              ? "See each program for its certificate fee"
              : money(prices[0] ?? 10000) + " per verified certificate"}
        </h3>
        <p>
          {prices.includes(0) &&
            "Other programs show their certificate fee before enrollment. "}
          Optional after passing every task. Certificate holders can add a
          letter of recommendation (LOR) for ₹50. Your results stay free.
        </p>
        <Go to="/programs">Explore programs</Go>
      </div>
    </Reveal>
  );
}
export default function Home() {
  const [paused, setPaused] = useState(false);
  const programs = usePrograms().data;
  return (
    <>
      <div className="hero" data-paused={paused}>
        <div className="wrap heroInner">
          <div className="pitch">
            <div className="eyebrow">
              <span />
              Free to enroll <b>·</b> Project-based learning
            </div>
            <h1>
              <span>Small Tasks.</span> <span>Real Skills.</span>{" "}
              <em>
                Big Opportunities.
                <svg
                  className="flourish"
                  aria-hidden="true"
                  viewBox="0 0 300 22"
                  fill="none"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M3 18 Q116 -4 295 10 Q205 9 144 18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="5"
                    pathLength="1"
                  />
                </svg>
              </em>
            </h1>
            <p>
              Build practical projects, receive detailed feedback and earn
              verifiable credentials through short, hands-on programs.
            </p>
            <div className="actions">
              <Go to="/programs">Explore Internships</Go>
              <Go outline to="/how-it-works">
                <CirclePlay size={20} />
                How It Works
              </Go>
            </div>
            <div className="perks">
              <span>
                <Check />
                Free enrollment
              </span>
              <span>
                <Check />
                Project feedback
              </span>
              <span>
                <Check />
                Verified certificates
              </span>
            </div>
          </div>
          <Preview paused={paused} toggle={() => setPaused(!paused)} />
        </div>
      </div>
      <Reveal className="wrap stack domains">
        <div className="row">
          <h2>Explore by domain</h2>
          <Link className="inline" to="/programs">
            View all programs <ArrowRight size={17} />
          </Link>
        </div>
        <div className="cards">
          {(programs
            ? programs
                .filter(
                  (p, i) =>
                    programs.findIndex((other) => other.code === p.code) === i,
                )
                .slice(0, 3)
                .map(
                  (p) =>
                    [p.domain, p.slug, p.code, p.days, p.tasks.length] as const,
                )
            : domains.map((d) => [...d, 30, 3] as const)
          ).map(([t, s, code, days, count]) => (
            <Link className={"domain " + code} key={code} to={"/programs/" + s}>
              <Art code={code} />
              <h3>{t}</h3>
              <span>
                {days} days <b>·</b> {count} projects
              </span>
              <span className="round">
                <ArrowRight size={18} />
              </span>
            </Link>
          ))}
        </div>
      </Reveal>
      <Reveal className="wrap stack">
        <h2>Featured programs</h2>
        <Programs featured />
        <Go outline to="/programs">
          Compare all programs
        </Go>
      </Reveal>
      <Reveal className="wrap stack">
        <h2>Beyond your projects</h2>
        <div className="cards">
          {[
            ["Student guides", "Find a field and plan a project.", "/guides"],
            ["Daily puzzle", "Test one skill in three tries.", "/puzzle"],
            [
              "Career tools",
              "Build a portfolio and plan your next move.",
              "/career-tools",
            ],
          ].map(([title, body, url]) => (
            <Link className="card program stack" key={url} to={url}>
              <h3>{title}</h3>
              <p>{body}</p>
              <ArrowRight className="accent" />
            </Link>
          ))}
        </div>
      </Reveal>
      <Steps />
      <Reveal className="wrap split">
        <div className="stack">
          <Sparkles className="accent" />
          <h2>Feedback you can act on</h2>
          <p>
            Your work is assessed against the task checklist. Review your score
            and feedback before starting the next project.
          </p>
          <Go outline to="/how-it-works">
            See the process
          </Go>
        </div>
        <div className="stack">
          <div className="diploma">
            <Award />
            <small>POCKETINTERNZ · SAMPLE</small>
            <h3>Certificate of Completion</h3>
            <p>Student Name</p>
            <b>Web Development</b>
            <small>ISQUARE TECH SOLUTIONS</small>
          </div>
          <Link className="inline" to="/verify">
            <ShieldCheck size={18} />
            Verify a certificate
          </Link>
        </div>
      </Reveal>
      <Pricing />
      <Reveal className="wrap stack narrow">
        <h2>Frequently asked questions</h2>
        {[
          [
            "Is this a job placement?",
            "These are practical training programs and virtual job simulations. They do not guarantee a job.",
          ],
          [
            "Do I need to record a video?",
            "No. Submit the requested project files, links and screenshots. There are no interviews or vivas.",
          ],
          [
            "Can I try again?",
            "Yes. Use your feedback to resubmit within the daily limit before your deadline.",
          ],
          [
            "How can I share my credential?",
            "Share the verification URL or add the credential to LinkedIn from Certificates.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </Reveal>
      <Reveal className="wrap row">
        <h2>Design a program with us</h2>
        <Go to="/companies">For Companies</Go>
      </Reveal>
    </>
  );
}
