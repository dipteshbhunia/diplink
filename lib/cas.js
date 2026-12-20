// Reads a CAS (Consolidated Account Statement) PDF in memory and extracts mutual fund holdings.
// Nothing is written to disk. The PDF and its password are discarded after parsing.
const num = (s) => parseFloat(String(s).replace(/,/g, ""));

async function pdfLines(buffer, password) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer), password, useSystemFonts: true, isEvalSupported: false, disableFontFace: true,
  }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5] }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    let cur = [], y = null;
    for (const it of items) {
      if (y !== null && Math.abs(it.y - y) > 2.5) { lines.push(cur.map((c) => c.s).join(" ").replace(/\s+/g, " ").trim()); cur = []; }
      cur.push(it); y = it.y;
    }
    if (cur.length) lines.push(cur.map((c) => c.s).join(" ").replace(/\s+/g, " ").trim());
  }
  return lines.filter(Boolean);
}

function cleanName(raw) {
  let n = raw.replace(/\s*-?\s*ISIN:?\s*INF[A-Z0-9]{9}.*$/i, "").replace(/\(Advisor:.*$/i, "").trim();
  const m = /^[A-Z0-9]{3,14}\s*-\s*(.{10,})$/.exec(n); // drop leading AMC product code such as "AXISGGDG - "
  if (m) n = m[1];
  return n.replace(/\s+-\s*$/, "").trim();
}

function parseLines(lines) {
  const out = [];
  let folio = "", scheme = null;
  const flush = (win) => {
    if (!scheme) return;
    const close = /Closing Unit Balance:\s*([\d,]+(?:\.\d+)?)/i.exec(win);
    if (!close) return;
    const units = num(close[1]);
    const nav = /NAV on (\d{1,2}-[A-Za-z]{3}-\d{4}):?\s*INR\s*([\d,]+(?:\.\d+)?)/i.exec(win);
    const cost = /Total Cost Value:\s*([\d,]+(?:\.\d+)?)/i.exec(win);
    const mv = /Market Value on [^:]*:\s*INR\s*([\d,]+(?:\.\d+)?)/i.exec(win);
    if (units > 0) {
      const price = nav ? num(nav[2]) : mv ? num(mv[1]) / units : 0;
      out.push({ name: scheme.name, cls: "Mutual funds", detail: (scheme.plan + (scheme.folio ? " · Folio …" + scheme.folio.slice(-4) : "")).trim(),
        qty: units, avg: cost && num(cost[1]) > 0 ? num(cost[1]) / units : price, price, isin: scheme.isin, asOf: nav ? nav[1] : null, src: "cas" });
    }
    scheme = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const f = /Folio No:?\s*([0-9A-Za-z\/ ]+?)(?:\s{2,}|\s+PAN|\s+KYC|$)/i.exec(l);
    if (f) folio = f[1].split("/")[0].replace(/\s+/g, "");
    const isin = /ISIN:?\s*(INF[A-Z0-9]{9})/i.exec(l);
    if (isin) {
      if (scheme) flush("");
      const name = cleanName(l);
      scheme = { name, isin: isin[1].toUpperCase(), folio, plan: /direct/i.test(l) ? "Direct" : /regular/i.test(l) ? "Regular" : "" };
    }
    if (scheme && /Closing Unit Balance/i.test(l)) flush(lines.slice(i, i + 3).join(" "));
  }
  return out;
}

exports.parseCas = async (buffer, password) => {
  const lines = await pdfLines(buffer, password);
  const holdings = parseLines(lines);
  return { holdings, lineCount: lines.length };
};
exports._parseLines = parseLines; // used by tests
