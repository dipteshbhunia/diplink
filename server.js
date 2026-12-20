require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const path = require("path");
const { parseCas } = require("./lib/cas");
const { getNavs } = require("./lib/nav");

const PROD = process.env.NODE_ENV === "production";
const PW = process.env.DIPLINK_PASSWORD || "";
if (PW.length < 8) { console.error("Set DIPLINK_PASSWORD (at least 8 characters) before starting."); process.exit(1); }
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const PW_HASH = sha(PW);
const SESSION_MS = 7 * 24 * 3600e3;

const app = express();
app.set("trust proxy", 1);
const csp = {
  "script-src": ["'self'"], "style-src": ["'self'", "https://fonts.googleapis.com"], "style-src-attr": ["'unsafe-inline'"],
  "font-src": ["https://fonts.gstatic.com"], "img-src": ["'self'", "data:"], "connect-src": ["'self'"],
};
if (!PROD) csp["upgrade-insecure-requests"] = null;
app.use(helmet({ contentSecurityPolicy: { useDefaults: true, directives: csp } }));
app.use(express.static(path.join(__dirname, "public")));

const sessions = new Map();
setInterval(() => { const n = Date.now(); for (const [k, v] of sessions) if (v < n) sessions.delete(k); }, 60e3).unref();
const setCookie = (res, v, age) => res.setHeader("Set-Cookie", `sid=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${PROD ? "; Secure" : ""}`);
const sidOf = (req) => (/(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || "") || [])[1];
const authed = (req) => { const id = sidOf(req), e = id && sessions.get(id); if (!e) return false; if (e < Date.now()) { sessions.delete(id); return false; } return true; };
const need = (req, res, next) => (authed(req) ? next() : res.status(401).json({ error: "Please sign in." }));
const limit = (n) => rateLimit({ windowMs: 15 * 60e3, limit: n, standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts. Wait a few minutes and try again." } });

app.get("/api/health", (_q, r) => r.json({ ok: true }));
app.get("/api/me", (req, res) => res.json({ authed: authed(req) }));

app.post("/api/login", limit(10), express.json({ limit: "2kb" }), (req, res) => {
  const ok = crypto.timingSafeEqual(sha((req.body || {}).password || ""), PW_HASH);
  if (!ok) return res.status(401).json({ error: "Incorrect password." });
  const sid = crypto.randomBytes(32).toString("hex");
  sessions.set(sid, Date.now() + SESSION_MS);
  setCookie(res, sid, SESSION_MS / 1000);
  res.json({ ok: true });
});
app.post("/api/logout", (req, res) => { const id = sidOf(req); if (id) sessions.delete(id); setCookie(res, "", 0); res.json({ ok: true }); });

// Statement upload: parsed in memory, never stored. The browser keeps the result.
app.post("/api/cas/parse", need, limit(20), express.raw({ type: "application/pdf", limit: "15mb" }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "Choose a PDF file." });
  try {
    const { holdings } = await parseCas(req.body, req.headers["x-pdf-password"] || "");
    if (!holdings.length) return res.status(422).json({ error: "No mutual fund holdings were found. Use a detailed CAS PDF from MFCentral that shows scheme names, ISIN and closing unit balance." });
    res.json({ holdings });
  } catch (e) {
    if (e && e.name === "PasswordException") return res.status(401).json({ error: e.code === 1 ? "This PDF needs a password." : "Wrong PDF password." });
    console.error("CAS parse failed:", e && e.message);
    res.status(422).json({ error: "Couldn’t read this PDF. Make sure it is the original CAS file from MFCentral." });
  }
});

// Latest NAVs for a list of ISINs.
app.post("/api/nav", need, limit(60), express.json({ limit: "50kb" }), async (req, res) => {
  const isins = Array.isArray(req.body && req.body.isins) ? req.body.isins.filter((x) => /^INF[A-Z0-9]{9}$/.test(x)).slice(0, 300) : [];
  try {
    const map = await getNavs(), navs = {};
    for (const i of isins) if (map.has(i)) navs[i] = map.get(i);
    res.json({ navs });
  } catch (e) {
    console.error("NAV fetch failed:", e && e.message);
    res.status(502).json({ error: "Couldn’t reach AMFI for the latest NAVs. Try again later." });
  }
});

app.use((err, _q, res, _n) => { console.error(err.message); res.status(err.status || 500).json({ error: "Something went wrong. Please try again." }); });
app.listen(process.env.PORT || 3000, () => console.log("DipLink running"));
