const TMDB_KEY = "e4d57e128e919b5eac3ffcc412bb16fd";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
const get = (u, h) => fetch(u, { headers: Object.assign({ "User-Agent": UA }, h || {}) });
const clean = s => s.replace(/\\\//g, "/").replace(/\\u0026/g, "&");

async function eporner(q) {
  const S = "https://www.eporner.com";
  const api = await get(`${S}/api/v2/video/search/?query=${encodeURIComponent(q)}&per_page=3&format=json`).then(r => r.json());
  const out = [];
  for (const v of (api.videos || [])) {
    const html = await get(v.url).then(r => r.text());
    const re = /href="(\/dload\/[^"]+)"[^>]*>[^<]*?(\d{3,4})p/g;
    let m;
    while ((m = re.exec(html)))
      out.push({ name: "Eporner", title: v.title, url: S + m[1], quality: m[2] + "p", headers: { Referer: S } });
  }
  return out;
}

async function xhamster(q) {
  const S = "https://xhamster.com";
  const list = await get(`${S}/search/${encodeURIComponent(q)}`).then(r => r.text());
  const links = [...new Set([...list.matchAll(/href="(https:\/\/xhamster\.com\/videos\/[^"]+)"/g)].map(m => m[1]))].slice(0, 2);
  const out = [];
  for (const l of links) {
    const html = await get(l).then(r => r.text());
    const urls = [...new Set([...html.matchAll(/"(https?:[^"]+?\.(?:m3u8|mp4)[^"]*)"/g)].map(m => clean(m[1])))];
    urls.forEach(u => out.push({ name: "xHamster", title: q, url: u, quality: (u.match(/(\d{3,4})p/) || [])[1] ? RegExp.$1 + "p" : "Auto", headers: { Referer: S } }));
  }
  return out;
}

async function pornhub(q) {
  const S = "https://www.pornhub.com";
  const list = await get(`${S}/video/search?search=${encodeURIComponent(q)}`, { Cookie: "accessAgeDisclaimerPH=1" }).then(r => r.text());
  const keys = [...new Set([...list.matchAll(/viewkey=([a-z0-9]+)/g)].map(m => m[1]))].slice(0, 2);
  const out = [];
  for (const k of keys) {
    const html = await get(`${S}/view_video.php?viewkey=${k}`, { Cookie: "accessAgeDisclaimerPH=1" }).then(r => r.text());
    const md = html.match(/"mediaDefinitions":(\[.*?\]),"isVertical"/);
    if (!md) continue;
    JSON.parse(md[1]).forEach(d => {
      if (d.format === "hls" && d.videoUrl)
        out.push({ name: "Pornhub", title: q, url: clean(d.videoUrl), quality: d.quality + "p", headers: { Referer: S } });
    });
  }
  return out;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const t = await get(`https://api.themoviedb.org/3/${mediaType === "tv" ? "tv" : "movie"}/${tmdbId}?api_key=${TMDB_KEY}`).then(r => r.json());
    const title = t.title || t.name;
    if (!title) return [];
    const safe = f => f(title).catch(() => []);
    const res = await Promise.all([safe(eporner), safe(xhamster), safe(pornhub)]);
    return [].concat(...res);
  } catch (e) {
    return [];
  }
}

module.exports = { getStreams };
