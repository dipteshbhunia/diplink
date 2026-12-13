const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LOGO = '<svg class="lg" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0f5c63"/><path d="M5 12l7 9 6-6 9-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="27" cy="7" r="2.6" fill="#e0b445"/></svg>';
const BRAND = LOGO + "<span>DipLink</span>";
$("brandH").innerHTML = BRAND;

const CLS = ["Stocks", "Mutual funds", "ETFs", "Gold", "Bonds"];
const COL = { Stocks: "var(--c1)", "Mutual funds": "var(--c2)", ETFs: "var(--c3)", Gold: "var(--c5)", Bonds: "var(--c4)" };
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const sgn = (n) => (n >= 0 ? "+" : "−") + inr(Math.abs(n));
const pct = (n) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2) + "%";
const cl = (n) => (n >= 0 ? "up" : "dn");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- API ---------------- */
async function api(path, body) {
  const r = await fetch("/api/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error(j.error || "Something went wrong. Please try again."); e.status = r.status; throw e; }
  return j;
}

/* ---------------- Dashboard ---------------- */
let H = [], T = 0, C = 0, D = 0, filter = "All", sortKey = "val", sortDir = -1, open = null, range = "1Y", byC = [];
const RANGES = { "1M": 30, "6M": 180, "1Y": 365, All: 900 };

function load(d) {
  H = d.holdings.map((r) => {
    const val = r.qty * r.price, cost = r.qty * r.avg;
    return { n: r.name, k: r.cls, d: r.detail, q: r.qty, a: r.avg, p: r.price, dp: r.dayPct, val, cost, pl: val - cost, plp: cost ? ((val - cost) / cost) * 100 : 0, day: (val * r.dayPct) / 100 };
  });
  T = H.reduce((s, h) => s + h.val, 0); C = H.reduce((s, h) => s + h.cost, 0); D = H.reduce((s, h) => s + h.day, 0);
  byC = CLS.map((k) => ({ k, v: H.filter((h) => h.k === k).reduce((s, h) => s + h.val, 0) }));
  filter = "All"; open = null; $("q").value = "";
  $("total").textContent = inr(T);
  $("stats").innerHTML = `<span>Today <b class="${cl(D)}">${sgn(D)} (${pct(T - D ? (D / (T - D)) * 100 : 0)})</b></span><span>Total gain <b class="${cl(T - C)}">${sgn(T - C)} (${pct(C ? ((T - C) / C) * 100 : 0)})</b></span><span>Invested <b>${inr(C)}</b></span>`;
  paintRanges(); drawLine(); paintFilters(); drawDonut(); drawTable();
}

function series(days) {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pts = []; let v = 1;
  for (let i = 0; i <= 900; i++) { v *= 1 + (r() - 0.46) * 0.012 + 0.0004; pts.push(v); }
  const k = T / pts[900], out = pts.map((x) => x * k).slice(900 - days), end = new Date();
  return out.map((v, i) => ({ v, d: new Date(end - (out.length - 1 - i) * 864e5) }));
}

function drawLine() {
  const el = $("line"), W = 700, Hh = 230, P = { l: 8, r: 8, t: 10, b: 22 };
  el.setAttribute("viewBox", `0 0 ${W} ${Hh}`); el.setAttribute("preserveAspectRatio", "none");
  const s = series(RANGES[range]), mn = Math.min(...s.map((x) => x.v)), mx = Math.max(...s.map((x) => x.v)), span = mx - mn || 1;
  const X = (i) => P.l + (i / (s.length - 1)) * (W - P.l - P.r), Y = (v) => P.t + (1 - (v - mn) / span) * (Hh - P.t - P.b);
  const path = s.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p.v).toFixed(1)).join("");
  const col = s[s.length - 1].v >= s[0].v ? "var(--gain)" : "var(--loss)";
  const fmt = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
  el.innerHTML = `<path d="${path}L${X(s.length - 1)} ${Hh - P.b}L${X(0)} ${Hh - P.b}Z" fill="${col}" opacity=".08"/><path d="${path}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/><line id="cx" y1="${P.t}" y2="${Hh - P.b}" stroke="var(--mute)" stroke-dasharray="3 3" opacity="0" vector-effect="non-scaling-stroke"/><text x="${P.l}" y="${Hh - 5}" font-size="11" fill="var(--mute)">${fmt(s[0].d)}</text><text x="${W - P.r}" y="${Hh - 5}" font-size="11" fill="var(--mute)" text-anchor="end">${fmt(s[s.length - 1].d)}</text>`;
  const tip = $("tip"), cx = $("cx");
  el.onpointermove = (e) => {
    const b = el.getBoundingClientRect(), i = Math.max(0, Math.min(s.length - 1, Math.round(((e.clientX - b.left) / b.width) * (s.length - 1))));
    cx.setAttribute("x1", X(i)); cx.setAttribute("x2", X(i)); cx.setAttribute("opacity", 1);
    tip.style.display = "block";
    tip.innerHTML = `${s[i].d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · <b>${inr(s[i].v)}</b>`;
    const pb = el.parentElement.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(pb.width - tip.offsetWidth - 8, e.clientX - pb.left - tip.offsetWidth / 2)) + "px";
    tip.style.top = b.top - pb.top + 8 + "px";
  };
  el.onpointerleave = () => { tip.style.display = "none"; cx.setAttribute("opacity", 0); };
}
Object.keys(RANGES).forEach((k) => { const b = document.createElement("button"); b.textContent = k; b.onclick = () => { range = k; paintRanges(); drawLine(); }; $("ranges").appendChild(b); });
const paintRanges = () => [...$("ranges").children].forEach((b) => b.setAttribute("aria-pressed", b.textContent === range));

function drawDonut() {
  const R = 64, r = 2 * Math.PI * R, tot = T || 1; let off = 0, svg = "";
  byC.forEach((c) => {
    const len = (c.v / tot) * r, dim = filter !== "All" && filter !== c.k;
    svg += `<circle cx="85" cy="85" r="${R}" fill="none" stroke="${COL[c.k]}" stroke-width="${filter === c.k ? 26 : 20}" stroke-dasharray="${len} ${r - len}" stroke-dashoffset="${-off}" transform="rotate(-90 85 85)" opacity="${dim ? 0.25 : 1}"/>`; off += len;
  });
  const sel = byC.find((c) => c.k === filter);
  svg += `<text x="85" y="82" text-anchor="middle" font-size="12" fill="var(--mute)">${sel ? sel.k : "All assets"}</text><text x="85" y="102" text-anchor="middle" font-size="17" font-weight="600" fill="var(--ink)" font-family="Newsreader,serif">${sel ? ((sel.v / tot) * 100).toFixed(1) + "%" : "100%"}</text>`;
  $("donut").innerHTML = svg;
  $("legend").innerHTML = byC.map((c) => `<button data-k="${c.k}" aria-pressed="${filter === c.k}"><i style="background:${COL[c.k]}"></i><span>${c.k}</span><span>${inr(c.v)} · ${((c.v / tot) * 100).toFixed(0)}%</span></button>`).join("");
  document.querySelectorAll("#legend button").forEach((b) => (b.onclick = () => setFilter(filter === b.dataset.k ? "All" : b.dataset.k)));
}

function setFilter(k) { filter = k; open = null; paintFilters(); drawDonut(); drawTable(); }
function paintFilters() {
  $("filters").innerHTML = ["All", ...CLS].map((k) => `<button aria-pressed="${filter === k}" data-k="${k}">${k}</button>`).join("");
  document.querySelectorAll("#filters button").forEach((b) => (b.onclick = () => setFilter(b.dataset.k)));
}

const COLS = [["n", "Holding"], ["val", "Value"], ["day", "Today"], ["pl", "Total gain"], ["plp", "Return"]];
function drawTable() {
  $("thead").innerHTML = COLS.map(([k, l]) => `<th aria-sort="${sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}"><button data-k="${k}">${l}${sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("");
  document.querySelectorAll("#thead button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; sortDir = sortKey === k ? -sortDir : k === "n" ? 1 : -1; sortKey = k; drawTable(); }));
  const q = $("q").value.toLowerCase();
  const rows = H.filter((h) => (filter === "All" || h.k === filter) && (h.n + h.d + h.k).toLowerCase().includes(q)).sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : -1) * sortDir);
  if (!rows.length) { $("body").innerHTML = `<tr><td colspan="5" class="sub" style="text-align:center;padding:28px">No holdings to show. Clear the search or pick another asset class.</td></tr>`; return; }
  $("body").innerHTML = rows.map((h) => `<tr class="h" tabindex="0" data-n="${esc(h.n)}"><td><span class="tag" style="background:${COL[h.k]}"></span><span class="nm">${esc(h.n)}</span><div class="sub" style="margin-left:16px">${esc(h.k)} · ${esc(h.d)}</div></td><td>${inr(h.val)}<div class="sub">${T ? ((h.val / T) * 100).toFixed(1) : 0}% of total</div></td><td class="${cl(h.day)}">${sgn(h.day)}<div class="sub ${cl(h.dp)}">${pct(h.dp)}</div></td><td class="${cl(h.pl)}">${sgn(h.pl)}</td><td class="${cl(h.plp)}">${pct(h.plp)}</td></tr>${open === h.n ? `<tr class="det"><td colspan="5"><span>Units <b>${h.q.toLocaleString("en-IN")}</b></span><span>Average cost <b>₹${h.a.toLocaleString("en-IN")}</b></span><span>Current price <b>₹${h.p.toLocaleString("en-IN")}</b></span><span>Invested <b>${inr(h.cost)}</b></span></td></tr>` : ""}`).join("");
  document.querySelectorAll("tr.h").forEach((tr) => { const t = () => { open = open === tr.dataset.n ? null : tr.dataset.n; drawTable(); }; tr.onclick = t; tr.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t(); } }; });
}
$("q").oninput = drawTable;

function enter(d) {
  load(d);
  $("flow").hidden = true; $("app").hidden = false;
  $("whoTxt").textContent = `PAN ${d.pan} · ${d.source === "mock" ? "Demo data" : "Live data"}`;
  $("note").textContent = d.source === "mock" ? "Demo mode: these holdings are generated from the PAN and are not the person’s real investments. Select a row for details." : "Select a row for units, average cost and price.";
  scrollTo(0, 0);
}

/* ---------------- Sign-in flow ---------------- */
const fc = $("fc");
let U = {};
const show = (h) => {
  fc.innerHTML = h;
  const i = fc.querySelector("input");
  if (i) i.focus();
  fc.querySelectorAll("input").forEach((x) => (x.onkeydown = (e) => { if (e.key === "Enter") { const b = $("nx"); if (b && !b.disabled) b.click(); } }));
};
const err = (m) => { $("er").textContent = m; };
async function busy(btn, label, fn) {
  const t = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { await fn(); } catch (e) { err(e.message); } finally { btn.disabled = false; btn.textContent = t; }
}

function s1() {
  show(`<div class="brand">${LOGO}<span>DipLink</span></div><h1>See all your investments in one place</h1><p class="mute">Enter your PAN and mobile number. Nothing is fetched until you give consent.</p><label for="pan">PAN</label><input class="f" id="pan" maxlength="10" placeholder="ABCDE1234F" autocomplete="off" value="${esc(U.pan || "")}"><label for="mob">Mobile number</label><input class="f" id="mob" inputmode="numeric" maxlength="10" placeholder="10-digit number" autocomplete="tel-national" value="${esc(U.mob || "")}"><p class="err" id="er" role="alert"></p><button class="btn" id="nx">Continue</button>`);
  $("nx").onclick = () => {
    const p = $("pan").value.trim().toUpperCase(), m = $("mob").value.trim();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(p)) return err("Enter a valid PAN: 5 letters, 4 digits, 1 letter.");
    if (!/^[6-9][0-9]{9}$/.test(m)) return err("Enter a 10-digit Indian mobile number.");
    U = { pan: p, mob: m }; s2();
  };
}

function s2() {
  show(`<h1>Choose what to share</h1><p class="mute">DipLink asks to read these so it can show your portfolio. Access lasts for this session and you can revoke it any time.</p><div class="chk"><label><input type="checkbox" id="c_mf" checked> Mutual fund holdings</label><label><input type="checkbox" id="c_eq" checked> Stocks and ETFs in your demat account</label><label><input type="checkbox" id="c_bd" checked> Bonds and gold bonds</label></div><div class="chk"><label><input type="checkbox" id="ag"> I agree to share this data with DipLink for the purpose above</label></div><p class="err" id="er" role="alert"></p><div class="btns"><button class="btn ghost" id="bk">Back</button><button class="btn" id="nx">Agree and send OTP</button></div>`);
  $("bk").onclick = s1;
  $("nx").onclick = () => {
    U.consent = { mf: $("c_mf").checked, eq: $("c_eq").checked, bonds: $("c_bd").checked };
    if (!U.consent.mf && !U.consent.eq && !U.consent.bonds) return err("Select at least one type of data.");
    if (!$("ag").checked) return err("Tick the box to give your consent.");
    busy($("nx"), "Sending OTP…", async () => { const j = await api("otp/send", { pan: U.pan, mobile: U.mob, consent: U.consent, agree: true }); U.rid = j.requestId; U.dev = j.devOtp; s3(); });
  };
}

function s3(note) {
  show(`<h1>Enter the OTP</h1><p class="mute">We sent a 6-digit code to +91 ${esc(U.mob.slice(0, 2))}••••••${esc(U.mob.slice(-2))}. It expires in 5 minutes.</p>${U.dev ? `<p class="dev">Test mode: your OTP is <b>${esc(U.dev)}</b></p>` : ""}<label for="otp">OTP</label><input class="f" id="otp" inputmode="numeric" maxlength="6" placeholder="6 digits" autocomplete="one-time-code"><p class="err" id="er" role="alert">${esc(note || "")}</p><div class="btns"><button class="btn ghost" id="bk">Back</button><button class="btn" id="nx">Verify and fetch</button></div><button class="link" id="rs">Resend OTP</button>`);
  $("bk").onclick = s2;
  $("rs").onclick = () => busy($("rs"), "Sending…", async () => { const j = await api("otp/send", { pan: U.pan, mobile: U.mob, consent: U.consent, agree: true }); U.rid = j.requestId; U.dev = j.devOtp; s3("A new OTP has been sent."); });
  $("nx").onclick = () => {
    const c = $("otp").value.trim();
    if (!/^[0-9]{6}$/.test(c)) return err("Enter the 6-digit code.");
    busy($("nx"), "Verifying…", async () => { await api("otp/verify", { requestId: U.rid, otp: c }); s4(); });
  };
}

async function s4() {
  const L = ["Verifying consent", "Fetching mutual fund holdings", "Fetching demat holdings", "Fetching bonds and gold bonds", "Building your dashboard"];
  show(`<h1>Fetching your holdings</h1><ul class="prog" aria-live="polite">${L.map((t) => `<li>${t}</li>`).join("")}</ul>`);
  const li = [...fc.querySelectorAll("li")];
  const fetching = api("portfolio/fetch");
  fetching.catch(() => {});
  try {
    for (let i = 0; i < li.length; i++) { li[i].className = "on"; await sleep(550); if (i < li.length - 1) li[i].className = "done"; }
    const d = await fetching;
    li[li.length - 1].className = "done"; await sleep(250);
    enter(d);
  } catch (e) {
    if (e.status === 401) { U = {}; return s1(); }
    show(`<h1>We couldn’t fetch your holdings</h1><p class="mute">${esc(e.message)}</p><div class="btns"><button class="btn" id="nx">Try again</button><button class="btn ghost" id="bk">Start over</button></div>`);
    $("nx").onclick = s4; $("bk").onclick = () => { U = {}; s1(); };
  }
}

$("out").onclick = async () => { try { await api("logout"); } catch (e) {} U = {}; $("app").hidden = true; $("flow").hidden = false; s1(); };

// Resume an existing session (for example after a page refresh), otherwise start sign-in.
api("portfolio/fetch").then(enter).catch(() => s1());
