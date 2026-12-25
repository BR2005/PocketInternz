// Optional same-origin proxy for Pages projects without a custom domain.
export async function onRequest({ request, env }) {
  if (!env.API_ORIGIN)
    return new Response("Set API_ORIGIN in Pages", { status: 503 });
  const target = new URL(env.API_ORIGIN);
  const source = new URL(request.url);
  if (
    target.protocol !== "https:" ||
    target.origin === source.origin ||
    !source.pathname.startsWith("/api/")
  )
    return new Response(null, { status: 400 });
  target.pathname = source.pathname;
  target.search = source.search;
  const headers = new Headers();
  for (const name of [
    "authorization",
    "content-type",
    "accept",
    "origin",
    "x-razorpay-signature",
    "x-razorpay-event-id",
  ]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  const cookie = request.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((x) => x.startsWith("refresh="));
  if (cookie) headers.set("cookie", cookie);
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) headers.set("x-forwarded-for", ip);
  return fetch(target, {
    headers,
    method: request.method,
    body: request.body,
    redirect: "manual",
  });
}
