require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const path = require("path");
const otp = require("./lib/otp");
const portfolio = require("./lib/portfolio");

const PROD = process.env.NODE_ENV === "production";
const SESSION_MS = 30 * 60e3;
const OTP_MS = 5 * 60e3;

const app = express();
app.set("trust proxy", 1); // Render sits behind a proxy

const csp = {
  "script-src": ["'self'"],
  "style-src": ["'self'", "https://fonts.googleapis.com"],
  "style-src-attr": ["'unsafe-inline'"],
  "font-src": ["https://fonts.gstatic.com"],
  "img-src": ["'self'", "data:"],
  "connect-src": ["'self'"],
};
if (!PROD) csp["upgrade-insecure-requests"] = null;
app.use(helmet({ contentSecurityPolicy: { useDefaults: true, directives: csp } }));
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));

// In-memory stores. Fine for one instance; use Redis or a database to run several instances.
const pending = new Map(); // requestId -> OTP request waiting to be verified
const sessions = new Map(); // sid -> signed-in session
const hits = new Map(); // mobile -> OTP send counter
setInterval(() => {
  const n = Date.now();
  for (const [k, v] of pending) if (v.exp < n) pending.delete(k);
  for (const [k, v] of sessions) if (v.exp < n) sessions.delete(k);
  for (const [k, v] of hits) if (v.reset < n) hits.delete(k);
}, 60e3).unref();

const mask = (p) => p.slice(0, 2) + "••••••" + p.slice(-2);
const limiter = (limit) =>
  rateLimit({ windowMs: 15 * 60e3, limit, standardHeaders: true, legacyHeaders: false,
    message: { error: "Too many attempts. Please wait a few minutes and try again." } });
const setCookie = (res, v, maxAge) =>
  res.setHeader("Set-Cookie", `sid=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${PROD ? "; Secure" : ""}`);
const getSession = (req) => {
  const m = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || "");
  const s = m && sessions.get(m[1]);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(m[1]); return null; }
  return { id: m[1], ...s };
};

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.post("/api/otp/send", limiter(10), async (req, res, next) => {
  try {
    const b = req.body || {};
    const pan = String(b.pan || "").trim().toUpperCase();
    const mobile = String(b.mobile || "").trim();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return res.status(400).json({ error: "Enter a valid PAN." });
    if (!/^[6-9][0-9]{9}$/.test(mobile)) return res.status(400).json({ error: "Enter a valid 10-digit mobile number." });
    const c = b.consent || {};
    const consent = { mf: c.mf === true, eq: c.eq === true, bonds: c.bonds === true };
    if (!consent.mf && !consent.eq && !consent.bonds) return res.status(400).json({ error: "Select at least one type of data to share." });
    if (b.agree !== true) return res.status(400).json({ error: "Consent is required to continue." });

    const h = hits.get(mobile) || { n: 0, reset: Date.now() + 10 * 60e3 };
    if (h.n >= 3) return res.status(429).json({ error: "Too many OTP requests for this number. Try again in 10 minutes." });
    h.n++; hits.set(mobile, h);

    const extra = await otp.send(mobile);
    const requestId = crypto.randomBytes(16).toString("hex");
    pending.set(requestId, { pan, mobile, consent, exp: Date.now() + OTP_MS, tries: 0 });
    res.json({ requestId, ...extra });
  } catch (e) { next(e); }
});

app.post("/api/otp/verify", limiter(30), async (req, res, next) => {
  try {
    const { requestId, otp: code } = req.body || {};
    const p = pending.get(String(requestId));
    if (!p || p.exp < Date.now()) return res.status(400).json({ error: "This OTP request has expired. Please start again." });
    if (!/^[0-9]{6}$/.test(String(code))) return res.status(400).json({ error: "Enter the 6-digit code." });
    if (++p.tries > 5) { pending.delete(requestId); return res.status(429).json({ error: "Too many wrong attempts. Please start again." }); }
    if (!(await otp.check(p.mobile, String(code)))) return res.status(401).json({ error: "Incorrect or expired OTP." });

    pending.delete(requestId);
    const sid = crypto.randomBytes(32).toString("hex");
    sessions.set(sid, { pan: p.pan, mobile: p.mobile, consent: p.consent, exp: Date.now() + SESSION_MS });
    setCookie(res, sid, SESSION_MS / 1000);
    // Keep a consent record. Store this in a database in production.
    console.log(JSON.stringify({ event: "consent_granted", at: new Date().toISOString(),
      pan: crypto.createHash("sha256").update(p.pan).digest("hex").slice(0, 12), scopes: p.consent }));
    res.json({ ok: true });
  } catch (e) { next(e); }
});

const SCOPE = { "Mutual funds": "mf", Stocks: "eq", ETFs: "eq", Gold: "bonds", Bonds: "bonds" };
app.post("/api/portfolio/fetch", limiter(60), async (req, res) => {
  const s = getSession(req);
  if (!s) return res.status(401).json({ error: "Your session has expired. Please sign in again." });
  try {
    const out = await portfolio.fetchHoldings(s);
    res.json({ pan: mask(s.pan), source: out.source, asOf: out.asOf,
      holdings: out.holdings.filter((h) => s.consent[SCOPE[h.cls]]) }); // only what the user consented to
  } catch (e) {
    console.error("portfolio fetch failed:", e.message);
    res.status(502).json({ error: "We couldn’t fetch your holdings right now. Please try again." });
  }
});

app.post("/api/logout", (req, res) => {
  const s = getSession(req);
  if (s) sessions.delete(s.id); // revokes access and drops stored data
  setCookie(res, "", 0);
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  console.error(err.message);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`DipLink running on port ${PORT}`));
