import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  BriefcaseBusiness,
  MessagesSquare,
  NotebookPen,
  Users,
  FileText,
} from "lucide-react";
import { api, act, useConfig, useMe } from "./api";
import { Go, Button, Loading, Empty } from "./ui";

type Project = { title: string; text: string; link: string };
type Portfolio = {
  name: string;
  role: string;
  bio: string;
  education: string;
  experience: string;
  skills: string;
  photo: string;
  link: string;
  projects: Project[];
};
type Workspace = {
  invite_code: string;
  public_id: string | null;
  joined: string;
  completed: string;
  draft: null | {
    portfolio?: Portfolio;
    history?: { question: string; answer: string; source: string }[];
  };
};
const tools = [
  [
    "portfolio",
    "Portfolio & resume",
    "Create a shareable project page and print your resume.",
    FileText,
  ],
  [
    "coach",
    "Career coach",
    "Plan your next step with your program progress.",
    MessagesSquare,
  ],
  [
    "practice",
    "Answer practice",
    "Practise explaining your work in five written answers.",
    NotebookPen,
  ],
  [
    "opportunities",
    "Opportunity finder",
    "Explore jobs, internships, scholarships and challenges.",
    BriefcaseBusiness,
  ],
  [
    "invite",
    "Invite friends",
    "Track verified signups and completed referrals.",
    Users,
  ],
] as const;
function Resume({ data: p }: { data: Portfolio }) {
  return (
    <article className="card stack resume">
      {p.photo && (
        <img
          referrerPolicy="no-referrer"
          className="rounded-full size-20 object-cover"
          src={p.photo}
          alt=""
        />
      )}
      <h1>{p.name}</h1>
      <b className="accent">{p.role}</b>
      <p>{p.bio}</p>
      {p.link && (
        <a
          className="inline"
          href={p.link}
          rel="noopener noreferrer nofollow"
          target="_blank"
        >
          {p.link}
        </a>
      )}
      {(["education", "skills", "experience"] as const).map(
        (k) =>
          p[k] && (
            <div key={k}>
              <h3 className="capitalize">{k}</h3>
              <p>{p[k]}</p>
            </div>
          ),
      )}
      {p.projects.some((x) => x.title) && <h2>Projects</h2>}
      {p.projects.map(
        (v, i) =>
          v.title && (
            <div key={i}>
              <h3>{v.title}</h3>
              <p>{v.text}</p>
              {v.link && (
                <a
                  className="accent"
                  rel="noopener noreferrer nofollow"
                  href={v.link}
                  target="_blank"
                >
                  {v.link}
                </a>
              )}
            </div>
          ),
      )}
      <small>
        Student-authored portfolio · External links are provided by the author.
      </small>
      <Button onClick={() => window.print()}>Print or save PDF</Button>
    </article>
  );
}
function Published({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ["portfolio", id],
    queryFn: () => api<Portfolio>("/career/portfolio/" + id),
    staleTime: 0,
  });
  if (q.error) return <Empty>Portfolio unavailable</Empty>;
  return q.data ? <Resume data={q.data} /> : <Loading />;
}
function Builder({
  initial,
  publicId,
}: {
  initial: Portfolio;
  publicId: string | null;
}) {
  const [data, set] = useState(initial);
  const publicLink = location.origin + "/portfolio/" + publicId;
  function save(action: string) {
    if (
      action === "publish" &&
      !confirm(
        "Publish the displayed resume, including your name, photo and links, to anyone with the link?",
      )
    )
      return;
    void act(
      () => api("/career/portfolio", { action, data }),
      action === "publish"
        ? "Portfolio published"
        : action === "save"
          ? "Draft saved"
          : "Portfolio unpublished",
    );
  }
  return (
    <>
      <div className="card stack print-hide">
        <h2>Portfolio editor</h2>
        <p>
          Use public HTTPS links only. Never include private contact
          information. Save a draft before leaving.
        </p>
        {(
          [
            "name",
            "role",
            "bio",
            "education",
            "skills",
            "experience",
            "photo",
            "link",
          ] as const
        ).map((k) => {
          const props = {
            value: data[k],
            onChange: (e: { target: { value: string } }) =>
              set({ ...data, [k]: e.target.value }),
          };
          return (
            <label key={k} className="capitalize">
              {k === "photo"
                ? "Photo URL (optional)"
                : k === "link"
                  ? "Profile URL (optional)"
                  : k}
              {["bio", "experience", "education"].includes(k) ? (
                <textarea {...props} />
              ) : (
                <input {...props} />
              )}
            </label>
          );
        })}
        {data.projects.map((p, i) => (
          <fieldset key={i} className="stack">
            <legend>Project {i + 1}</legend>
            {(["title", "text", "link"] as const).map((k) => (
              <label key={k}>
                {k === "link"
                  ? "Project or video URL"
                  : k === "text"
                    ? "What you built"
                    : "Project title"}
                <input
                  value={p[k]}
                  onChange={(e) =>
                    set({
                      ...data,
                      projects: data.projects.map((pr, j) =>
                        i === j ? { ...pr, [k]: e.target.value } : pr,
                      ),
                    })
                  }
                />
              </label>
            ))}
            <button
              className="accent"
              onClick={() =>
                set({
                  ...data,
                  projects: data.projects.filter((_, j) => i !== j),
                })
              }
            >
              Remove project
            </button>
          </fieldset>
        ))}
        <Button
          variant="outline"
          disabled={data.projects.length >= 12}
          onClick={() =>
            set({
              ...data,
              projects: [...data.projects, { title: "", text: "", link: "" }],
            })
          }
        >
          Add project
        </Button>
        <div className="actions">
          <Button variant="outline" onClick={() => save("save")}>
            Save draft
          </Button>
          <Button onClick={() => save("publish")}>
            {publicId ? "Update public page" : "Publish portfolio"}
          </Button>
        </div>
        {publicId && (
          <>
            <Link className="accent" to={"/portfolio/" + publicId}>
              {publicLink}
            </Link>
            <Button
              variant="outline"
              onClick={() =>
                act(
                  () => navigator.clipboard.writeText(publicLink),
                  "Link copied",
                )
              }
            >
              Copy link
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                void act(
                  () =>
                    api("/career/portfolio", {
                      action: "unpublish",
                      data: initial,
                    }),
                  "Portfolio unpublished",
                )
              }
            >
              Unpublish
            </Button>
          </>
        )}
      </div>
      <Resume
        data={{
          ...data,
          link: data.link.startsWith("https://") ? data.link : "",
          photo: data.photo.startsWith("https://") ? data.photo : "",
          projects: data.projects.map((p) => ({
            ...p,
            link: p.link.startsWith("https://") ? p.link : "",
          })),
        }}
      />
    </>
  );
}
function Coach({ workspace: w }: { workspace: Workspace }) {
  const config = useConfig().data;
  const [busy, set] = useState(false);
  return (
    <>
      <p>
        Ask about projects, applications or your resume. Planning tips use your
        next task. The last 15 exchanges are saved privately.
      </p>
      {w.draft?.history?.map((v, i) => (
        <article key={i} className="card stack">
          <strong>{v.question}</strong>
          <small className="accent">{v.source}</small>
          <p>{v.answer}</p>
        </article>
      ))}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const b = new FormData(form);
          set(true);
          void act(async () => {
            await api("/career/coach", {
              question: b.get("question"),
              consent: b.has("consent"),
            });
            form.reset();
          }, "").finally(() => set(false));
        }}
      >
        <label>
          Your question
          <textarea name="question" minLength={4} maxLength={600} required />
        </label>
        {config && config.mode !== "MANUAL" && (
          <label>
            <input name="consent" type="checkbox" /> I am 18+ and consent to
            sharing this question and task title with Gemini. Exclude personal
            and confidential data. Free services may use prompts for
            improvement.
          </label>
        )}
        <Button disabled={busy}>{busy ? "Thinking…" : "Get guidance"}</Button>
      </form>
      {!!w.draft?.history?.length && (
        <Button
          variant="outline"
          onClick={() =>
            act(() => api("/career/clear", {}), "Conversation cleared")
          }
        >
          Clear conversation
        </Button>
      )}
    </>
  );
}
const sources = [
  [
    "AICTE Internship Portal",
    "Internships",
    "Engineering design development business",
    "https://internship.aicte-india.org/",
  ],
  [
    "National Career Service",
    "Jobs",
    "Engineering business finance human resources",
    "https://www.ncs.gov.in/",
  ],
  [
    "National Scholarship Portal",
    "Scholarships",
    "Education funding students",
    "https://scholarships.gov.in/",
  ],
  [
    "Kaggle",
    "Competitions",
    "Python data science analytics machine learning",
    "https://www.kaggle.com/competitions",
  ],
  [
    "Google Summer of Code",
    "Open source",
    "Software development coding Python Java",
    "https://summerofcode.withgoogle.com/",
  ],
];
function Finder() {
  const [kind, select] = useState("All"),
    [search, set] = useState("");
  const rank = (s: string[]) =>
    search
      .toLowerCase()
      .split(/\s+/)
      .filter((v) => v && s.join(" ").toLowerCase().includes(v)).length;
  return (
    <>
      <p>
        Rank official directories by keyword. Check eligibility, dates and
        availability at the source.
      </p>
      <label>
        Skills or interests
        <input
          type="search"
          placeholder="Python, finance, design"
          value={search}
          onChange={(e) => set(e.target.value.replaceAll(",", " "))}
        />
      </label>
      <label>
        Opportunity type
        <select value={kind} onChange={(e) => select(e.target.value)}>
          {["All", ...sources.map((s) => s[1])].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {sources
        .filter((s) => kind === "All" || s[1] === kind)
        .sort((a, b) => rank(b) - rank(a))
        .map(([title, type, skills, url]) => (
          <a
            key={url}
            className="card stack"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            <small className="accent">{type}</small>
            <h3>{title} ↗</h3>
            <p>{skills}</p>
          </a>
        ))}
    </>
  );
}
function Practice() {
  const [role, set] = useState("Web developer"),
    [answers, write] = useState(["", "", "", "", ""]),
    [review, show] = useState(false);
  const challenge: Record<string, string> = {
    "Web developer": "How did you check that the interface works on mobile?",
    "Data analyst": "How did you verify that the data was reliable?",
    Designer: "What changed after someone tried your design?",
    "Python developer":
      "What exception did you handle and how did you test it?",
    "Business analyst": "How did your recommendation change a decision?",
  };
  return (
    <>
      <p>
        Optional written self-practice. Answers stay on this page and have no
        impact on grading.
      </p>
      <label>
        Target role
        <select
          value={role}
          onChange={(e) => {
            set(e.target.value);
            show(false);
            write(["", "", "", "", ""]);
          }}
        >
          {Object.keys(challenge).map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {[
        "Which project best demonstrates your skills as a " + role + "?",
        challenge[role],
        "Which trade-off did you make and why?",
        "What evidence shows that the result was useful?",
        "What would you improve in another week?",
      ].map((q, i) => (
        <label key={i}>
          {q}
          <textarea
            value={answers[i]}
            onChange={(e) => {
              show(false);
              write(answers.map((a, j) => (i === j ? e.target.value : a)));
            }}
          />
        </label>
      ))}
      <Button
        disabled={!answers.every((a) => a.trim())}
        onClick={() => show(true)}
      >
        Review my answers
      </Button>
      {review && (
        <div className="card stack">
          <h3>Writing checklist</h3>
          <p>
            Rule-based prompts for revision. Check accuracy and relevance
            yourself.
          </p>
          {answers.map((a, i) => (
            <p key={i}>
              <b>Answer {i + 1}</b> ·{" "}
              {a.trim().split(/\s+/).length < 20
                ? "Add context and describe your role."
                : "Check that the opening sentence answers the question."}{" "}
              {/\d/.test(a)
                ? "Explain the baseline behind your number."
                : "Include a concrete example or measurable result."}{" "}
              {/because|therefore|so that/i.test(a)
                ? "Check the connection between decision and outcome."
                : "Explain why you chose this approach."}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
function Member({ tool }: { tool: string }) {
  const me = useMe();
  const q = useQuery({
    queryKey: ["workspace", me.data?.id],
    enabled: !!me.data,
    queryFn: () => api<Workspace>("/career"),
  });
  if (me.isLoading || q.isLoading) return <Loading />;
  if (!me.data) return <Go to="/login">Sign in to use this tool</Go>;
  if (!q.data) return <Empty>Career workspace unavailable</Empty>;
  const w = q.data,
    u = me.data;
  if (tool === "portfolio")
    return (
      <Builder
        publicId={w.public_id}
        initial={
          w.draft?.portfolio ?? {
            name: u.name,
            role: "",
            education: u.college || "",
            experience: "",
            skills: u.skills.join(", "),
            link: u.linkedin || "",
            photo: "",
            bio: "",
            projects: [],
          }
        }
      />
    );
  if (tool === "coach") return <Coach workspace={w} />;
  const link = location.origin + "/register?ref=" + w.invite_code;
  return (
    <div className="card stack">
      <p>
        Share your link. New verified accounts and friends with a verified
        certificate count here. No cash rewards are offered.
      </p>
      <b>
        {w.joined} joined · {w.completed} completed
      </b>
      <input readOnly aria-label="Invitation URL" value={link} />
      <Button
        onClick={() =>
          act(() => navigator.clipboard.writeText(link), "Invitation copied")
        }
      >
        Copy invite link
      </Button>
    </div>
  );
}
export default function Career() {
  const { tool, id } = useParams();
  const current = tools.find((x) => x[0] === tool);
  if (id)
    return (
      <section className="wrap narrow stack">
        <Published id={id} />
      </section>
    );
  if (!current)
    return (
      <section className="wrap stack">
        <h1>Career tools</h1>
        <p>
          Plan your next project, show your work and find opportunities. These
          tools are optional and free.
        </p>
        <div className="cards">
          {tools.map(([key, title, description, Icon]) => (
            <Link
              key={key}
              className="card stack program"
              to={"/career-tools/" + key}
            >
              <Icon className="accent" />
              <h3>{title}</h3>
              <p>{description}</p>
            </Link>
          ))}
        </div>
      </section>
    );
  return (
    <section className="wrap narrow stack">
      <Link className="inline print-hide" to="/career-tools">
        ← All career tools
      </Link>
      <h1 className="print-hide">{current[1]}</h1>
      {tool === "practice" ? (
        <Practice />
      ) : tool === "opportunities" ? (
        <Finder />
      ) : (
        <Member key={tool} tool={current[0]} />
      )}
    </section>
  );
}
