// Sign-in by email code for the store site and the staff panel.
// Our own code (not Supabase's built-in email OTP) so every code allows 3 tries only, then dies.
//   { action: "mail_start", email, staff? }  -> mails a 6-digit code (staff: existing accounts only; never says whether one exists)
//   { action: "mail_verify", email, code }   -> { ok, token_hash } the page exchanges for a session with verifyOtp({ token_hash, type: "magiclink" })
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINS = new Set(["https://7lwanystore.com", "https://www.7lwanystore.com", "https://admin.7lwanystore.com"]);
const MAIL_KEY = Deno.env.get("RESEND_API_KEY") || "";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.has(o) ? o : "https://7lwanystore.com",
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

const HTML = (code: string) =>
  `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:440px;margin:0 auto;padding:28px 22px;background:#0b1626;color:#e8f1f8;border-radius:16px">` +
  `<h2 style="margin:0 0 10px;font-size:20px;color:#fff">كود الدخول لحسابك في 7lwany Store</h2>` +
  `<div style="font-size:34px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;border-radius:12px;background:#122238;color:#2ef2c2;direction:ltr">${code}</div>` +
  `<p style="margin:18px 0 0;font-size:13px;line-height:1.7;color:#8ea3b8">الكود صالح 5 دقايق، ويتجرّب 3 مرات بس. متديهوش لأي حد، حتى لو قال إنه من الدعم. لو مش انت اللي طلبته، تجاهل الرسالة وحسابك في أمان.</p></div>`;

async function send(to: string, code: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: "Bearer " + MAIL_KEY, "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ from: "7lwany Store <hlwany1s@7lwanystore.com>", to: [to], subject: `${code} كود الدخول لحسابك في 7lwany Store`, html: HTML(code) }),
  });
  if (!r.ok) throw new Error("resend " + r.status + " " + (await r.text()).slice(0, 200));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, { ok: false, error: "bad_request" }, 405);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
  let body: any = {};
  try { body = await req.json(); } catch (_e) { body = {}; }
  const email = String(body?.email ?? "").slice(0, 254);

  if (body?.action === "mail_start") {
    if (!MAIL_KEY) return json(req, { ok: false, error: "unavailable" });
    const r = await admin.rpc("acct_email_login_start", { p_email: email, p_ip: ip, p_existing_only: !!body.staff });
    if (r.error) { console.error("start", r.error.message); return json(req, { ok: false, error: "unavailable" }); }
    if (!r.data?.ok) return json(req, { ok: false, error: r.data?.error || "unavailable" });
    if (r.data.send) {
      try { await send(r.data.email, r.data.code); } catch (e) { console.error("mail", String(e)); return json(req, { ok: false, error: "unavailable" }); }
    }
    return json(req, { ok: true });
  }

  if (body?.action === "mail_verify") {
    const r = await admin.rpc("acct_email_login_check", { p_email: email, p_code: String(body?.code ?? "").slice(0, 6) });
    if (r.error) { console.error("check", r.error.message); return json(req, { ok: false, error: "unavailable" }); }
    if (!r.data?.ok) return json(req, { ok: false, error: r.data?.error || "wrong", left: r.data?.left });
    const em = r.data.email as string;
    let link = await admin.auth.admin.generateLink({ type: "magiclink", email: em });
    if (link.error && !body.staff) {
      // first sign-in: open the account (the database refuses mail providers we don't accept)
      const made = await admin.auth.admin.createUser({ email: em, email_confirm: true });
      if (made.error) { console.error("create", made.error.message); return json(req, { ok: false, error: "unavailable" }); }
      link = await admin.auth.admin.generateLink({ type: "magiclink", email: em });
    }
    const hash = link.data?.properties?.hashed_token;
    if (link.error || !hash) { console.error("link", link.error?.message || "no token"); return json(req, { ok: false, error: body.staff ? "wrong" : "unavailable" }); }
    return json(req, { ok: true, token_hash: hash });
  }
  return json(req, { ok: false, error: "bad_request" }, 400);
});
