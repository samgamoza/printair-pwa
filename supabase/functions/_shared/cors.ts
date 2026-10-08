/*
  CORS for the browser-facing functions (create-booking-checkout, chat-assistant).
  The allowed origin is the site itself plus local dev hosts; anything else gets
  no CORS headers, so a third-party page cannot drive these endpoints from a
  visitor's browser. Server-to-server functions (webhook, dispatcher) never
  need CORS and should not import this.
*/
const DEV_ORIGINS = ["http://localhost:5173", "http://localhost:4173", "http://127.0.0.1:5173", "http://127.0.0.1:4173"];

export function allowedOrigin(req: Request): string | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const site = (Deno.env.get("SITE_URL") ?? "https://printair.guma.one").replace(/\/$/, "");
  if (origin === site || DEV_ORIGINS.includes(origin)) return origin;
  return null;
}

export function corsHeaders(req: Request): Record<string, string> {
  const origin = allowedOrigin(req);
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

/** @deprecated kept for the two server-to-server functions until they drop it; sends no CORS. */
export const CORS_HEADERS: Record<string, string> = {};

export function jsonResponse(body: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...(req ? corsHeaders(req) : {}), "Content-Type": "application/json" },
  });
}

/** The client IP as the Supabase gateway reports it (first hop of x-forwarded-for). */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for") ?? "";
  return xff.split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
}
