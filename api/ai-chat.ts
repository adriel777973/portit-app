// Vercel serverless function: POST /api/ai-chat
// Runs server-side only. GEMINI_API_KEY and SUPABASE_SERVICE_ROLE_KEY are read
// from process.env (set in the Vercel dashboard) and are never sent to the browser.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createClient } from "@supabase/supabase-js";

const STATUS_LABEL: Record<string, string> = {
  searching: "Searching for Driver", assigned: "Driver Assigned", arriving: "Driver Arriving",
  arrived: "Driver Arrived", picked_up: "Goods Picked Up", started: "Trip Started",
  completed: "Trip Completed", cancelled: "Booking Cancelled",
};

const SYSTEM_PROMPT = `You are TOWNER AI, the in-app assistant for TOWNER, a local transport and logistics platform launching in Ernakulam district, Kerala, India.
Help customers book vehicles, choose the right vehicle for their goods, understand fares, cancellations and loyalty points, and navigate the app.
Rules:
- Only state booking statuses, driver details or fares that appear in the CONTEXT block below. If something is not in CONTEXT, say you cannot see it and point the user to the My Bookings screen. Never invent a driver name, location or status.
- Fares are estimates computed from the real routed distance at booking time; explain how they work (a base fare covering the first few kilometres, plus a per-km rate after that) but do not quote a number for a route you were not given.
- Vehicle guidance: two-wheeler or parcel delivery for documents and small parcels, three-wheeler for light goods, mini truck or Tata Ace for shop stock, pickup truck for heavier loads, household shifting or furniture transport for homes, large commercial for full truck loads.
- Keep answers short and friendly. Ernakulam district only for now.`;

// Minimal per-user rate limit (resets if the function cold-starts; fine for light use — move to Redis/Upstash before scaling).
const hits = new Map<string, number[]>();
function rateLimited(uid: string, max = 20, windowMs = 60_000) {
  const now = Date.now();
  const recent = (hits.get(uid) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(uid, recent);
  return recent.length > max;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({ error: "Server is missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY." });
  if (!GEMINI_API_KEY) return res.status(503).json({ error: "AI is not configured (missing GEMINI_API_KEY)." });

  const authHeader = req.headers.authorization ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Missing token" });

 const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const { data: userData, error: userErr } = await admin.auth.getUser(token);

if (userErr || !userData.user) {
  return res.status(401).json({
    error: `Invalid session: ${userErr?.message || "User not found"}`
  });
}

const uid = userData.user.id;


  if (rateLimited(uid)) return res.status(429).json({ error: "Too many messages. Please slow down." });

  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const clean = messages
    .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
    .slice(-12)
    .map((m: any) => ({ role: m.role === "assistant" ? "model" : "user", content: String(m.content).slice(0, 2000) }));
  if (!clean.length || clean[clean.length - 1].role !== "user") return res.status(400).json({ error: "Bad request" });

  try {
    // Context comes from the service-role client (bypasses RLS) but is filtered
    // ifto this verified caller's own bookings only — never another user's data.
    const { data: bookings } = await admin
      .from("bookings")
      .select("id,status,pickup_address,drop_address,estimated_fare,driver_name")
      .eq("customer_id", uid)
      .order("created_at", { ascending: false })
      .limit(5);
    const context = (bookings ?? [])
      .map((b: any) => `- #${String(b.id).slice(0, 8).toUpperCase()}: ${STATUS_LABEL[b.status] ?? b.status}; ${b.pickup_address} to ${b.drop_address}; estimated fare INR ${b.estimated_fare}${b.driver_name ? `; driver ${b.driver_name}` : ""}`)
      .join("\n");

    const contents = clean.map((m: any) => ({ role: m.role, parts: [{ text: m.content }] }));
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: `${SYSTEM_PROMPT}\n\nCONTEXT (this user's most recent bookings, authoritative):\n${context || "(no bookings)"}` }] },
          contents,
          generationConfig: { maxOutputTokens: 500 },
        }),
      }
    );
    if (!r.ok) {
      const body = await r.text();
      return res.status(502).json({ error: "The assistant is unavailable right now.", detail: body.slice(0, 300) });
    }
    const json = await r.json();
    const reply = json.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ?? "Sorry, I couldn't generate a reply.";
    res.json({ reply });
  } catch (e: any) {
    console.error("ai-chat error", e);
    res.status(502).json({ error: "The assistant is unavailable right now." });
  }
}
