// EnquirySuite connector for Next.js (App Router), on Vercel or your own server.
//
// Save this file as app/api/lead/route.ts, set the environment variable ATZ_FORM_KEY,
// and point your form at /api/lead. No dependencies. The key stays on the server.
//
// Environment variables
//   ATZ_FORM_KEY              required  "<site_id>.<secret>" from the EnquirySuite app
//   ATZ_FORM_API              optional  the address of EnquirySuite
//   ATZ_FORM_ALLOWED_ORIGINS  optional  extra site addresses allowed to post, comma separated
//
// Special form fields: _form (name of the form), _next (page to show afterwards), _gotcha (hidden trap for bots).

const VERSION = "1.0.0";
const DEFAULT_API = "https://enquirysuite.com";
const MAX_BODY_BYTES = 4.4 * 1024 * 1024; // Vercel stops requests above 4.5 MB.
const MAX_FILES = 5;
const MAX_FILE_BYTES = 4 * 1024 * 1024; // All files of one form together.
const MAX_FIELDS = 60;
const MAX_LABEL = 120;
const MAX_VALUE = 10000;
const MAX_INGEST_BYTES = 250000; // The service accepts 256 KB.
const TIME_BUDGET_MS = 9000; // Short enough for every hosting plan.
const UPLOAD_BUDGET_MS = 5500;

const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const IGNORED_NAMES = new Set([
  "form-name",
  "bot-field",
  "g-recaptcha-response",
  "h-captcha-response",
  "cf-turnstile-response",
]);

type Ctx = { ip?: string; site?: { url?: string } } | undefined;
type Field = { label: string; value: string; type: string; name: string };
type Upstream = { status: number; data: any };

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function POST(req: Request): Promise<Response> {
  const ip = (req.headers.get("x-real-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "").trim();
  return entry(req, { ip });
}

const entry = async (req: Request, context?: Ctx): Promise<Response> => {
  const wantsJson = prefersJson(req);
  try {
    return await handle(req, context, wantsJson);
  } catch (e) {
    if (e instanceof HttpError) {
      return failure(wantsJson, e.status, e.code, e.message, e.status === 405 ? { allow: "POST" } : undefined);
    }
    // Never show internal details to the visitor. The log gets the error type only.
    console.error("EnquirySuite: unexpected error", e instanceof Error ? e.name : "unknown");
    return failure(wantsJson, 500, "server_error", "Sorry, something went wrong. Please try again.");
  }
};

async function handle(req: Request, context: Ctx, wantsJson: boolean): Promise<Response> {
  const started = Date.now();

  if (req.method !== "POST") {
    throw new HttpError(405, "method_not_allowed", "This address only accepts a form being sent.");
  }
  if (!sameSite(req, context)) {
    throw new HttpError(403, "forbidden", "This form can only be sent from our own website.");
  }

  const declared = Number(req.headers.get("content-length") || "0");
  if (declared > MAX_BODY_BYTES) {
    throw new HttpError(413, "too_large", "That is too large to send. Please attach smaller files.");
  }
  const body = await readLimited(req, MAX_BODY_BYTES);

  const entries = await parseBody(req, body);

  // Honeypot: a real person never fills this in. Whoever did is told all went well, and the message waits in Spam.
  const trapped = entries.some(([name, value]) => (name === "bot-field" || name === "_gotcha") && typeof value === "string" && value.trim() !== "");

  let formName = "";
  let next = "";
  for (const [name, value] of entries) {
    if (typeof value !== "string") continue;
    if ((name === "form-name" || name === "_form") && !formName) formName = cleanText(value, MAX_LABEL, false);
    if (name === "_next" && !next) next = value;
  }
  const redirectTo = safeNext(next);

  const fields = buildFields(entries);
  const files = trapped ? [] : entries.filter(([name, v]) => typeof v !== "string" && keepName(name) && (v as File).size > 0).map(([, v]) => v as File);
  if (fields.length === 0 && trapped) return success(wantsJson, redirectTo);
  if (fields.length === 0 && files.length === 0) {
    throw new HttpError(400, "invalid_input", "The form was empty. Please fill it in and send it again.");
  }

  // Configuration is read late so that bots and bad requests cost nothing upstream.
  const cfg = readConfig();
  if (!cfg) {
    console.error("EnquirySuite: ATZ_FORM_KEY is missing or not in the form <site_id>.<secret>, or ATZ_FORM_API is not an https address.");
    throw new HttpError(500, "server_error", "Sorry, this form is not set up yet. Please contact us another way.");
  }

  const { ids, skipped } = await uploadFiles(cfg, files, started + UPLOAD_BUDGET_MS);

  const payload = {
    id: crypto.randomUUID(),
    form: formName || "Website form",
    page_url: pageUrl(req),
    fields,
    files: ids,
    files_skipped: skipped,
    trap: trapped,
    visitor: (context && context.ip ? context.ip : "").slice(0, 64), // used only to slow down repeat senders, never stored
  };
  let raw = JSON.stringify(payload);
  while (byteLength(raw) > MAX_INGEST_BYTES && payload.fields.length > 0) {
    // Far too much text: shorten the longest answers first, then drop from the end.
    const longest = payload.fields.reduce((a, b) => (b.value.length > a.value.length ? b : a));
    if (longest.value.length > 2000) longest.value = longest.value.slice(0, 2000);
    else payload.fields.pop();
    raw = JSON.stringify(payload);
  }

  // Same id on the second try, so the service can never store the enquiry twice.
  let result = await signedPost(cfg, "/v1/ingest", raw, Math.max(1500, Math.min(8000, started + TIME_BUDGET_MS - Date.now())));
  const left = started + TIME_BUDGET_MS - Date.now();
  if ((result.status === 0 || result.status >= 500) && left > 2500) {
    result = await signedPost(cfg, "/v1/ingest", raw, left - 500);
  }

  if (result.status === 200 || result.status === 201) {
    // EnquirySuite looks inside each file, so it may refuse more of them.
    const lost = Math.max(skipped, Number(result.data?.files_skipped) || 0);
    return success(wantsJson, redirectTo, lost, files.length);
  }
  const code = result.data && result.data.error && typeof result.data.error.code === "string" ? result.data.error.code.slice(0, 40) : "";
  console.error(`EnquirySuite: enquiry was not accepted (status ${result.status}${code ? ", " + code.replace(/[^a-z_]/g, "") : ""}).`);
  throw new HttpError(502, "send_failed", "Sorry, we could not send your message just now. Please try again in a moment.");
}

/* ------------------------------------------------------------------ */
/* Request checks                                                      */
/* ------------------------------------------------------------------ */

function env(name: string): string {
  const g = globalThis as any;
  const fromNetlify = g.Netlify && g.Netlify.env && typeof g.Netlify.env.get === "function" ? g.Netlify.env.get(name) : undefined;
  const value = fromNetlify !== undefined && fromNetlify !== null ? fromNetlify : g.process && g.process.env ? g.process.env[name] : undefined;
  return typeof value === "string" ? value.trim() : "";
}

function hostOf(value: string | null | undefined): string {
  if (!value || value === "null") return "";
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:" ? u.host.toLowerCase() : "";
  } catch {
    return "";
  }
}

// A browser always sends Origin (or at least Referer) with a form POST.
// Only accept posts that come from this site's own pages.
function sameSite(req: Request, context: Ctx): boolean {
  const from = hostOf(req.headers.get("origin")) || hostOf(req.headers.get("referer"));
  // Some websites tell browsers to hide the address. Browsers still say whether the page was one of ours, and no page can fake that.
  if (!from) return (req.headers.get("sec-fetch-site") || "") === "same-origin";
  const allowed = new Set<string>();
  const add = (v: string | null | undefined) => {
    const h = hostOf(v);
    if (h) allowed.add(h);
  };
  add(req.url);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) add("https://" + host);
  add(context && context.site ? context.site.url : "");
  add(env("URL"));
  add(env("DEPLOY_PRIME_URL"));
  add(env("DEPLOY_URL"));
  for (const extra of env("ATZ_FORM_ALLOWED_ORIGINS").split(",")) {
    const v = extra.trim();
    if (v) add(v.includes("://") ? v : "https://" + v);
  }
  return allowed.has(from);
}

function prefersJson(req: Request): boolean {
  const type = (req.headers.get("content-type") || "").toLowerCase();
  const accept = (req.headers.get("accept") || "").toLowerCase();
  if (type.includes("application/json")) return true;
  if (accept.includes("text/html")) return false;
  return accept.includes("application/json") || (req.headers.get("x-requested-with") || "") !== "" || (req.headers.get("sec-fetch-mode") || "") === "cors";
}

async function readLimited(req: Request, limit: number): Promise<Uint8Array> {
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      throw new HttpError(413, "too_large", "That is too large to send. Please attach smaller files.");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

async function parseBody(req: Request, body: Uint8Array): Promise<Array<[string, string | File]>> {
  const type = (req.headers.get("content-type") || "").toLowerCase();
  const entries: Array<[string, string | File]> = [];

  if (type.includes("application/json")) {
    let data: unknown;
    try {
      data = JSON.parse(new TextDecoder().decode(body));
    } catch {
      throw new HttpError(400, "invalid_input", "The form could not be read. Please try again.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new HttpError(400, "invalid_input", "The form could not be read. Please try again.");
    }
    for (const [name, value] of Object.entries(data as Record<string, unknown>)) {
      if (entries.length >= 500) break;
      const list = Array.isArray(value) ? value : [value];
      for (const item of list) {
        if (item === null || item === undefined || item === false) continue;
        if (typeof item === "string") entries.push([name, item]);
        else if (typeof item === "number" || typeof item === "bigint") entries.push([name, String(item)]);
        else if (item === true) entries.push([name, "Yes"]);
        else if (typeof item === "object") entries.push([name, JSON.stringify(item)]);
      }
    }
    return entries;
  }

  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await new Response(body as unknown as BodyInit, { headers: { "content-type": req.headers.get("content-type") || "" } }).formData();
    } catch {
      throw new HttpError(400, "invalid_input", "The form could not be read. Please try again.");
    }
    for (const [name, value] of form.entries()) {
      if (entries.length >= 500) break;
      entries.push([name, value as string | File]);
    }
    return entries;
  }

  throw new HttpError(415, "invalid_input", "The form could not be read. Please try again.");
}

/* ------------------------------------------------------------------ */
/* Fields                                                              */
/* ------------------------------------------------------------------ */

function keepName(name: string): boolean {
  if (!name || name.startsWith("_") || IGNORED_NAMES.has(name.toLowerCase())) return false;
  return !/^(pass(word)?|passwd|pwd)([-_ ]?(confirm|again|2))?$/i.test(name);
}

function cleanText(value: string, max: number, multiline: boolean): string {
  let v = String(value).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  if (!multiline) v = v.replace(/\s+/g, " ");
  v = v.trim();
  const chars = Array.from(v);
  return chars.length > max ? chars.slice(0, max).join("") : v;
}

// "your-name" and "firstName" become "Your name" and "First name".
function prettify(name: string): string {
  const words = name
    .replace(/\[\s*\]$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[\[\]_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Field";
}

function guessType(name: string, value: string): string {
  const n = name.toLowerCase();
  if (/e-?mail/.test(n)) return "email";
  if (/phone|mobile|tel\b|^tel|whatsapp/.test(n)) return "tel";
  if (/message|comment|enquiry|inquiry|details|notes?$|description/.test(n) || value.includes("\n")) return "textarea";
  return "text";
}

// The questions as the visitor saw them, by the name of each box. form.js adds them.
function labelsOf(entries: Array<[string, string | File]>): Record<string, unknown> {
  try {
    const all = JSON.parse(String(entries.find(([name]) => name === "_labels")?.[1] ?? "null"));
    return all && typeof all === "object" ? all : {};
  } catch {
    return {};
  }
}

function buildFields(entries: Array<[string, string | File]>): Field[] {
  const asked = labelsOf(entries);
  const order: string[] = [];
  const values = new Map<string, string[]>();
  for (const [name, value] of entries) {
    if (typeof value !== "string" || !keepName(name)) continue;
    const text = cleanText(value, MAX_VALUE, true);
    if (text === "") continue;
    if (!values.has(name)) {
      if (order.length >= MAX_FIELDS) continue;
      order.push(name);
      values.set(name, []);
    }
    (values.get(name) as string[]).push(text);
  }
  return order.map((name) => {
    const value = cleanText((values.get(name) as string[]).join(", "), MAX_VALUE, true);
    return {
      label: cleanText((Object.hasOwn(asked, name) && typeof asked[name] === "string" && (asked[name] as string)) || prettify(name), MAX_LABEL, false),
      value,
      type: guessType(name, value),
      name: name.replace(/[^A-Za-z0-9_.\-\[\]]/g, "").slice(0, 120),
    };
  });
}

function pageUrl(req: Request): string {
  const referer = req.headers.get("referer") || "";
  if (hostOf(referer)) return referer.slice(0, 500);
  const origin = req.headers.get("origin") || "";
  return hostOf(origin) ? origin.slice(0, 500) : "";
}

// Only a plain path on this same site, never another website.
function safeNext(next: string): string {
  const fallback = ""; // no page chosen: a small thank-you page is shown
  const n = next.trim();
  if (!n || n.length > 500 || !n.startsWith("/") || n.startsWith("//") || /[\\\u0000-\u001F\u007F]/.test(n)) return fallback;
  try {
    const u = new URL(n, "https://same.site");
    // After normalising, "/.//evil.example" becomes "//evil.example", which a browser reads as another website.
    if (u.origin !== "https://same.site" || u.pathname.startsWith("//")) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------------ */
/* EnquirySuite service                                                    */
/* ------------------------------------------------------------------ */

type Config = { api: string; siteId: string; secret: string };

function allowedUrl(value: string): boolean {
  try {
    const u = new URL(value);
    if (u.username || u.password) return false;
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"); // local testing only
  } catch {
    return false;
  }
}

function readConfig(): Config | null {
  const key = env("ATZ_FORM_KEY");
  const dot = key.indexOf(".");
  if (dot < 1 || dot === key.length - 1) return null;
  const siteId = key.slice(0, dot);
  const secret = key.slice(dot + 1);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(siteId) || /\s/.test(secret)) return null;
  const api = (env("ATZ_FORM_API") || DEFAULT_API).replace(/\/+$/, "");
  if (!allowedUrl(api)) return null;
  return { api, siteId, secret };
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

async function sign(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Signed POST. Status 0 means the service could not be reached in time.
async function signedPost(cfg: Config, path: string, raw: string, timeoutMs: number): Promise<Upstream> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  try {
    const res = await fetch(cfg.api + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(Math.max(500, Math.floor(timeoutMs))),
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "user-agent": "ATZ-Form-Next/" + VERSION,
        "x-atz-site": cfg.siteId,
        "x-atz-timestamp": timestamp,
        "x-atz-signature": await sign(cfg.secret, timestamp + "." + raw),
      },
      body: raw,
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

function fileName(file: File): string {
  const base = (file.name || "file").split(/[\\/]/).pop() || "file";
  return cleanText(base, 200, false) || "file";
}

async function uploadOne(cfg: Config, file: File, deadline: number): Promise<string | null> {
  const name = fileName(file);
  const ext = name.includes(".") ? (name.split(".").pop() as string).toLowerCase() : "";
  const mime = FILE_TYPES[ext];
  if (!mime || file.size < 1 || file.size > MAX_FILE_BYTES) return null;

  let left = deadline - Date.now();
  if (left < 800) return null;
  const ticket = await signedPost(cfg, "/v1/ingest/upload", JSON.stringify({ name, mime, size: file.size }), left);
  if (ticket.status < 200 || ticket.status > 299 || !ticket.data) return null;

  const uploadId = typeof ticket.data.upload_id === "string" ? ticket.data.upload_id : "";
  const url = typeof ticket.data.url === "string" ? ticket.data.url : "";
  const method = typeof ticket.data.method === "string" ? ticket.data.method.toUpperCase() : "PUT";
  if (!uploadId || uploadId.length > 200 || !allowedUrl(url) || (method !== "PUT" && method !== "POST")) return null;

  const headers: Record<string, string> = {};
  if (ticket.data.headers && typeof ticket.data.headers === "object") {
    for (const [k, v] of Object.entries(ticket.data.headers as Record<string, unknown>)) {
      if (/^[A-Za-z0-9-]{1,64}$/.test(k) && (typeof v === "string" || typeof v === "number") && !/[\r\n]/.test(String(v))) headers[k] = String(v);
    }
  }

  left = deadline - Date.now();
  if (left < 500) return null;
  try {
    const put = await fetch(url, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(Math.floor(left)),
      headers,
      body: await file.arrayBuffer(),
    });
    return put.ok ? uploadId : null;
  } catch {
    return null;
  }
}

// Files go up side by side so they fit in the time a function is allowed.
// A file that is refused or fails is counted, and the enquiry is still sent.
async function uploadFiles(cfg: Config, files: File[], deadline: number): Promise<{ ids: string[]; skipped: number }> {
  if (files.length === 0) return { ids: [], skipped: 0 };
  let total = 0;
  const chosen = files.slice(0, MAX_FILES).filter((f) => (total += f.size) <= MAX_FILE_BYTES);
  const results = await Promise.all(chosen.map((f) => uploadOne(cfg, f, deadline).catch(() => null)));
  const ids = results.filter((id): id is string => typeof id === "string");
  return { ids, skipped: files.length - ids.length };
}

/* ------------------------------------------------------------------ */
/* Responses                                                           */
/* ------------------------------------------------------------------ */

const BASE_HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

function success(wantsJson: boolean, redirectTo: string, lost = 0, sent = 0): Response {
  if (wantsJson) {
    return new Response(JSON.stringify({ ok: true, ...(lost > 0 && { files_skipped: lost }) }), { status: 200, headers: { ...BASE_HEADERS, "content-type": "application/json" } });
  }
  if (!redirectTo || lost > 0) {
    const files = lost > 0 ? ` ${lost < sent ? "Some" : "Your"} files could not be included, so please send them another way.` : "";
    return new Response(page("Thank you", `Your message has been sent.${files}`, '<a href="/">Back to the website</a>'), { status: 200, headers: { ...BASE_HEADERS, "content-type": "text/html; charset=utf-8" } });
  }
  return new Response(null, { status: 303, headers: { ...BASE_HEADERS, location: redirectTo } });
}

function page(title: string, safeText: string, link: string): string {
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>` +
    "<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#F6F6F8;color:#111114;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;box-sizing:border-box}main{background:#fff;border:1px solid #E5E5EA;border-radius:16px;padding:28px;max-width:420px}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;color:#5F5F6B;line-height:1.5}a{display:inline-block;background:#111114;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:11px}</style></head>" +
    `<body><main><h1>${title}</h1><p>${safeText}</p>${link}</main></body></html>`
  );
}

function failure(wantsJson: boolean, status: number, code: string, message: string, extra?: Record<string, string>): Response {
  if (wantsJson) {
    return new Response(JSON.stringify({ ok: false, error: code, message }), {
      status,
      headers: { ...BASE_HEADERS, ...(extra || {}), "content-type": "application/json" },
    });
  }
  const safe = message.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const html = page("Message not sent", safe, '<a href="/" onclick="history.back();return false">Go back</a>');
  return new Response(html, { status, headers: { ...BASE_HEADERS, ...(extra || {}), "content-type": "text/html; charset=utf-8" } });
}
