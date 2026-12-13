// Portfolio fetching. Every provider returns:
//   { source, asOf, holdings: [{ name, cls, detail, qty, avg, price, dayPct }] }
// cls must be one of: "Stocks" | "Mutual funds" | "ETFs" | "Gold" | "Bonds"
const crypto = require("crypto");

const PROVIDER = (process.env.PORTFOLIO_PROVIDER || "mock").toLowerCase();

// name, class, detail, qty, avg cost, price
const CAT = [
  ["Reliance Industries", "Stocks", "NSE · Energy", 120, 2380, 2915],
  ["TCS", "Stocks", "NSE · IT services", 45, 3320, 4105],
  ["HDFC Bank", "Stocks", "NSE · Banking", 210, 1480, 1722],
  ["Infosys", "Stocks", "NSE · IT services", 150, 1390, 1880],
  ["ITC", "Stocks", "NSE · FMCG", 400, 360, 465],
  ["Parag Parikh Flexi Cap", "Mutual funds", "Direct · Growth", 2450.5, 52.4, 84.1],
  ["HDFC Nifty 50 Index", "Mutual funds", "Direct · Growth", 3100, 168, 214.6],
  ["Axis Small Cap", "Mutual funds", "Direct · Growth", 1800, 61, 97.3],
  ["Nippon Nifty BeES", "ETFs", "NSE · Large cap", 800, 205, 268.4],
  ["Motilal Nasdaq 100 ETF", "ETFs", "NSE · International", 1500, 112, 139.2],
  ["Sovereign Gold Bond 2029", "Gold", "RBI · 2.5% interest", 40, 5900, 12850],
  ["GOI 7.26% 2033", "Bonds", "Government securities", 300, 1005, 1021],
];

// DEMO ONLY: builds a stable, made-up portfolio from the PAN. It is not the person's real data.
function mock(pan) {
  const h = crypto.createHash("sha256").update(pan).digest();
  const always = new Set([0, 5, 8]);
  const holdings = [];
  CAT.forEach(([name, cls, detail, q, avg, price], i) => {
    const b = h[i];
    if (!always.has(i) && b < 90) return;
    const f = 0.5 + b / 255;
    const qty = cls === "Mutual funds" ? Math.round(q * f * 10) / 10 : Math.max(1, Math.round(q * f));
    holdings.push({ name, cls, detail, qty, avg, price, dayPct: ((h[i + 12] % 25) - 12) / 10 });
  });
  return { source: "mock", asOf: new Date().toISOString(), holdings };
}

// REAL DATA: needs an RBI-licensed Account Aggregator and an FIU set-up (or a partner that is one).
// The real flow is consent-based and asynchronous:
//   1. create a consent request for this user's mobile number with your AA/partner API
//   2. the user approves it in the AA app (redirect or webview)
//   3. your backend receives a callback/webhook that data is ready, then fetches and decrypts it
//   4. map equity / mutual fund / ETF / bond records into the holdings shape above
// Replace the throw below with your partner's API calls once you have credentials.
async function aa(/* { pan, mobile, consent } */) {
  throw new Error("PORTFOLIO_PROVIDER=aa is selected but no Account Aggregator integration is configured.");
}

exports.fetchHoldings = async (session) => {
  if (PROVIDER === "mock") return mock(session.pan);
  if (PROVIDER === "aa") return aa(session);
  throw new Error("Unknown PORTFOLIO_PROVIDER: " + PROVIDER);
};
