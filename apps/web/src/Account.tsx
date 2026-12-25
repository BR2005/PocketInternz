import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, act, session, useConfig } from "./api";
import { Button } from "./ui";
import { toast } from "sonner";
import type { User } from "@pocket/shared";
const titles: Record<string, string> = {
  login: "Welcome back",
  register: "Create your free account",
  forgot: "Forgot password",
  reset: "Reset password",
  "verify-email": "Verify email",
  resend: "Resend verification",
  contact: "Contact us",
};
function Google({ id, done }: { id: string; done: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => {
      const g = (window as any).google.accounts.id;
      g.initialize({
        client_id: id,
        callback: ({ credential }: { credential: string }) =>
          act(
            async () =>
              done(
                (
                  await api<{ access: string }>("/auth/google", {
                    credential,
                    referral: new URLSearchParams(location.search).get("ref"),
                  })
                ).access,
              ),
            "",
          ),
      });
      g.renderButton(ref.current, { theme: "outline", size: "large" });
    };
    document.head.append(script);
    return () => script.remove();
  }, [id]);
  return <div ref={ref} />;
}
export default function Account() {
  const loc = useLocation(),
    page = loc.pathname.slice(1),
    nav = useNavigate(),
    config = useConfig().data;
  const [sent, set] = useState("");
  const contact = page === "contact",
    reg = page === "register",
    login = page === "login",
    verify = page === "verify-email",
    reset = page === "reset";
  const shape = z.object({
    ...(reg || contact ? { name: z.string().trim().min(2) } : {}),
    ...(!reset && !verify ? { email: z.email() } : {}),
    ...(reg || login || reset
      ? { password: z.string().min(10, "Use at least 10 characters") }
      : {}),
    ...(contact ? { message: z.string().min(8) } : {}),
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(shape) });
  const done = (t: string) => {
    session(t);
    nav("/dashboard");
  };
  return (
    <section className="wrap formPage">
      <form
        className="card stack"
        onSubmit={handleSubmit(async (values) => {
          try {
            const res = await api<{ access?: string }>(
              contact ? "/contact" : "/auth/" + page,
              {
                ...values,
                referral: new URLSearchParams(loc.search).get("ref"),
                token: new URLSearchParams(loc.search).get("token"),
              },
            );
            if (res.access) return done(res.access);
            if (reset || verify) {
              toast.success(reset ? "Password changed" : "Email verified");
              nav("/login");
              return;
            }
            set(
              contact
                ? "Thank you. Your message is in our inbox."
                : "Check your email for the next step." +
                    (config?.local
                      ? " Local mode saves links in .local/mail.ndjson."
                      : ""),
            );
          } catch (e) {
            toast.error((e as Error).message);
          }
        })}
      >
        <h2>{titles[page]}</h2>
        {config?.mailEnabled === false &&
        (reg || page === "resend" || page === "forgot") ? (
          <>
            <p>Email registration and recovery are currently unavailable.</p>
            {config.google && <Google id={config.google} done={done} />}
          </>
        ) : sent ? (
          <p role="status">{sent}</p>
        ) : (
          <>
            {Object.keys(shape.shape).map((key) => (
              <label key={key}>
                {key === "name"
                  ? "Full name"
                  : key[0].toUpperCase() + key.slice(1)}
                {key === "message" ? (
                  <textarea {...register("message")} />
                ) : (
                  <input
                    autoComplete={
                      key === "password"
                        ? login
                          ? "current-password"
                          : "new-password"
                        : key
                    }
                    type={["password", "email"].includes(key) ? key : "text"}
                    {...register(key as "name")}
                  />
                )}
                <small role="alert">{errors[key as "name"]?.message}</small>
              </label>
            ))}
            <Button disabled={isSubmitting}>
              {verify
                ? "Verify email"
                : reg
                  ? "Get Started"
                  : login
                    ? "Login"
                    : contact
                      ? "Send message"
                      : reset
                        ? "Update password"
                        : "Send link"}
            </Button>
            {(reg || login) && config?.google && (
              <Google id={config.google} done={done} />
            )}
          </>
        )}
        {login ? (
          <>
            <Link to="/forgot">Forgot password?</Link>
            <Link to="/resend">Resend verification email</Link>
            <Link className="accent" to="/register">
              Create an account
            </Link>
          </>
        ) : (
          <Link className="accent" to="/login">
            Back to login
          </Link>
        )}
      </form>
    </section>
  );
}
export function Profile({ u }: { u: User }) {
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
          api(
            "/me",
            {
              ...b,
              year: b.year ? Number(b.year) : null,
              skills: b.skills
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
              consent: !!b.consent,
            },
            "PATCH",
          ),
        );
      }}
    >
      <h2>{u.name}</h2>
      <p>{u.email}</p>
      {u.avatar && (
        <img
          referrerPolicy="no-referrer"
          className="w-16 h-16 rounded-full object-cover"
          src={u.avatar}
          alt="Profile"
        />
      )}
      {(
        [
          ["name", "Full name"],
          ["college", "College name"],
          ["department", "Department"],
          ["year", "Graduation year"],
          ["skills", "Skills, separated by commas"],
          ["github", "GitHub URL"],
          ["linkedin", "LinkedIn URL"],
          ["avatar", "Profile picture URL"],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            name={key}
            defaultValue={String(u[key] ?? "")}
            type={key === "year" ? "number" : "text"}
          />
        </label>
      ))}
      <label>
        <input type="checkbox" name="consent" defaultChecked={u.consent} /> Show
        my certificate name on public verification pages
      </label>
      <Button>Save profile</Button>
    </form>
  );
}
