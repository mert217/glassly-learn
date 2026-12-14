// Chit: Cloudflare Worker. Statik arayüzü ASSETS sunar; /api/* burada çalışır, veriler D1'de durur.
import { z } from "zod";
import { lessons, words, scenarios } from "../shared/course";
import { GUEST_LESSONS, GUEST_WORDS } from "../shared/guest";
import { canSpeakFromServer } from "../shared/tts";

type Env = { DB: D1Database; ASSETS: Fetcher; GLASSLY_URL?: string; AI?: { run: (model: string, input: unknown, opts?: unknown) => Promise<any> }; TTS_MODEL?: string; TTS_SPEAKER?: string };
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const digest = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const msg = (status: number, message: string) => json(status, { message });

let ready: Promise<unknown> | null = null;
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS learners (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT 'Öğrenci', level TEXT NOT NULL DEFAULT 'A1', goal INTEGER NOT NULL DEFAULT 15, placed INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS completions (id TEXT PRIMARY KEY, learner TEXT NOT NULL, lesson TEXT NOT NULL, score INTEGER NOT NULL, seconds INTEGER NOT NULL, day TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS completions_learner ON completions(learner)",
  "CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, learner TEXT NOT NULL, word TEXT NOT NULL, known INTEGER NOT NULL, reviewed INTEGER NOT NULL, next INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS reviews_learner ON reviews(learner)",
  "CREATE TABLE IF NOT EXISTS coach_pending (id TEXT PRIMARY KEY, code TEXT NOT NULL, verifier TEXT NOT NULL, until INTEGER NOT NULL, next INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS coach_link (id TEXT PRIMARY KEY, token TEXT NOT NULL, until INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS coach_wait (id TEXT PRIMARY KEY, until INTEGER NOT NULL)",
  // Giriş yapan cihaz -> Glassly hesabı eşlemesi. Cihaz çerezi ne olursa olsun veri hesaba yazılır.
  "CREATE TABLE IF NOT EXISTS aliases (device TEXT PRIMARY KEY, account TEXT NOT NULL)",
];
// Eski veritabanlarına "placed" (seviye testi yapıldı mı) sütunu bir kez eklenir.
// Zaten ilerleme kaydı olan öğrenciler teste zorlanmasın diye placed = 1 yapılır.
async function migrate(env: Env) {
  try {
    await env.DB.prepare("ALTER TABLE learners ADD COLUMN placed INTEGER NOT NULL DEFAULT 0").run();
    await env.DB.prepare("UPDATE learners SET placed = 1 WHERE id IN (SELECT learner FROM completions)").run();
  } catch { /* sütun zaten var */ }
}
const init = (env: Env) => (ready ||= env.DB.batch(SCHEMA.map(q => env.DB.prepare(q))).then(() => migrate(env)).catch(e => { ready = null; throw e; }));

async function identify(req: Request): Promise<{ id: string; cookie?: string }> {
  const v = req.headers.get("X-Visitor-Id");
  if (v && v.length <= 256) return { id: await digest(`visitor:${v}`) };
  const s = req.headers.get("X-Learner-Session");
  if (s && /^[0-9a-f-]{36}$/i.test(s)) return { id: await digest(`tab:${s}`) };
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)(?:chit_id|engly_id)=([0-9a-f-]{36})/i);
  if (m) return { id: await digest(`cookie:${m[1]}`) };
  const fresh = crypto.randomUUID();
  return { id: await digest(`cookie:${fresh}`), cookie: `chit_id=${fresh}; Path=/; Max-Age=63072000; HttpOnly; Secure; SameSite=Lax` };
}

async function profile(env: Env, id: string, device: string, loggedIn: boolean) {
  let [p, c, r] = await env.DB.batch([
    env.DB.prepare("SELECT id, name, level, goal, placed FROM learners WHERE id = ?").bind(id),
    env.DB.prepare("SELECT id, learner, lesson, score, seconds, day FROM completions WHERE learner = ? ORDER BY rowid").bind(id),
    env.DB.prepare("SELECT id, learner, word, known, reviewed, next FROM reviews WHERE learner = ?").bind(id),
  ]);
  if (!p.results.length) {
    await env.DB.prepare("INSERT OR IGNORE INTO learners (id) VALUES (?)").bind(id).run();
    p = await env.DB.prepare("SELECT id, name, level, goal, placed FROM learners WHERE id = ?").bind(id).all();
  }
  const completed = c.results as any[];
  const reviews = (r.results as any[]).map(x => ({ ...x, known: !!x.known }));
  const days = new Set(completed.map(x => x.day));
  let streak = 0; const now = new Date();
  if (!days.has(today())) now.setDate(now.getDate() - 1);
  while (days.has(now.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }))) { streak++; now.setDate(now.getDate() - 1); }
  const minutesToday = Math.floor(completed.filter(x => x.day === today()).reduce((a, x) => a + x.seconds, 0) / 60);
  const me = p.results[0] as any;
  return { ...me, placed: !!me.placed, completed, reviews, streak, minutesToday, loggedIn, progressScope: loggedIn && id !== device ? "account" : "browser" };
}

async function glassly(env: Env, path: string, body: unknown, token?: string) {
  const r = await fetch(`${env.GLASSLY_URL || "https://glassly.biz"}/auth/learn/${path}`, {
    method: "POST", redirect: "manual",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body), signal: AbortSignal.timeout(path === "coach" ? 48000 : 10000),
  });
  return { status: r.status, ok: r.ok, data: (await r.json().catch(() => ({}))) as any };
}

async function api(req: Request, env: Env, id: string, device: string, loggedIn: boolean, path: string): Promise<Response> {
  const body = req.method === "GET" ? null : await req.json().catch(() => null);
  const now = Date.now();
  if (path.startsWith("/api/coach")) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM coach_pending WHERE until <= ?").bind(now),
      env.DB.prepare("DELETE FROM coach_link WHERE until <= ?").bind(now),
      env.DB.prepare("DELETE FROM coach_wait WHERE until <= ?").bind(now),
    ]);
  }
  const link = () => env.DB.prepare("SELECT token, until FROM coach_link WHERE id = ?").bind(id).first<{ token: string; until: number }>();
  const pend = () => env.DB.prepare("SELECT code, verifier, until, next FROM coach_pending WHERE id = ?").bind(device).first<{ code: string; verifier: string; until: number; next: number }>();

  if (path === "/api/profile" && req.method === "GET") return json(200, await profile(env, id, device, loggedIn));
  if (path === "/api/profile" && req.method === "PATCH") {
    const p = z.object({ name: z.string().trim().min(1).max(40), level: z.enum(["A1", "A2", "B1", "B2"]), goal: z.union([z.literal(5), z.literal(15), z.literal(30)]), placed: z.boolean().optional() }).safeParse(body);
    if (!p.success) return msg(400, "Tercihlerini kontrol et.");
    await profile(env, id, device, loggedIn);
    await env.DB.prepare("UPDATE learners SET name = ?, level = ?, goal = ?, placed = CASE WHEN ? THEN 1 ELSE placed END WHERE id = ?").bind(p.data.name, p.data.level, p.data.goal, p.data.placed ? 1 : 0, id).run();
    return json(200, await profile(env, id, device, loggedIn));
  }
  const lm = path.match(/^\/api\/lessons\/([\w-]+)\/complete$/);
  if (lm && req.method === "POST") {
    const l = lessons.find(x => x.id === lm[1]);
    if (!l) return msg(404, "Ders bulunamadı.");
    const b = z.object({ answers: z.array(z.number().int().nonnegative()).length(l.questions.length), seconds: z.number().int().min(1).max(3600) }).safeParse(body);
    if (!b.success || b.data.answers.some((a, i) => a >= l.questions[i].options.length)) return msg(400, "Geçerli cevapları seç.");
    if (!loggedIn) {
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM completions WHERE learner = ? AND lesson <> ?").bind(id, l.id).first<{ n: number }>();
      if ((n?.n ?? 0) >= GUEST_LESSONS) return json(401, { code: "login_required", message: "Devam etmek için Glassly ile giriş yapmalısın." });
    }
    const score = Math.round(b.data.answers.filter((a, i) => a === l.questions[i].answer).length / l.questions.length * 100);
    await env.DB.prepare(`INSERT INTO completions (id, learner, lesson, score, seconds, day) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET score = MAX(score, excluded.score), seconds = excluded.seconds, day = excluded.day`)
      .bind(`${id}:${l.id}`, id, l.id, score, b.data.seconds, today()).run();
    return json(200, { score });
  }
  if (path === "/api/reviews" && req.method === "POST") {
    const b = z.object({ word: z.string(), known: z.boolean() }).safeParse(body);
    if (!b.success || !words.some(w => w.id === b.data.word)) return msg(400, "Kart bulunamadı.");
    if (!loggedIn) {
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM reviews WHERE learner = ? AND word <> ?").bind(id, b.data.word).first<{ n: number }>();
      if ((n?.n ?? 0) >= GUEST_WORDS) return json(401, { code: "login_required", message: "Devam etmek için Glassly ile giriş yapmalısın." });
    }
    const next = now + (b.data.known ? 864e5 : 3e5);
    await env.DB.prepare(`INSERT INTO reviews (id, learner, word, known, reviewed, next) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET known = excluded.known, reviewed = excluded.reviewed, next = excluded.next`)
      .bind(`${id}:${b.data.word}`, id, b.data.word, b.data.known ? 1 : 0, now, next).run();
    return json(200, await profile(env, id, device, loggedIn));
  }

  if (path === "/api/auth/logout" && req.method === "POST") {
    await env.DB.batch([env.DB.prepare("DELETE FROM aliases WHERE device = ?").bind(device), env.DB.prepare("DELETE FROM coach_pending WHERE id = ?").bind(device)]);
    return json(200, { ok: true });
  }
  if (path === "/api/coach/status" && req.method === "GET") {
    const p = await pend();
    return json(200, { connected: !!(await link()), pending: p ? { code: p.code, until: p.until } : null, dailyLimit: 10, minuteLimit: 2 });
  }
  if (path === "/api/coach/connect" && req.method === "POST") {
    if (await link()) return msg(409, "Glassly hesabın zaten bağlı.");
    const wait = await env.DB.prepare("SELECT until FROM coach_wait WHERE id = ?").bind(device).first();
    const load = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM coach_pending) + (SELECT COUNT(*) FROM coach_link) AS n").first<{ n: number }>();
    if (wait || (load?.n ?? 0) >= 5000) return msg(429, "Biraz bekleyip tekrar dene.");
    await env.DB.prepare("INSERT OR REPLACE INTO coach_wait (id, until) VALUES (?, ?)").bind(device, now + 8000).run();
    const verifier = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    try {
      const r = await glassly(env, "start", { proof: await digest(verifier) });
      if (!r.ok || !/^[A-F0-9]{12}$/.test(r.data.code)) return msg(r.status === 429 ? 429 : 503, "Glassly bağlantısı başlatılamadı. Biraz sonra tekrar dene.");
      const until = now + 300000;
      await env.DB.prepare("INSERT OR REPLACE INTO coach_pending (id, code, verifier, until, next) VALUES (?, ?, ?, ?, 0)").bind(device, r.data.code, verifier, until).run();
      return json(200, { code: r.data.code, until });
    } catch { return msg(503, "Glassly bağlantısı başlatılamadı. Biraz sonra tekrar dene."); }
  }
  if (path === "/api/coach/check" && req.method === "POST") {
    const p = await pend();
    if (!p) return json(200, { connected: !!(await link()), pending: false });
    if (p.next > now) return json(200, { connected: false, pending: true });
    await env.DB.prepare("UPDATE coach_pending SET next = ? WHERE id = ?").bind(now + 3500, device).run();
    try {
      const r = await glassly(env, "exchange", { code: p.code, verifier: p.verifier });
      if (r.status === 202) return json(200, { connected: false, pending: true });
      if (r.status === 404 || r.status === 409) { await env.DB.prepare("DELETE FROM coach_pending WHERE id = ?").bind(device).run(); return json(200, { connected: false, pending: false }); }
      if (!r.ok || typeof r.data.token !== "string" || !/^gly_learn_[a-f0-9]{64}$/.test(r.data.token) || !Number.isFinite(r.data.tokenExp)) return msg(503, "Bağlantı doğrulanamadı.");
      // Glassly kullanıcı kimliği verirse veri hesaba bağlanır ve her cihazda görünür.
      // Vermezse (eski Glassly sürümü) ilerleme bu cihazın kimliğinde kalır.
      const uid = [r.data.userId, r.data.user?.id, r.data.sub, r.data.accountId].find(v => (typeof v === "string" && v) || typeof v === "number");
      const account = uid !== undefined ? await digest(`glassly:${uid}`) : device;
      const q = (sql: string, ...a: unknown[]) => env.DB.prepare(sql).bind(...a);
      const stmts = [q("INSERT OR IGNORE INTO learners (id) VALUES (?)", account)];
      if (account !== device) stmts.push(
        // Misafirken yapılan çalışma hesaba taşınır; çakışmada iyi olan korunur.
        q("UPDATE learners SET name = (SELECT name FROM learners WHERE id = ?1), level = (SELECT level FROM learners WHERE id = ?1), goal = (SELECT goal FROM learners WHERE id = ?1), placed = 1 WHERE id = ?2 AND placed = 0 AND COALESCE((SELECT placed FROM learners WHERE id = ?1), 0) = 1", device, account),
        q("INSERT INTO completions (id, learner, lesson, score, seconds, day) SELECT ?1 || ':' || lesson, ?1, lesson, score, seconds, day FROM completions WHERE learner = ?2 ON CONFLICT(id) DO UPDATE SET score = MAX(completions.score, excluded.score)", account, device),
        q("INSERT INTO reviews (id, learner, word, known, reviewed, next) SELECT ?1 || ':' || word, ?1, word, known, reviewed, next FROM reviews WHERE learner = ?2 ON CONFLICT(id) DO UPDATE SET known = CASE WHEN excluded.reviewed > reviews.reviewed THEN excluded.known ELSE reviews.known END, next = CASE WHEN excluded.reviewed > reviews.reviewed THEN excluded.next ELSE reviews.next END, reviewed = MAX(reviews.reviewed, excluded.reviewed)", account, device),
        q("DELETE FROM completions WHERE learner = ?", device),
        q("DELETE FROM reviews WHERE learner = ?", device),
        q("DELETE FROM learners WHERE id = ?", device),
      );
      stmts.push(
        q("INSERT OR REPLACE INTO aliases (device, account) VALUES (?, ?)", device, account),
        q("INSERT OR REPLACE INTO coach_link (id, token, until) VALUES (?, ?, ?)", account, r.data.token, r.data.tokenExp),
        q("DELETE FROM coach_pending WHERE id = ?", device),
      );
      await env.DB.batch(stmts);
      return json(200, { connected: true, pending: false });
    } catch { return msg(503, "Bağlantı doğrulanamadı."); }
  }
  if (path === "/api/coach/disconnect" && req.method === "POST") {
    const l = await link();
    if (l) {
      try { const r = await glassly(env, "disconnect", {}, l.token); if (!r.ok && r.status !== 401) throw new Error("unavailable"); }
      catch { return msg(503, "Bağlantı kaldırılamadı. Tekrar dene."); }
    }
    await env.DB.batch([env.DB.prepare("DELETE FROM coach_link WHERE id = ?").bind(id), env.DB.prepare("DELETE FROM coach_pending WHERE id = ?").bind(device)]);
    return json(200, { ok: true });
  }
  if (path === "/api/coach" && req.method === "POST") {
    const l = await link();
    if (!l) return msg(401, "Önce Glassly hesabını bağla.");
    const b = z.object({ scenario: z.string(), messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1400) })).min(1).max(9) }).safeParse(body);
    if (!b.success || !scenarios.some(s => s.id === b.data.scenario) || b.data.messages.at(-1)?.role !== "user") return msg(400, "Geçerli bir pratik mesajı yaz.");
    try {
      const r = await glassly(env, "coach", b.data, l.token);
      if (r.status === 401) await env.DB.prepare("DELETE FROM coach_link WHERE id = ?").bind(id).run();
      if (!r.ok) return msg([400, 401, 429, 503].includes(r.status) ? r.status : 503, r.data.error?.message || "Glassly koçu şu an yanıt veremiyor.");
      return json(200, { content: r.data.content });
    } catch { return msg(503, "Glassly koçu şu an yanıt veremiyor. Biraz sonra tekrar dene."); }
  }
  return msg(404, "Bulunamadı.");
}


// Doğal İngilizce ses (Workers AI). Üretilen ses önbelleğe alınır: her metin için model en fazla bir kez çalışır.
async function tts(req: Request, env: Env, url: URL, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
  const text = (url.searchParams.get("t") || "").trim();
  if (!canSpeakFromServer(text)) return msg(404, "Bu metin seslendirilemez.");
  if (!env.AI) return msg(503, "Ses servisi yapılandırılmamış.");
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(url.toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    const out: any = await env.AI.run(env.TTS_MODEL || "@cf/deepgram/aura-2-en", { text, speaker: env.TTS_SPEAKER || "luna", encoding: "mp3" }, { returnRawResponse: true });
    const body = out instanceof Response ? out.body : out;
    if (!body) throw new Error("boş ses");
    const audio = await new Response(body).arrayBuffer();
    if (audio.byteLength < 200) throw new Error("ses çok kısa");
    const res = new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "public, max-age=31536000, immutable" } });
    ctx?.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    console.log("tts hata", (e as Error).message);
    return msg(503, "Ses şu an hazırlanamadı.");
  }
}

export default {
  async fetch(req: Request, env: Env, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (url.pathname === "/api/tts" && req.method === "GET") return tts(req, env, url, ctx);
    try {
      await init(env);
      const who = await identify(req);
      const alias = await env.DB.prepare("SELECT account FROM aliases WHERE device = ?").bind(who.id).first<{ account: string }>();
      const res = await api(req, env, alias?.account ?? who.id, who.id, !!alias, url.pathname.replace(/\/+$/, ""));
      if (who.cookie) res.headers.append("set-cookie", who.cookie);
      return res;
    } catch (e) {
      console.log("hata", (e as Error).message);
      return msg(500, "Sunucu hatası. Biraz sonra tekrar dene.");
    }
  },
};
