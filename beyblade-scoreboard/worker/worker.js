// 陀螺對戰計分表：Cloudflare Worker 後端（資料存在 D1）
//
// 部署：見 beyblade-scoreboard/README.md「部署共用伺服器」
// 需要的綁定：
//   DB               D1 資料庫（必填）
// 可選的環境變數：
//   PASSCODE         通關密碼。有設的話，沒輸入密碼的人不能讀寫
//   ALLOWED_ORIGINS  允許呼叫這個 API 的網站，逗號分隔，例如 https://igs-yichonezhu.github.io
//                    不設 = 任何網站都可以
//
// API：
//   GET    /api/state?paths=boardIndex,boards/<id>&rev=<n>   讀取資料（rev 沒變就只回 {same:true}）
//   POST   /api/patch   {path, body:{子路徑: 值}}               多路徑寫入，值為 null 代表刪除
//   PUT    /api/blob/photoData/<board>/<photo>                  上傳照片（原始位元組）
//   GET    /api/blob/photoData/<board>/<photo>                  下載照片
//   DELETE /api/blob/photoData/<board>[/<photo>]                刪除照片（可整張賽表一起刪）

const CHUNK = 1_000_000;              // D1 單一欄位上限約 2MB，照片切塊存
const MAX_BLOB = 8 * 1024 * 1024;
const MAX_PATCH = 256 * 1024;
const SEG = /^[A-Za-z0-9_-]{1,64}$/;

let schemaReady = false;
async function ensureSchema(DB) {
  if (schemaReady) return;
  await DB.batch([
    DB.prepare("CREATE TABLE IF NOT EXISTS nodes (path TEXT PRIMARY KEY, value TEXT NOT NULL, seq INTEGER NOT NULL)"),
    DB.prepare("CREATE INDEX IF NOT EXISTS nodes_seq ON nodes(seq)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL)"),
    DB.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('rev', 0)"),
    DB.prepare("CREATE TABLE IF NOT EXISTS blobs (path TEXT NOT NULL, idx INTEGER NOT NULL, type TEXT, data BLOB, PRIMARY KEY (path, idx))"),
  ]);
  schemaReady = true;
}

const split = (p) => String(p ?? "").split("/").filter(Boolean);
function checkPath(segs, roots) {
  if (!segs.length || segs.length > 8 || !roots.includes(segs[0]) || !segs.every((s) => SEG.test(s))) {
    throw httpError(400, "路徑不合法：" + segs.join("/"));
  }
  return segs.join("/");
}
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
const ancestorsOf = (segs) => segs.slice(0, -1).map((_, i) => segs.slice(0, i + 1).join("/"));
// 子孫路徑範圍：'/' 是 0x2F、'0' 是 0x30，所以 "x/..." 都落在 ("x/", "x0") 之間
const DESC = "(path > ?1 || '/' AND path < ?1 || '0')";

function setAt(root, segs, val) {
  if (!segs.length) return val;
  if (typeof root !== "object" || root === null) root = {};
  let o = root;
  for (let i = 0; i < segs.length - 1; i++) {
    if (typeof o[segs[i]] !== "object" || o[segs[i]] === null) o[segs[i]] = {};
    o = o[segs[i]];
  }
  const k = segs[segs.length - 1];
  if (val == null) delete o[k]; else o[k] = val;
  return root;
}
const getAt = (o, segs) => segs.reduce((a, k) => (a == null ? undefined : a[k]), o);

async function readTree(DB, path) {
  const segs = split(path);
  const { results } = await DB.prepare(
    `SELECT path, value FROM nodes WHERE path = ?1 OR ${DESC} OR path IN (SELECT value FROM json_each(?2)) ORDER BY seq, length(path)`
  ).bind(path, JSON.stringify(ancestorsOf(segs))).all();
  let tree = null;
  for (const r of results) {
    const rs = split(r.path), v = JSON.parse(r.value);
    if (rs.length <= segs.length) tree = getAt(v, segs.slice(rs.length)) ?? null;   // 祖先或自己：整個取代
    else tree = setAt(tree, rs.slice(segs.length), v);                             // 子孫：合併進去
  }
  return tree;
}

async function getRev(DB) {
  const r = await DB.prepare("SELECT v FROM meta WHERE k = 'rev'").first();
  return r ? r.v : 0;
}

async function handle(req, env) {
  const DB = env.DB;
  if (!DB) throw httpError(500, "Worker 沒有綁定 D1 資料庫（變數名稱要叫 DB）");
  await ensureSchema(DB);
  const url = new URL(req.url);
  const p = url.pathname;

  if (p === "/" || p === "/api") return { ok: true, name: "beyblade-scoreboard-api", rev: await getRev(DB) };

  if (p === "/api/state" && req.method === "GET") {
    const paths = (url.searchParams.get("paths") || "").split(",").filter(Boolean);
    if (paths.length > 5) throw httpError(400, "一次最多讀 5 個路徑");
    const rev = await getRev(DB);
    if (url.searchParams.get("rev") === String(rev)) return { rev, same: true };
    const data = {};
    for (const path of paths) data[path] = await readTree(DB, checkPath(split(path), ["boardIndex", "boards"]));
    return { rev, data };
  }

  if (p === "/api/patch" && req.method === "POST") {
    const text = await req.text();
    if (text.length > MAX_PATCH) throw httpError(413, "資料太大");
    const { path, body } = JSON.parse(text);
    if (!body || typeof body !== "object") throw httpError(400, "缺少 body");
    const stmts = [DB.prepare("UPDATE meta SET v = v + 1 WHERE k = 'rev'")];
    const SEQ = "(SELECT v FROM meta WHERE k = 'rev')";
    for (const [k, v] of Object.entries(body)) {
      const full = checkPath([...split(path), ...split(k)], ["boardIndex", "boards"]);
      stmts.push(DB.prepare(`DELETE FROM nodes WHERE path = ?1 OR ${DESC}`).bind(full));
      // 值為 null 也存一筆「刪除標記」，用來蓋掉祖先那一筆裡面的同一個欄位
      stmts.push(DB.prepare(`INSERT INTO nodes (path, value, seq) VALUES (?1, ?2, ${SEQ})`).bind(full, JSON.stringify(v ?? null)));
    }
    await DB.batch(stmts);   // 同一個交易：要嘛全部成功，要嘛全部不算
    return { rev: await getRev(DB) };
  }

  if (p.startsWith("/api/blob/")) {
    const segs = split(decodeURIComponent(p.slice("/api/blob/".length)));
    const path = checkPath(segs, ["photoData"]);
    if (req.method === "GET") {
      const { results } = await DB.prepare("SELECT type, data FROM blobs WHERE path = ?1 ORDER BY idx").bind(path).all();
      if (!results.length) throw httpError(404, "找不到照片");
      const parts = results.map((r) => new Uint8Array(r.data));
      const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
      let off = 0;
      for (const a of parts) { out.set(a, off); off += a.length; }
      return new Response(out, {
        headers: { "Content-Type": results[0].type || "application/octet-stream", "Cache-Control": "private, max-age=31536000, immutable" },
      });
    }
    if (req.method === "PUT") {
      if (segs.length !== 3) throw httpError(400, "照片路徑要是 photoData/<賽表>/<照片>");
      const type = req.headers.get("Content-Type") || "";
      if (!/^image\//.test(type)) throw httpError(415, "只能上傳圖片");
      const buf = new Uint8Array(await req.arrayBuffer());
      if (buf.length > MAX_BLOB) throw httpError(413, "檔案超過 8MB");
      const stmts = [DB.prepare("DELETE FROM blobs WHERE path = ?1").bind(path)];
      for (let i = 0, n = 0; i < buf.length; i += CHUNK, n++) {
        stmts.push(DB.prepare("INSERT INTO blobs (path, idx, type, data) VALUES (?1, ?2, ?3, ?4)").bind(path, n, type, buf.subarray(i, i + CHUNK)));
      }
      await DB.batch(stmts);
      return { ok: true, size: buf.length };
    }
    if (req.method === "DELETE") {
      await DB.prepare(`DELETE FROM blobs WHERE path = ?1 OR ${DESC}`).bind(path).run();
      return { ok: true };
    }
  }
  throw httpError(404, "Not found");
}

function corsHeaders(req, env) {
  const origin = req.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = !allowed.length || allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin || "*" : allowed[0],
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Passcode",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      if (env.PASSCODE) {
        const k = req.headers.get("X-Passcode") ?? new URL(req.url).searchParams.get("k");
        if (k !== env.PASSCODE) throw httpError(401, "需要通關密碼");
      }
      const out = await handle(req, env);
      res = out instanceof Response ? out : Response.json(out, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      res = Response.json({ error: e.message || String(e) }, { status: e.status || 500 });
    }
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  },
};
