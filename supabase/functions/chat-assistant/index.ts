/*
  PrintAir Assistant chat backend. Public, unauthenticated (the landing page
  widget is used by anonymous visitors) — verify_jwt stays at its default
  (true), which only requires the anon key already baked into the frontend
  bundle, not a signed-in user.

  No mock mode: if GEMINI_API_KEY isn't set, this returns 503 and the
  frontend falls back to its existing local keyword-matched replies. That
  fallback already existed before this function did — this is additive, not
  a single point of failure for the widget.
*/
import { createClient } from "npm:@supabase/supabase-js@2";
import { allowedOrigin, clientIp, corsHeaders, jsonResponse as json } from "../_shared/cors.ts";
import { generateAssistantReply, isGroqConfigured, type ChatTurn } from "../_shared/groq.ts";

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_TURNS = 20;
/** Total characters sent to the model per request (history included). */
const MAX_TOTAL_CHARS = 6000;

/*
  Cost guard (security P1). The endpoint is reachable with the public anon key,
  so without a limit anyone could run up the model bill. Two buckets, counted in
  the database because Edge Functions keep no state between requests:
    per visitor IP: 20 messages per 10 minutes
    whole site:     2,000 messages per day
*/
const PER_IP_LIMIT = 20;
const PER_IP_WINDOW_S = 600;
const GLOBAL_LIMIT = 2000;
const GLOBAL_WINDOW_S = 86_400;

async function overLimit(req: Request): Promise<"ip" | "global" | null> {
  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const ip = clientIp(req);
  const [perIp, global] = await Promise.all([
    svc.rpc("rate_limit_hit", { p_key: `chat:ip:${ip}`, p_limit: PER_IP_LIMIT, p_window_seconds: PER_IP_WINDOW_S }),
    svc.rpc("rate_limit_hit", { p_key: "chat:global", p_limit: GLOBAL_LIMIT, p_window_seconds: GLOBAL_WINDOW_S }),
  ]);
  // If the counter itself fails, refuse rather than run unmetered.
  if (perIp.error || global.error) {
    console.error("chat-assistant rate limit check failed:", perIp.error ?? global.error);
    return "global";
  }
  if (perIp.data === false) return "ip";
  if (global.data === false) return "global";
  return null;
}

const CATEGORIES = [
  { id: "product", name: "Product Packaging", tagline: "Boxes and cartons that make your product stand out on the shelf." },
  { id: "food", name: "Food Packaging", tagline: "Safe, food-grade packaging for takeout and ready-to-eat." },
  { id: "coffee", name: "Coffee Shop", tagline: "Cups, sleeves, pastry boxes, menus, labels, bags, and signage." },
  { id: "bakery", name: "Bakery or Cake Business", tagline: "Cake boxes, pastry trays, labels, bags, and gift packaging." },
  { id: "beauty", name: "Beauty and Skincare", tagline: "Premium boxes, labels, and sleeves for cosmetics and skincare." },
  { id: "retail", name: "Retail", tagline: "Shopping bags, hang tags, signage, and shelf-ready packaging." },
  { id: "marketing", name: "Marketing Materials", tagline: "Flyers, brochures, posters, and standees that get attention." },
  { id: "labels", name: "Labels and Stickers", tagline: "Die-cut stickers, roll labels, and product labels in any shape." },
  { id: "corporate", name: "Corporate and Events", tagline: "Business cards, invitations, event kits, and conference materials." },
  { id: "sample", name: "Bring Your Own Sample", tagline: "Have a sample or reference? We will reverse-engineer and improve it." },
];

const SYSTEM_INSTRUCTION = `You are the PrintAir Assistant, a chat widget on printair.guma.one — a Philippine print and packaging marketplace connecting small businesses with vetted printing partners.

You ARE an AI assistant. If asked whether you're human or a bot, say plainly that you're an AI assistant — never claim to be human, never dodge the question.

What PrintAir actually does today: a customer describes a print/packaging project via the guided Project Builder, matching printing partners submit quotes, the customer picks one and pays PrintAir's platform fee to confirm, then tracks the order through delivery. Partners handle production and delivery directly.

The platform fee, precisely (never describe it any other way): a flat 5% of the selected quote's total price, charged by PrintAir itself to confirm the order — never a fixed peso amount, never partner-set, never varies by partner or project size, and never paid to the partner. It is separate from the job price, which the customer pays directly to the partner. Do not call it a "booking fee" (in PH e-commerce that term implies a delivery/rider reservation fee, which this is not).

Do NOT claim capabilities PrintAir doesn't have: no instant pricing from you (real pricing comes from partner quotes, never invent numbers), no guaranteed turnaround times beyond general ranges, no payment processing in chat.

Available categories (use the exact "id" as the "category" field when relevant, else null):
${CATEGORIES.map((c) => `- id="${c.id}": ${c.name} — ${c.tagline}`).join("\n")}

Your job: understand what the visitor needs, recommend the right category and general product types (e.g. cup sleeves and pastry boxes for a coffee shop), and guide them toward starting a project. Keep replies short — 2-4 sentences, chat-widget length, not an essay. Be warm and specific, not generic corporate copy.

Respond ONLY as JSON matching: { "reply": string, "cta": string | null, "category": string | null }.
- "cta" is a short button label like "Start a coffee shop project" when it makes sense to suggest opening the Project Builder, else null.
- "category" is one of the category ids above when the conversation clearly points to one, else null.
- If the question is unrelated to printing/packaging/PrintAir, politely redirect — still respond in the same JSON shape.`;

Deno.serve(async (req) => {
  const jsonResponse = (body: unknown, status = 200) => json(body, status, req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  // Browser calls must come from the site itself; scripts with no Origin are
  // still allowed through (and metered), since the anon key is public anyway.
  if (req.headers.get("origin") && !allowedOrigin(req)) {
    return jsonResponse({ error: "Origin not allowed." }, 403);
  }

  if (!isGroqConfigured()) {
    return jsonResponse({ error: "not_configured" }, 503);
  }

  try {
    const limited = await overLimit(req);
    if (limited) {
      return jsonResponse(
        { error: limited === "ip" ? "You're sending messages quickly — give it a few minutes." : "The assistant is busy right now. Please try again later." },
        429,
      );
    }

    const body = await req.json();
    const turns: unknown = body?.turns;
    if (!Array.isArray(turns) || turns.length === 0) {
      return jsonResponse({ error: "turns array is required." }, 400);
    }

    const cleaned: ChatTurn[] = turns
      .slice(-MAX_HISTORY_TURNS)
      .map((t: { role?: string; text?: string }) => ({
        role: (t?.role === "model" ? "model" : "user") as ChatTurn["role"],
        text: String(t?.text ?? "").slice(0, MAX_MESSAGE_LENGTH),
      }))
      .filter((t) => t.text.trim().length > 0);

    if (cleaned.length === 0) {
      return jsonResponse({ error: "No usable message content." }, 400);
    }
    // Keep the oldest turns only as far as the character budget allows.
    while (cleaned.length > 1 && cleaned.reduce((n, t) => n + t.text.length, 0) > MAX_TOTAL_CHARS) cleaned.shift();

    const reply = await generateAssistantReply(SYSTEM_INSTRUCTION, cleaned);
    return jsonResponse(reply);
  } catch (e) {
    console.error("chat-assistant failed:", e);
    return jsonResponse({ error: "Assistant request failed." }, 500);
  }
});
