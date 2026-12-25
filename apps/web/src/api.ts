import { QueryClient, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { User, Program } from "@pocket/shared";
export const base = import.meta.env.VITE_API_URL || "/api";
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000 } },
});
let jwt = "",
  refreshing: Promise<boolean> | undefined;
export const token = () => jwt;
export function session(t: string) {
  jwt = t;
  client.clear();
}
export function renew() {
  return (refreshing ??= fetch(base + "/auth/refresh", {
    method: "POST",
    credentials: "include",
  })
    .then(async (r) => {
      jwt = r.ok ? (await r.json()).access : "";
      return !!jwt;
    })
    .catch(() => false)
    .finally(() => (refreshing = undefined)));
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  retry = true,
): Promise<T> {
  const r = await fetch(base + path, {
    method,
    credentials: "include",
    headers: {
      ...(jwt ? { Authorization: "Bearer " + jwt } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: JSON.stringify(body),
  });
  if (
    r.status === 401 &&
    retry &&
    !path.startsWith("/auth/") &&
    (await renew())
  )
    return api(path, body, method, false);
  if (!r.ok)
    throw new Error(
      (await r.json().catch(() => ({}))).message || "Request failed",
    );
  return r.json();
}
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      if (!jwt && !(await renew())) return null;
      return api<User>("/me");
    },
    staleTime: 60000,
  });
}
export function usePrograms() {
  return useQuery({
    queryKey: ["programs"],
    queryFn: () => api<Program[]>("/programs"),
  });
}
export function useConfig() {
  return useQuery({
    queryKey: ["config"],
    queryFn: () =>
      api<{
        local: boolean;
        google: string;
        limit: number;
        billing: string;
        mode: string;
        mailEnabled: boolean;
        testPayments: boolean;
        attempts: number;
        screenshot: number;
      }>("/config"),
  });
}
export async function act(fn: () => Promise<unknown>, message = "Saved") {
  try {
    await fn();
    await client.invalidateQueries();
    if (message) toast.success(message);
  } catch (e) {
    toast.error((e as Error).message);
  }
}
