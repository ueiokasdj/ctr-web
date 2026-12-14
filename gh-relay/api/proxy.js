// GitHub download relay (Vercel) for the web games' "load from GitHub" feature:
// CTR Turbocharged web and Play-1. Browsers can't download GitHub release files
// themselves (the file host sends no CORS headers), and school filters often block
// workers.dev, where the older relays live. This one runs on vercel.app.
//
//   https://<this-site>/?url=<encoded GitHub URL>
//
// - Only GitHub hosts: github.com, api.github.com, *.githubusercontent.com.
// - Answers are STREAMED (Vercel refuses buffered answers over 4.5 MB).
// - Range requests pass through, so pages download big files in pieces: every
//   piece is a short call, well inside Vercel's time limit, and a broken piece
//   is simply asked again.
// - Redirects (GitHub release -> release-assets host) are followed here.
// - Authorization (a GitHub token, for private repos) is passed on to GitHub only.
//   /?test=1 checks the API and a ranged release download.

const https = require("https");

const ALLOWED = [/^github\.com$/i, /^api\.github\.com$/i, /^codeload\.github\.com$/i, /^([a-z0-9-]+\.)*githubusercontent\.com$/i];
const allowed = (u) => u.protocol === "https:" && ALLOWED.some((h) => h.test(u.hostname));

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Accept, Range, X-GitHub-Api-Version",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Content-Type, Accept-Ranges, ETag, Link, X-RateLimit-Remaining, X-RateLimit-Reset",
  "Access-Control-Max-Age": "86400",
};
const PASS_BACK = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified", "link",
  "x-ratelimit-remaining", "x-ratelimit-reset", "x-ratelimit-limit"];

function open(url, method, headers) {
  return new Promise((resolve, reject) => {
    const r = (module.exports.__request || https.request)(url, { method, headers, timeout: 25000 }, resolve);
    r.on("timeout", () => r.destroy(new Error("GitHub did not answer in time")));
    r.on("error", reject);
    r.end();
  });
}

async function fetchFollow(target, method, inHeaders, hops = 6) {
  let url = new URL(target);
  for (let i = 0; i <= hops; i++) {
    if (!allowed(url)) throw Object.assign(new Error(`host not allowed: ${url.hostname}`), { status: 403 });
    const headers = { "User-Agent": "web-games-github-relay", Accept: inHeaders.accept || "*/*" };
    if (inHeaders.range) headers.Range = inHeaders.range;
    // the token only goes to GitHub itself, not to the signed file host it redirects to
    if (inHeaders.authorization && /(^|\.)github\.com$/i.test(url.hostname)) headers.Authorization = inHeaders.authorization;
    if (inHeaders["x-github-api-version"]) headers["X-GitHub-Api-Version"] = inHeaders["x-github-api-version"];
    const res = await open(url, method, headers);
    if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
      res.resume();
      url = new URL(res.headers.location, url);
      continue;
    }
    return { res, url };
  }
  throw Object.assign(new Error("too many redirects"), { status: 502 });
}

function send(res, status, obj) {
  res.writeHead(status, { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

async function selfTest(res) {
  const out = { ok: false, relay: "github-download-relay" };
  try {
    const api = await fetchFollow("https://api.github.com/repos/ueiokasdj/p1g/releases?per_page=5", "GET", { accept: "application/vnd.github+json" });
    out.api = api.res.statusCode;
    let text = "";
    await new Promise((ok) => { api.res.on("data", (c) => { text += c; }); api.res.on("end", ok); api.res.on("error", ok); });
    let asset = null;
    try { for (const r of JSON.parse(text)) for (const a of r.assets || []) if (!asset) asset = a; } catch (e) {}
    if (!asset) throw new Error("no release file found to test with");
    // a small piece of a real release file, through GitHub's redirect to its file host
    const rel = await fetchFollow(asset.browser_download_url, "GET", { range: "bytes=0-1023" });
    out.download = rel.res.statusCode;
    out.downloadHost = rel.url.hostname;
    let n = 0;
    await new Promise((ok) => { rel.res.on("data", (c) => { n += c.length; }); rel.res.on("end", ok); rel.res.on("error", ok); });
    out.bytes = n;
    out.ok = out.api === 200 && (out.download === 200 || out.download === 206) && out.bytes > 0;
  } catch (e) {
    out.error = String(e.message || e);
  }
  send(res, out.ok ? 200 : 502, out);
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); res.end(); return; }
  const q = new URL(req.url, "http://x").searchParams;
  if (q.has("test")) return selfTest(res);
  const target = q.get("url");
  if (!target) return send(res, 200, { ok: true, relay: "github-download-relay", usage: "/?url=<encoded GitHub URL>, /?test=1" });
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "GET only" });
  let u;
  try { u = new URL(target); } catch (e) { return send(res, 400, { error: "bad url" }); }
  if (!allowed(u)) return send(res, 403, { error: "only GitHub addresses are allowed" });
  try {
    const { res: up } = await fetchFollow(u.href, req.method, req.headers);
    const headers = { ...CORS, "Cache-Control": "no-store" };
    for (const h of PASS_BACK) if (up.headers[h] !== undefined) headers[h] = up.headers[h];
    res.writeHead(up.statusCode, headers);
    if (req.method === "HEAD") { up.resume(); res.end(); return; }
    up.pipe(res);
    up.on("error", () => res.destroy());
    req.on("close", () => up.destroy());
  } catch (e) {
    send(res, e.status || 502, { error: String(e.message || e) });
  }
};
