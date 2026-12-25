import { Link } from "react-router-dom";
import { ArrowRight, Moon, Sun, LoaderCircle } from "lucide-react";
import { useState, type ReactNode, type CSSProperties } from "react";
import { Button } from "./components/ui/button";
export { Button };
export function Brand() {
  return (
    <Link className="brand" to="/">
      <img width="36" height="38" src="/logo.svg" alt="" />
      Pocket<span>Internz</span>
    </Link>
  );
}
export function Theme() {
  const [dark, set] = useState(
    document.documentElement.classList.contains("dark"),
  );
  return (
    <button
      className="square"
      aria-label="Toggle dark mode"
      onClick={() => {
        document.documentElement.classList.toggle("dark");
        set(!dark);
        localStorage.theme = dark ? "light" : "dark";
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
export function Go({
  to,
  children,
  outline = false,
}: {
  to: string;
  children: ReactNode;
  outline?: boolean;
}) {
  return (
    <Button asChild variant={outline ? "outline" : "default"}>
      <Link to={to}>
        {children}
        {!outline && <ArrowRight size={18} />}
      </Link>
    </Button>
  );
}
export const Loading = () => (
  <div role="status" className="card animate-pulse flex items-center gap-4">
    <LoaderCircle className="animate-spin" />
    Loading…
    <div className="h-6 grow rounded bg-slate-400/20" />
  </div>
);
export function Empty({ children }: { children: ReactNode }) {
  return <div className="card text-center muted">{children}</div>;
}
export const date = (v: string) =>
  new Date(v).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const money = (v: number) => "₹" + (v / 100).toLocaleString("en-IN");
export const human = (s: string) =>
  s.replaceAll("_", " ").replace(/^[a-z]/, (x) => x.toUpperCase());
export function Ring({ value }: { value: number }) {
  return (
    <span
      className="ringScore"
      style={{ "--score": value + "%" } as CSSProperties}
    >
      <b>
        {value}
        <small>/100</small>
      </b>
    </span>
  );
}
