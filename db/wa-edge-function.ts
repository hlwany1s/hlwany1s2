// WhatsApp Cloud API bridge for number 931.
//  - GET  : Meta webhook verification (hub.verify_token must match WA_VERIFY_TOKEN).
//  - POST with X-Hub-Signature-256 : events from Meta. The signature is checked against WA_APP_SECRET
//    over the raw body; anything unsigned or wrong is dropped. Customer pictures are downloaded and
//    redrawn from pixels into a fresh JPEG (same rule as proof-clean) — nothing else from them is kept.
//  - POST with a staff session (Authorization: Bearer <user jwt>) : send a reply. Staff is checked by
//    calling adm_me with the caller's own token; the Meta token never leaves this function.
import { decode, Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { Animation as Ani4, Image as Img4 } from 'jsr:@matmen/imagescript@^4';

const SB = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const WA_TOKEN = Deno.env.get('WA_TOKEN') ?? '';
const PHONE_ID = Deno.env.get('WA_PHONE_ID') ?? '';
const APP_SECRET = Deno.env.get('WA_APP_SECRET') ?? '';
const VERIFY = Deno.env.get('WA_VERIFY_TOKEN') ?? '';
const GROQ = Deno.env.get('GROQ_API_KEY') ?? '';
const G = 'https://graph.facebook.com/v27.0';
const ORIGINS = ['https://admin.7lwanystore.com'];

const cors = (req: Request) => {
  const o = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
};
const json = (req: Request, b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors(req), 'Content-Type': 'application/json' } });

const rpc = async (fn: string, args: unknown, token = SERVICE) => {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: token === SERVICE ? SERVICE : ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  return r.ok ? r.json().catch(() => null) : null;
};

function toB64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
async function redraw(bytes: Uint8Array, max = 1400): Promise<string | null> {
  try {
    let img = await decode(bytes);
    if (!(img instanceof Image)) return null;
    if (img.width < 20 || img.height < 20) return null;
    const big = Math.max(img.width, img.height);
    if (big > max) img = img.resize(Math.round(img.width * max / big), Math.round(img.height * max / big));
    return 'data:image/jpeg;base64,' + toB64(await img.encodeJPEG(80));
  } catch { return null; }
}


// Stickers (WebP, often animated): every frame is redrawn from its pixels into a brand-new WebP,
// so animated stickers keep moving while nothing hidden in the original file survives.
async function redrawSticker(bytes: Uint8Array): Promise<string | null> {
  try {
    if (bytes.length > 1_000_000) return null;
    const a: any = await (Ani4 as any).decode(bytes, { maxPixels: 512 * 512 * 150 });
    if (!a || a.width < 16 || a.height < 16 || a.width > 1024 || a.height > 1024) return null;
    let out: Uint8Array;
    if (a.length > 1) {
      out = await a.encodeWebP();
      if (out.length > 500_000) out = await a.encodeWebP({ quality: 70 });
    } else {
      const im: any = await (Img4 as any).decode(bytes, { maxPixels: 1024 * 1024 });
      out = await im.encodeWebP();
      if (out.length > 100_000) out = await im.encodeWebP({ quality: 80 });
    }
    return 'data:image/webp;base64,' + toB64(out);
  } catch { return null; }
}
// Voice notes / audio: only real audio files pass (checked by their first bytes), nothing else is kept.
function audioType(b: Uint8Array): string | null {
  const s = (o: number, t: string) => [...t].every((c, i) => b[o + i] === c.charCodeAt(0));
  if (b.length < 64 || b.length > 6_000_000) return null;
  if (s(0, 'OggS')) return 'ogg';
  if (s(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'mpeg';
  if (s(4, 'ftyp')) return 'mp4';
  return null;
}
async function transcribe(bytes: Uint8Array, kind: string): Promise<string | null> {
  if (!GROQ) return null;
  try {
    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type: 'audio/' + kind }), 'voice.' + (kind === 'mpeg' ? 'mp3' : kind === 'mp4' ? 'm4a' : 'ogg'));
    fd.append('model', 'whisper-large-v3');
    fd.append('language', 'ar');
    fd.append('response_format', 'json');
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${GROQ}` }, body: fd });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    const t = String(j?.text ?? '').trim();
    return t ? t.slice(0, 4000) : null;
  } catch { return null; }
}

async function hmacOk(raw: string, sig: string | null) {
  if (!APP_SECRET || !sig || !sig.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(APP_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const got = sig.slice(7);
  if (got.length !== hex.length) return false;
  let d = 0; for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}

async function fetchMedia(id: string): Promise<Uint8Array | null> {
  try {
    const m = await fetch(`${G}/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } }).then((r) => r.json());
    if (!m?.url || (m.file_size && m.file_size > 8_000_000)) return null;
    const r = await fetch(m.url, { headers: { Authorization: `Bearer ${WA_TOKEN}` } });
    if (!r.ok) return null;
    return new Uint8Array(await r.arrayBuffer());
  } catch { return null; }
}

const LABEL: Record<string, string> = {
  audio: '[رسالة صوتية]', video: '[فيديو]', document: '[ملف]', sticker: '[ملصق]', location: '[موقع]',
  contacts: '[جهة اتصال]', reaction: '[تفاعل]', unsupported: '[رسالة غير مدعومة]',
};

async function onEvent(body: any) {
  for (const e of body?.entry ?? []) for (const ch of e?.changes ?? []) {
    const v = ch?.value; if (!v) continue;
    if (PHONE_ID && v?.metadata?.phone_number_id && v.metadata.phone_number_id !== PHONE_ID) continue;
    const names: Record<string, string> = {};
    for (const c of v.contacts ?? []) if (c?.wa_id) names[c.wa_id] = c?.profile?.name ?? '';
    for (const m of v.messages ?? []) {
      const from = String(m?.from ?? '');
      let kind = String(m?.type ?? 'text'), text: string | null = null, image: string | null = null, audio: string | null = null;
      let voice: { bytes: Uint8Array; t: string } | null = null;
      if (kind === 'text') text = m.text?.body ?? null;
      else if (kind === 'button') text = m.button?.text ?? null;
      else if (kind === 'interactive') text = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '[رد]';
      else if (kind === 'image') {
        const bytes = m.image?.id ? await fetchMedia(m.image.id) : null;
        image = bytes ? await redraw(bytes) : null;
        text = m.image?.caption ?? (image ? null : '[صورة مااتفتحتش]');
      } else if (kind === 'sticker') {
        const bytes = m.sticker?.id ? await fetchMedia(m.sticker.id) : null;
        image = bytes ? await redrawSticker(bytes) : null;
        text = image ? null : '[ملصق]';
      } else if (kind === 'audio') {
        const bytes = m.audio?.id ? await fetchMedia(m.audio.id) : null;
        const t = bytes ? audioType(bytes) : null;
        audio = t && bytes ? `data:audio/${t};base64,` + toB64(bytes) : null;
        text = audio ? null : '[رسالة صوتية مااتفتحتش]';
        if (audio && bytes) voice = { bytes, t };
      } else if (kind === 'location') text = `[موقع] ${m.location?.latitude},${m.location?.longitude}`;
      else text = LABEL[kind] ?? `[${kind}]`;
      const ts = m?.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : null;
      const ad = m?.referral?.source_id ? String(m.referral.source_id) : null;
      const id = await rpc('wa_in', { p_wa_id: from, p_name: names[from] ?? null, p_kind: kind, p_body: text, p_image: image, p_wamid: m?.id ?? null, p_ts: ts, p_ad: ad, p_audio: audio });
      if (id && voice) { const v = voice; const job = transcribe(v.bytes, v.t).then((tx) => tx ? rpc('wa_transcript', { p_id: id, p_text: tx }) : null);
        const er = (globalThis as any).EdgeRuntime; if (er?.waitUntil) er.waitUntil(job); else await job; }
    }
    for (const s of v.statuses ?? []) {
      const err = s?.errors?.[0] ? `${s.errors[0].code ?? ''} ${s.errors[0].title ?? ''}`.trim() : null;
      await rpc('wa_status', { p_wamid: s?.id ?? '', p_status: s?.status ?? '', p_err: err });
    }
  }
}

async function graphSend(payload: unknown) {
  const r = await fetch(`${G}/${PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...(payload as object) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { err: `${j?.error?.code ?? r.status} ${j?.error?.message ?? ''}`.trim().slice(0, 300) };
  return { id: j?.messages?.[0]?.id as string };
}

async function uploadJpeg(dataUrl: string, mime = 'image/jpeg', name = 'image.jpg') {
  const b64 = dataUrl.split(',')[1];
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const fd = new FormData();
  fd.append('messaging_product', 'whatsapp');
  fd.append('type', mime);
  fd.append('file', new Blob([bytes], { type: mime }), name);
  const r = await fetch(`${G}/${PHONE_ID}/media`, { method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}` }, body: fd });
  const j = await r.json().catch(() => ({}));
  return r.ok ? (j?.id as string) : null;
}

async function onStaff(req: Request, token: string) {
  const me = await rpc('adm_me', {}, token);
  if (!me?.ok) return json(req, { ok: false, msg: 'مش مسموح' }, 403);
  if (!WA_TOKEN || !PHONE_ID) return json(req, { ok: false, msg: 'الرقم لسه مش متوصل' });
  let b: any; try { b = await req.json(); } catch { return json(req, { ok: false }, 400); }
  if (b?.action === 'pin') {   // owner only: change the number's two-step PIN (never stored anywhere)
    if (me.role !== 'owner') return json(req, { ok: false, msg: 'للمالك بس' }, 403);
    const pin = String(b?.pin ?? '');
    if (!/^[0-9]{6}$/.test(pin)) return json(req, { ok: false, msg: 'الرمز لازم يكون 6 أرقام' });
    const r = await fetch(`${G}/${PHONE_ID}`, { method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
    const j = await r.json().catch(() => ({}));
    await rpc('adm_note', { p_staff: me.email, p_action: 'wa_pin', p_target: '931', p_detail: null });
    return json(req, r.ok && j?.success ? { ok: true } : { ok: false, msg: j?.error?.message ?? 'متغيّرش' });
  }
  const to = String(b?.wa_id ?? '');
  if (!/^[0-9]{6,20}$/.test(to)) return json(req, { ok: false, msg: 'رقم غلط' });
  if (b?.action === 'text') {
    const text = String(b?.text ?? '').trim().slice(0, 4000);
    if (!text) return json(req, { ok: false, msg: 'اكتب الرسالة' });
    const r = await graphSend({ to, type: 'text', text: { body: text, preview_url: false } });
    await rpc('wa_out', { p_wa_id: to, p_kind: 'text', p_body: text, p_image: null, p_wamid: r.id ?? null, p_staff: me.name, p_err: r.err ?? null });
    return json(req, r.err ? { ok: false, msg: r.err } : { ok: true });
  }
  if (b?.action === 'image') {
    const src = String(b?.image ?? '');
    const m = /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(src);
    if (!m || src.length > 12_000_000) return json(req, { ok: false, msg: 'صورة مش صالحة' });
    const clean = await redraw(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)), 1600);
    if (!clean) return json(req, { ok: false, msg: 'صورة مش صالحة' });
    const caption = String(b?.caption ?? '').trim().slice(0, 1000) || undefined;
    const mid = await uploadJpeg(clean);
    const r = mid ? await graphSend({ to, type: 'image', image: { id: mid, caption } }) : { err: 'رفع الصورة فشل' } as any;
    await rpc('wa_out', { p_wa_id: to, p_kind: 'image', p_body: caption ?? null, p_image: clean, p_wamid: r.id ?? null, p_staff: me.name, p_err: r.err ?? null });
    return json(req, r.err ? { ok: false, msg: r.err } : { ok: true });
  }
  if (b?.action === 'sticker') {   // only stickers from our saved tray (already redrawn on our side)
    const id = Number(b?.sticker_id);
    if (!Number.isInteger(id) || id <= 0) return json(req, { ok: false, msg: 'ملصق غلط' });
    const w: string | null = await rpc('wa_sticker_get', { p_id: id });
    if (!w || !/^data:image\/webp;base64,/.test(w)) return json(req, { ok: false, msg: 'الملصق مش موجود' });
    const mid = await uploadJpeg(w, 'image/webp', 'sticker.webp');
    const r = mid ? await graphSend({ to, type: 'sticker', sticker: { id: mid } }) : { err: 'رفع الملصق فشل' } as any;
    await rpc('wa_out', { p_wa_id: to, p_kind: 'sticker', p_body: null, p_image: w, p_wamid: r.id ?? null, p_staff: me.name, p_err: r.err ?? null });
    return json(req, r.err ? { ok: false, msg: r.err } : { ok: true });
  }
  return json(req, { ok: false }, 400);
}


// Internal maintenance (register the number, read its status). Only callable with the store's vault secret.
async function onAdmin(req: Request, secret: string) {
  if (!(await rpc('wa_admin_ok', { p_secret: secret }))) return new Response('no', { status: 403 });
  let b: any; try { b = await req.json(); } catch { return new Response('bad', { status: 400 }); }
  const H = { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' };
  let r: Response;
  if (b?.action === 'register' && /^[0-9]{6}$/.test(String(b?.pin ?? '')))
    r = await fetch(`${G}/${PHONE_ID}/register`, { method: 'POST', headers: H, body: JSON.stringify({ messaging_product: 'whatsapp', pin: String(b.pin) }) });
  else if (b?.action === 'info')
    r = await fetch(`${G}/${PHONE_ID}?fields=display_phone_number,verified_name,status,code_verification_status,quality_rating,name_status,platform_type,throughput,messaging_limit_tier`, { headers: H });
  else if (b?.action === 'test' && /^[0-9]{6,20}$/.test(String(b?.to ?? '')))
    r = await fetch(`${G}/${PHONE_ID}/messages`, { method: 'POST', headers: H, body: JSON.stringify({ messaging_product: 'whatsapp', to: String(b.to), type: 'text', text: { body: String(b?.text ?? 'test').slice(0, 500) } }) });
  else if (b?.action === 'subs' && /^[0-9]{6,20}$/.test(String(b?.waba ?? '')))
    r = await fetch(`${G}/${b.waba}/subscribed_apps`, { method: b?.set ? 'POST' : 'GET', headers: H });
  else if (b?.action === 'scopes')
    r = await fetch(`${G}/debug_token?input_token=${WA_TOKEN}`, { headers: { Authorization: `Bearer ${WA_TOKEN}` } }).then(async (x) => {
      const j = await x.json().catch(() => ({}));   // only the granted scopes/targets go back, never the token itself
      return new Response(JSON.stringify({ scopes: j?.data?.granular_scopes ?? null, app: j?.data?.app_id ?? null, valid: j?.data?.is_valid ?? null, err: j?.error?.message ?? null }), { status: x.status });
    });
  else return new Response('bad', { status: 400 });
  return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
  if (req.method === 'GET') {
    const u = new URL(req.url);
    if (VERIFY && u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === VERIFY)
      return new Response(u.searchParams.get('hub.challenge') ?? '', { status: 200 });
    return new Response('forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('no', { status: 405 });
  const adm = req.headers.get('x-wa-admin');
  if (adm) return onAdmin(req, adm);
  const sig = req.headers.get('x-hub-signature-256');
  if (sig) {
    const raw = await req.text();
    if (raw.length > 2_000_000 || !(await hmacOk(raw, sig))) return new Response('bad signature', { status: 401 });
    try { await onEvent(JSON.parse(raw)); } catch (_) { /* never make Meta retry forever */ }
    return new Response('ok');
  }
  const auth = req.headers.get('authorization') ?? '';
  const tok = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!tok || tok === ANON) return json(req, { ok: false }, 401);
  return onStaff(req, tok);
});
