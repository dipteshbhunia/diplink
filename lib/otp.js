// OTP sending and checking. Two providers:
//   dev    - generates a code, keeps only a hash in memory, prints the code in the server log
//   twilio - Twilio Verify sends and checks the code (we never see or store it)
const crypto = require("crypto");

const PROVIDER = (process.env.OTP_PROVIDER || "dev").toLowerCase();
const dev = new Map();
const hash = (mobile, code) =>
  crypto.createHash("sha256").update(`${mobile}:${code}:${process.env.OTP_SECRET || "dev-secret"}`).digest();

async function twilio(endpoint, body) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_VERIFY_SID: svc } = process.env;
  if (!sid || !token || !svc) throw new Error("Twilio is not configured");
  const r = await fetch(`https://verify.twilio.com/v2/Services/${svc}/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.message || "SMS provider error"); e.status = r.status; throw e; }
  return j;
}

exports.send = async (mobile) => {
  if (PROVIDER === "twilio") { await twilio("Verifications", { To: "+91" + mobile, Channel: "sms" }); return {}; }
  const code = String(crypto.randomInt(100000, 1000000));
  dev.set(mobile, { hash: hash(mobile, code), exp: Date.now() + 5 * 60e3 });
  console.log(`[DEV OTP] +91${mobile} -> ${code}`);
  return process.env.DEV_SHOW_OTP === "true" ? { devOtp: code } : {};
};

exports.check = async (mobile, code) => {
  if (PROVIDER === "twilio") {
    try { return (await twilio("VerificationCheck", { To: "+91" + mobile, Code: code })).status === "approved"; }
    catch (e) { if (e.status === 404) return false; throw e; } // 404 = expired or already used
  }
  const d = dev.get(mobile);
  if (!d || d.exp < Date.now()) return false;
  const ok = crypto.timingSafeEqual(d.hash, hash(mobile, code));
  if (ok) dev.delete(mobile);
  return ok;
};
