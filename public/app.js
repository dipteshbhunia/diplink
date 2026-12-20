const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LOGO = '<svg class="lg" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0f5c63"/><path d="M5 12l7 9 6-6 9-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="27" cy="7" r="2.6" fill="#e0b445"/></svg>';
$("brandH").innerHTML = LOGO + "<span>DipLink</span>";
const CLS = ["Stocks", "Mutual funds", "ETFs", "Gold", "Bonds"];
const COL = { Stocks: "var(--c1)", "Mutual funds": "var(--c2)", ETFs: "var(--c3)", Gold: "var(--c5)", Bonds: "var(--c4)" };
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const sgn = (n) => (n >= 0 ? "+" : "−") + inr(Math.abs(n));
const pct = (n) => (n >= 0 ? "+" : "−") + Math.abs(n).toFixed(2) + "%";
const cl = (n) => (n >= 0 ? "up" : "dn");
$("mCls").innerHTML = CLS.map((c) => `<option>${c}</option>`).join("");

/* ---------- storage (this browser only) ---------- */
const KH = "diplink.holdings", KS = "diplink.history";
const rd = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let raw = rd(KH), hist = rd(KS);

/* ---------- API ---------- */
async function call(path, opt) {
  const r = await fetch("/api/" + path, opt);
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && path !== "login") { showLogin(); throw new Error("Please sign in again."); }
  if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
  return j;
}
const post = (p, b) => call(p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) });
const say = (id, m, ok) => { const e = $(id); e.textContent = m; e.className = "msg " + (ok ? "good" : "bad"); };

/* ---------- dashboard ---------- */
let H = [], T = 0, C = 0, byC = [], filter = "All", sortKey = "val", sortDir = -1, open = null;

function render() {
  H = raw.map((r) => { const val = r.qty * r.price, cost = r.qty * r.avg; return { id: r.id, n: r.name, k: r.cls, d: r.detail || "", q: r.qty, a: r.avg, p: r.price, isin: r.isin, val, cost, pl: val - cost, plp: cost ? ((val - cost) / cost) * 100 : 0 }; });
  T = H.reduce((s, h) => s + h.val, 0); C = H.reduce((s, h) => s + h.cost, 0);
  byC = CLS.map((k) => ({ k, v: H.filter((h) => h.k === k).reduce((s, h) => s + h.val, 0) }));
  const dates = raw.map((r) => r.asOf).filter(Boolean);
  $("total").textContent = inr(T);
  $("stats").innerHTML = `<span>Total gain <b class="${cl(T - C)}">${sgn(T - C)} (${pct(C ? ((T - C) / C) * 100 : 0)})</b></span><span>Invested <b>${inr(C)}</b></span><span>Holdings <b>${H.length}</b></span>${dates.length ? `<span>Fund NAVs as of <b>${esc(dates[0])}</b></span>` : ""}`;
  if (filter !== "All" && !byC.find((c) => c.k === filter && c.v > 0)) filter = "All";
  drawLine(); paintFilters(); drawDonut(); drawTable();
  if (!H.length) $("manage").open = true;
}

function snapshot() {
  const d = new Date().toISOString().slice(0, 10);
  hist = hist.filter((x) => x.d !== d); hist.push({ d, v: Math.round(T) });
  hist = hist.slice(-800); wr(KS, hist);
}
function save(snap) { wr(KH, raw); render(); if (snap) { snapshot(); drawLine(); } }

function drawLine() {
  const el = $("line"), W = 700, Hh = 230, P = { l: 8, r: 8, t: 10, b: 22 };
  el.setAttribute("viewBox", `0 0 ${W} ${Hh}`); el.setAttribute("preserveAspectRatio", "none");
  const tip = $("tip");
  if (hist.length < 2) { el.innerHTML = `<text x="${W / 2}" y="${Hh / 2}" text-anchor="middle" font-size="14" fill="var(--mute)">Your value history will appear here after you update on two different days.</text>`; el.onpointermove = null; return; }
  const mn = Math.min(...hist.map((x) => x.v)), mx = Math.max(...hist.map((x) => x.v)), span = mx - mn || 1;
  const X = (i) => P.l + (i / (hist.length - 1)) * (W - P.l - P.r), Y = (v) => P.t + (1 - (v - mn) / span) * (Hh - P.t - P.b);
  const path = hist.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p.v).toFixed(1)).join("");
  const col = hist[hist.length - 1].v >= hist[0].v ? "var(--gain)" : "var(--loss)";
  el.innerHTML = `<path d="${path}L${X(hist.length - 1)} ${Hh - P.b}L${X(0)} ${Hh - P.b}Z" fill="${col}" opacity=".08"/><path d="${path}" fill="none" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/><line id="cx" y1="${P.t}" y2="${Hh - P.b}" stroke="var(--mute)" stroke-dasharray="3 3" opacity="0" vector-effect="non-scaling-stroke"/><text x="${P.l}" y="${Hh - 5}" font-size="11" fill="var(--mute)">${hist[0].d}</text><text x="${W - P.r}" y="${Hh - 5}" font-size="11" fill="var(--mute)" text-anchor="end">${hist[hist.length - 1].d}</text>`;
  const cx = $("cx");
  el.onpointermove = (e) => {
    const b = el.getBoundingClientRect(), i = Math.max(0, Math.min(hist.length - 1, Math.round(((e.clientX - b.left) / b.width) * (hist.length - 1))));
    cx.setAttribute("x1", X(i)); cx.setAttribute("x2", X(i)); cx.setAttribute("opacity", 1);
    tip.style.display = "block"; tip.innerHTML = `${hist[i].d} · <b>${inr(hist[i].v)}</b>`;
    const pb = el.parentElement.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(pb.width - tip.offsetWidth - 8, e.clientX - pb.left - tip.offsetWidth / 2)) + "px"; tip.style.top = b.top - pb.top + 8 + "px";
  };
  el.onpointerleave = () => { tip.style.display = "none"; cx.setAttribute("opacity", 0); };
}

function drawDonut() {
  const R = 64, r = 2 * Math.PI * R, tot = T || 1; let off = 0, svg = "";
  byC.forEach((c) => { const len = (c.v / tot) * r, dim = filter !== "All" && filter !== c.k; svg += `<circle cx="85" cy="85" r="${R}" fill="none" stroke="${COL[c.k]}" stroke-width="${filter === c.k ? 26 : 20}" stroke-dasharray="${len} ${r - len}" stroke-dashoffset="${-off}" transform="rotate(-90 85 85)" opacity="${dim ? 0.25 : 1}"/>`; off += len; });
  const sel = byC.find((c) => c.k === filter);
  svg += `<text x="85" y="82" text-anchor="middle" font-size="12" fill="var(--mute)">${sel ? sel.k : "All assets"}</text><text x="85" y="102" text-anchor="middle" font-size="17" font-weight="600" fill="var(--ink)" font-family="Newsreader,serif">${T ? (sel ? ((sel.v / tot) * 100).toFixed(1) + "%" : "100%") : "–"}</text>`;
  $("donut").innerHTML = svg;
  $("legend").innerHTML = byC.map((c) => `<button data-k="${c.k}" aria-pressed="${filter === c.k}"><i style="background:${COL[c.k]}"></i><span>${c.k}</span><span>${inr(c.v)} · ${((c.v / tot) * 100).toFixed(0)}%</span></button>`).join("");
  document.querySelectorAll("#legend button").forEach((b) => (b.onclick = () => setFilter(filter === b.dataset.k ? "All" : b.dataset.k)));
}
function setFilter(k) { filter = k; open = null; paintFilters(); drawDonut(); drawTable(); }
function paintFilters() { $("filters").innerHTML = ["All", ...CLS].map((k) => `<button aria-pressed="${filter === k}" data-k="${k}">${k}</button>`).join(""); document.querySelectorAll("#filters button").forEach((b) => (b.onclick = () => setFilter(b.dataset.k))); }

const COLS = [["n", "Holding"], ["val", "Value"], ["pl", "Total gain"], ["plp", "Return"]];
function drawTable() {
  $("thead").innerHTML = COLS.map(([k, l]) => `<th aria-sort="${sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}"><button data-k="${k}">${l}${sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("");
  document.querySelectorAll("#thead button").forEach((b) => (b.onclick = () => { const k = b.dataset.k; sortDir = sortKey === k ? -sortDir : k === "n" ? 1 : -1; sortKey = k; drawTable(); }));
  const q = $("q").value.toLowerCase();
  const rows = H.filter((h) => (filter === "All" || h.k === filter) && (h.n + h.d + h.k).toLowerCase().includes(q)).sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : -1) * sortDir);
  if (!rows.length) { $("body").innerHTML = `<tr><td colspan="4" class="sub" style="text-align:center;padding:28px">${H.length ? "No holdings match." : "No holdings yet. Use “Add or update your data” above."}</td></tr>`; return; }
  $("body").innerHTML = rows.map((h) => `<tr class="h" tabindex="0" data-id="${h.id}"><td><span class="tag" style="background:${COL[h.k]}"></span><span class="nm">${esc(h.n)}</span><div class="sub" style="margin-left:16px">${esc(h.k)}${h.d ? " · " + esc(h.d) : ""}</div></td><td>${inr(h.val)}<div class="sub">${T ? ((h.val / T) * 100).toFixed(1) : 0}% of total</div></td><td class="${cl(h.pl)}">${sgn(h.pl)}</td><td class="${cl(h.plp)}">${pct(h.plp)}</td></tr>${open === h.id ? `<tr class="det"><td colspan="4"><span>Units <b>${h.q.toLocaleString("en-IN")}</b></span><span>Avg cost <b>₹${h.a.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</b></span><span>Price <b>₹${h.p.toLocaleString("en-IN", { maximumFractionDigits: 4 })}</b></span><span>Invested <b>${inr(h.cost)}</b></span><span class="edit"><input class="f" id="np" inputmode="decimal" placeholder="New price" aria-label="New price"><button class="btn sm" id="sp">Save price</button><button class="btn danger sm" id="dl">Delete</button></span></td></tr>` : ""}`).join("");
  document.querySelectorAll("tr.h").forEach((tr) => { const t = () => { open = open === tr.dataset.id ? null : tr.dataset.id; drawTable(); }; tr.onclick = t; tr.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t(); } }; });
  if (open) {
    $("sp").onclick = () => { const v = parseFloat($("np").value); if (!(v >= 0)) return; const r = raw.find((x) => x.id === open); r.price = v; save(true); };
    $("dl").onclick = () => { raw = raw.filter((x) => x.id !== open); open = null; save(true); };
  }
}
$("q").oninput = drawTable;

/* ---------- add / update data ---------- */
$("casGo").onclick = async () => {
  const f = $("casFile").files[0];
  if (!f) return say("casMsg", "Choose your CAS PDF first.");
  const btn = $("casGo"); btn.disabled = true; say("casMsg", "Reading statement…", true);
  try {
    const j = await call("cas/parse", { method: "POST", headers: { "Content-Type": "application/pdf", "x-pdf-password": $("casPw").value }, body: f });
    raw = raw.filter((r) => r.src !== "cas").concat(j.holdings.map((h) => ({ ...h, id: uid() })));
    $("casPw").value = ""; $("casFile").value = "";
    save(false);
    say("casMsg", `Found ${j.holdings.length} mutual fund holdings. Fetching latest NAVs…`, true);
    await refreshNavs(true); snapshot(); drawLine();
    say("casMsg", `Added ${j.holdings.length} mutual fund holdings from your statement.`, true);
  } catch (e) { say("casMsg", e.message); } finally { btn.disabled = false; }
};
async function refreshNavs(quiet) {
  const isins = [...new Set(raw.filter((r) => r.isin).map((r) => r.isin))];
  if (!isins.length) return say("navMsg", "No mutual funds to refresh yet.");
  try {
    const j = await post("nav", { isins }); let n = 0, date = "";
    raw.forEach((r) => { const x = r.isin && j.navs[r.isin]; if (x) { r.price = x.nav; r.asOf = x.date; date = x.date; n++; } });
    save(false); if (!quiet) { snapshot(); drawLine(); }
    say("navMsg", n ? `Updated ${n} of ${isins.length} funds to the latest NAV (${date}).` : "No matching NAVs were found.", n > 0);
  } catch (e) { say("navMsg", e.message); }
}
$("navGo").onclick = () => refreshNavs(false);

$("mAdd").onclick = () => {
  const name = $("mName").value.trim(), qty = parseFloat($("mQty").value), avg = parseFloat($("mAvg").value), price = parseFloat($("mPrice").value);
  if (!name) return say("mMsg", "Enter a name.");
  if (!(qty > 0)) return say("mMsg", "Enter a quantity above 0.");
  if (!(avg >= 0) || !(price >= 0)) return say("mMsg", "Enter the average buy price and current price.");
  raw.push({ id: uid(), name, cls: $("mCls").value, detail: "", qty, avg, price, src: "manual" });
  ["mName", "mQty", "mAvg", "mPrice"].forEach((i) => ($(i).value = ""));
  save(true); say("mMsg", "Added.", true);
};

$("csvFile").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const lines = (await f.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean), add = [], bad = [];
  lines.forEach((l, i) => {
    const c = l.split(",").map((x) => x.trim()); if (i === 0 && /name/i.test(c[0])) return;
    const cls = CLS.find((k) => k.toLowerCase() === (c[1] || "").toLowerCase()), qty = parseFloat(c[3]), avg = parseFloat(c[4]), price = parseFloat(c[5]);
    if (c[0] && cls && qty > 0 && avg >= 0 && price >= 0) add.push({ id: uid(), name: c[0], cls, detail: c[2] || "", qty, avg, price, src: "manual" }); else bad.push(i + 1);
  });
  e.target.value = "";
  if (!add.length) return say("csvMsg", "No valid rows found. Check the column order and the class names.");
  raw = raw.concat(add); save(true);
  say("csvMsg", `Imported ${add.length} holdings.${bad.length ? " Skipped lines: " + bad.join(", ") + "." : ""}`, !bad.length);
};

$("wipe").onclick = () => {
  if ($("wipe").dataset.s !== "1") { $("wipe").dataset.s = "1"; $("wipe").textContent = "Click again to confirm"; return setTimeout(() => { $("wipe").dataset.s = ""; $("wipe").textContent = "Delete my data"; }, 4000); }
  raw = []; hist = []; wr(KH, raw); wr(KS, hist); $("wipe").dataset.s = ""; $("wipe").textContent = "Delete my data"; render();
};

/* ---------- sign in ---------- */
const fc = $("fc");
function showLogin() {
  $("app").hidden = true; $("flow").hidden = false;
  fc.innerHTML = `<div class="brand">${LOGO}<span>DipLink</span></div><h1>Welcome back</h1><p class="mute">Enter your password to open your dashboard.</p><label for="pw">Password</label><input class="f" id="pw" type="password" autocomplete="current-password"><p class="err" id="er" role="alert"></p><button class="btn" id="nx">Sign in</button>`;
  $("pw").focus();
  const go = async () => { $("nx").disabled = true; try { await post("login", { password: $("pw").value }); enter(); } catch (e) { $("er").textContent = e.message; $("nx").disabled = false; } };
  $("nx").onclick = go; $("pw").onkeydown = (e) => { if (e.key === "Enter") go(); };
}
function enter() { $("flow").hidden = true; $("app").hidden = false; render(); scrollTo(0, 0); }
$("out").onclick = async () => { try { await post("logout"); } catch (e) {} showLogin(); };
fetch("/api/me").then((r) => r.json()).then((j) => (j.authed ? enter() : showLogin())).catch(showLogin);
