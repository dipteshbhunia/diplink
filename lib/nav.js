// Latest mutual fund NAVs from AMFI's public daily file, cached for 6 hours.
const URLS = ["https://www.amfiindia.com/spages/NAVAll.txt", "https://portal.amfiindia.com/spages/NAVAll.txt"];
let cache = { at: 0, map: null };

function parse(text) {
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const c = line.split(";");
    if (c.length < 6 || !/^\d+$/.test(c[0].trim())) continue;
    const nav = parseFloat(c[4]);
    if (!isFinite(nav)) continue;
    for (const isin of [c[1], c[2]]) if (/^INF[A-Z0-9]{9}$/.test(isin.trim())) map.set(isin.trim(), { nav, date: c[5].trim() });
  }
  return map;
}

exports.getNavs = async () => {
  if (cache.map && Date.now() - cache.at < 6 * 3600e3) return cache.map;
  let lastErr;
  for (const u of URLS) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const map = parse(await r.text());
      if (map.size < 1000) throw new Error("Unexpected NAV file");
      cache = { at: Date.now(), map };
      return map;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
};
exports._parse = parse;
