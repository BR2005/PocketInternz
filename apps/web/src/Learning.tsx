import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { UploadCloud, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Task, Enrollment } from "@pocket/shared";
import {
  useConfig,
  usePrograms,
  act,
  api,
  useMe,
  base,
  token,
  renew,
  client,
} from "./api";
import { Empty, Loading, Go, Button, money, date, human } from "./ui";
import { Art } from "./Home";
export function Brief({ task: t }: { task: Task }) {
  return (
    <div className="stack">
      <h3>
        {t.position}. {t.title}
      </h3>
      <p>{t.description}</p>
      <a
        className="inline"
        download={"project-" + t.position + ".txt"}
        href={
          "data:text/plain;charset=utf-8," +
          encodeURIComponent(
            [
              t.title,
              t.description,
              "",
              "Reviewer checklist",
              ...t.requirements.map(
                (x) => "[ ] " + x.label + (x.mandatory ? " (required)" : ""),
              ),
              "",
              "Project report template",
              "Goal",
              "Tools and sources",
              "My approach",
              "Expected and actual results",
              "What I changed after testing",
              "Evidence links",
              "Limitations and next steps",
            ].join("\n"),
          )
        }
      >
        Download project pack
      </a>
      {["shop", "tasks"].includes(t.strategy) && (
        <details>
          <summary>Optional browser check selectors</summary>
          <p>
            To help automated checks, set data-pi attributes on demo controls.
            Unrecognized interactions go to staff review. Start with an empty{" "}
            {t.strategy === "shop" ? "cart" : "list"}.
          </p>
          <p>
            {t.strategy === "tasks"
              ? "new, create, list, edit, edit-input, save, complete, active, all, delete. Use a checked checkbox to show completion."
              : "products, product, search, category, details, detail, add, cart, total, increase, quantity. Set data-value on the total to its numeric amount."}
          </p>
        </details>
      )}
      {t.requirements.map((r) => (
        <span className="flex gap-2 items-center" key={r.label}>
          <CheckCircle2 size={16} className="accent" />
          {r.label} {r.mandatory && <small className="tag">Required</small>}
        </span>
      ))}
      <p>
        {Object.entries(t.rubric)
          .map(([k, v]) => human(k) + " " + v)
          .join(" · ")}
      </p>
    </div>
  );
}
export default function Details() {
  const [choice, choose] = useState<number>();
  const { slug } = useParams(),
    { data, isLoading } = usePrograms(),
    u = useMe().data,
    nav = useNavigate();
  const p = data?.find((p) => p.slug === slug);
  if (isLoading) return <Loading />;
  if (!p)
    return (
      <section className="wrap">
        <Empty>
          Program unavailable. <Go to="/programs">Browse programs</Go>
        </Empty>
      </section>
    );
  const days = choice ?? p.days;
  const tasks = p.flexible
    ? p.tasks.slice(0, days === 7 ? 3 : days === 15 ? 4 : p.tasks.length)
    : p.tasks;
  return (
    <section className="wrap stack narrow">
      <div className={"thumb " + p.code}>
        <Art code={p.code} />
      </div>
      <small className="accent">
        {p.type} · {p.issuer}
      </small>
      <h1>{p.title}</h1>
      {p.flexible && (
        <label>
          Choose duration
          <select
            value={days}
            onChange={(ev) => choose(Number(ev.target.value))}
          >
            {Array.from(new Set([7, 15, 30, 45, 60, p.days]))
              .sort((a, b) => a - b)
              .map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
          </select>
        </label>
      )}
      <p>{p.description}</p>
      <strong>
        {p.difficulty} · {days} days from enrollment · {tasks.length} tasks ·
        Pass at {p.pass}/100
      </strong>
      <p>Required skills · {p.skills.join(", ")}</p>
      <h3>What you’ll learn</h3>
      {p.outcomes.map((x) => (
        <div key={x}>✓ {x}</div>
      ))}
      <div className="card stack">
        <p>
          Enroll free and download your program offer letter immediately.
          Evaluation is free within the daily limit.{" "}
          {p.price === 0
            ? "Free verified certificate"
            : "Optional " + money(p.price) + " certificate"}{" "}
          after passing every task. Add a letter of recommendation for ₹50 after
          getting your certificate.
        </p>
        {p.open ? (
          u ? (
            <Button
              onClick={() =>
                act(async () => {
                  await api("/enroll/" + p.id, { days });
                  nav("/dashboard/internships");
                }, "Enrolled · Your offer letter is ready")
              }
            >
              Enroll for free
            </Button>
          ) : (
            <Go to="/register">Register for free</Go>
          )
        ) : (
          <p>Enrollment closed</p>
        )}
      </div>
      {tasks.map((t) => (
        <div key={t.id} className="card">
          <Brief task={t} />
        </div>
      ))}
    </section>
  );
}
function Drop({
  kind,
  title,
  accept,
  required = true,
}: {
  kind: string;
  title: string;
  accept?: string;
  required?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null),
    [files, set] = useState<File[]>([]),
    [images, setImages] = useState<string[]>([]);
  useEffect(() => {
    const next = files
      .filter((f) => f.type.startsWith("image/"))
      .map((f) => URL.createObjectURL(f));
    setImages(next);
    return () => next.forEach(URL.revokeObjectURL);
  }, [files]);
  function choose(list: FileList | null) {
    const items = Array.from(list || []);
    if (
      items.some(
        (f) =>
          f.size > 5242880 ||
          !(accept
            ? f.name.endsWith(accept)
            : /^image\/(png|jpeg|webp)$/.test(f.type)),
      )
    ) {
      ref.current!.value = "";
      set([]);
      toast.error("Check file type and size");
      return;
    }
    set(items);
  }
  return (
    <label
      className="stack border border-dashed border-indigo-400 rounded-xl p-4 cursor-pointer"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        ref.current!.files = e.dataTransfer.files;
        choose(e.dataTransfer.files);
      }}
    >
      <span className="flex items-center gap-3">
        <UploadCloud size={19} />
        {title} {required ? "*" : ""}
      </span>
      <input
        ref={ref}
        type="file"
        name={kind}
        required={required}
        multiple
        accept={accept || "image/jpeg,image/png,image/webp"}
        onChange={(e) => choose(e.target.files)}
      />
      <div className="flex flex-wrap gap-2">
        {images.map((src) => (
          <img
            key={src}
            alt="Upload preview"
            className="w-32 rounded"
            src={src}
          />
        ))}
      </div>
    </label>
  );
}
export function Submit({ e, t }: { e: Enrollment; t: Task }) {
  const { data: config } = useConfig();
  const code = e.program.code,
    [percent, set] = useState<number>(),
    nav = useNavigate();
  async function send(data: FormData, retry = true) {
    set(0);
    if (retry)
      try {
        await compressUploads(data, config?.screenshot ?? 800);
      } catch {
        set(undefined);
        toast.error("Cannot compress screenshot. Try a smaller image.");
        return;
      }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", base + "/submit/" + t.id);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Authorization", "Bearer " + token());
    xhr.upload.onprogress = (v) =>
      v.lengthComputable && set(Math.round((v.loaded * 100) / v.total));
    xhr.onload = async () => {
      set(undefined);
      if (xhr.status === 401 && retry && (await renew()))
        return send(data, false);
      let result;
      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        return toast.error("Upload failed. Check the file sizes.");
      }
      if (xhr.status >= 400) return toast.error(result.message);
      await client.invalidateQueries();
      nav("/dashboard/evaluations/" + result.id);
    };
    xhr.onerror = () => {
      set(undefined);
      toast.error("Upload interrupted");
    };
    xhr.send(data);
  }
  return (
    <div className="stack">
      <Brief task={t} />
      <form
        className="card stack"
        onSubmit={(event) => {
          event.preventDefault();
          void send(new FormData(event.currentTarget));
        }}
      >
        <h2>Submit your project</h2>
        <p>
          Due {date(e.deadline)} · Redact API keys, passwords, tokens and
          personal information from every screenshot and file. Drop files into
          the fields below. Up to 8 files, 5 MB per image and 2 MB per source
          file. Screenshots are compressed to {config?.screenshot ?? 800} KB. Up
          to {config?.attempts ?? 3} attempts per task.
        </p>
        {t.strategy !== "static" && config && config.mode !== "MANUAL" && (
          <label>
            <input type="checkbox" name="aiConsent" /> I am 18 or older and
            authorize processing of my redacted project evidence, links and
            screenshots by Google Gemini
            {config.mode === "AUTOMATED"
              ? " and isolated automated checks"
              : ""}
            . Free services may use inputs for model improvement. Include no
            personal or confidential data. Leave unchecked for staff review.
          </label>
        )}
        {code === "WD" && (
          <>
            <label>
              Live deployment URL
              <input name="url" type="url" required placeholder="https://" />
            </label>
            <label>
              <input name="authorized" type="checkbox" required /> I authorize
              non-destructive checks on this public demo app.
            </label>
          </>
        )}
        {t.strategy === "static" && (
          <label>
            View-only project link (optional)
            <input type="url" name="url" placeholder="https://" />
          </label>
        )}
        {code !== "WD" && <p>Static review only. Execution is unverified.</p>}
        {code === "PY" && (
          <Drop
            kind="source"
            title="Python source files or provide a repository"
            accept=".py"
            required={false}
          />
        )}
        {(code !== "DS" || t.repo) && (
          <label>
            GitHub repository {t.repo ? "(required)" : "(optional with source)"}
            <input type="url" name="repo" required={t.repo} />
          </label>
        )}
        {code === "DS" ? (
          <>
            <Drop kind="notebook" title="Jupyter notebook" accept=".ipynb" />
            <label>
              Dataset reference
              <input name="dataset" required />
            </label>
            <Drop kind="visualization" title="Visualization screenshots" />
          </>
        ) : (
          ["PY", "WD"].includes(code) && (
            <Drop kind="terminal" title="Running terminal screenshot" />
          )
        )}
        <Drop kind="output" title="Project output screenshots" />
        <label>
          Short project description
          <textarea
            required
            minLength={20}
            maxLength={2500}
            name="description"
          />
        </label>
        {percent !== undefined && <progress value={percent} max={100} />}
        <Button disabled={percent !== undefined}>
          {percent === undefined
            ? "Submit for evaluation"
            : "Uploading " + percent + "%"}
        </Button>
      </form>
    </div>
  );
}

async function compressUploads(data: FormData, kb: number) {
  for (const key of ["output", "terminal", "visualization"]) {
    const files = data.getAll(key);
    data.delete(key);
    for (const file of files) {
      if (!(file instanceof File) || !file.size) continue;
      if (file.size <= kb * 1024) {
        data.append(key, file);
        continue;
      }
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        let encoded: Blob | null = null;
        for (const width of [2000, 1600, 1200, 900]) {
          const scale = Math.min(
            1,
            width / Math.max(bitmap.width, bitmap.height),
          );
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          encoded = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", 0.82),
          );
          if (encoded && encoded.size <= kb * 1024) break;
        }
        if (!encoded || encoded.size > kb * 1024) throw Error();
        data.append(key, encoded, file.name + ".jpg");
      } finally {
        bitmap.close();
      }
    }
  }
}
