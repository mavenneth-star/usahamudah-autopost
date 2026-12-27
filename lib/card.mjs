// Render kartu 1080x1350 (JPEG) dari headline + foto bebas ATAU kartu grafis angka.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = { 'user-agent': 'UsahaMudahBot/1.0 (+https://usahamudah.my.id)' };
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const strip = (h = '') => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// Hanya lisensi yang aman untuk pemakaian komersial tanpa kewajiban share-alike
const OK_LICENSE = /^(CC0|Public domain|PD|CC BY(?![- ]?(SA|NC|ND))[ \d.-]*$)/i;

// ---------- Foto bebas ----------
async function pexels(q) {
  if (!process.env.PEXELS_API_KEY) return null;
  const r = await fetch('https://api.pexels.com/v1/search?' + new URLSearchParams({ query: q, per_page: '5', orientation: 'portrait' }), { headers: { Authorization: process.env.PEXELS_API_KEY } });
  const p = (await r.json()).photos?.[0];
  return p ? { url: p.src.large2x, credit: `Foto: ${p.photographer} / Pexels`, license: 'Pexels License' } : null;
}
async function unsplash(q) {
  const k = process.env.UNSPLASH_ACCESS_KEY; if (!k) return null;
  const r = await fetch('https://api.unsplash.com/search/photos?' + new URLSearchParams({ query: q, per_page: '5', orientation: 'portrait', content_filter: 'high' }), { headers: { Authorization: 'Client-ID ' + k } });
  const p = (await r.json()).results?.[0]; if (!p) return null;
  fetch(p.links.download_location, { headers: { Authorization: 'Client-ID ' + k } }).catch(() => {}); // wajib per pedoman Unsplash
  return { url: p.urls.regular, credit: `Foto: ${p.user.name} / Unsplash`, license: 'Unsplash License' };
}
const TAG_BURUK = /pray|worship|religio|silhouette|funeral|coffin|weapon|gun|blood|naked|bikini|baby|child|kid|toddler|wedding|party/i;
async function pixabay(q, used = new Set()) {
  const k = process.env.PIXABAY_API_KEY; if (!k) return null;
  const r = await fetch('https://pixabay.com/api/?' + new URLSearchParams({ key: k, q, image_type: 'photo', orientation: 'vertical', min_width: '1000', min_height: '1350', safesearch: 'true', per_page: '30', order: 'popular' }));
  const kata = q.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, ''));
  const cocok = (h) => { const tg = (h.tags || '').toLowerCase(); return kata.filter((w) => tg.includes(w)).length >= Math.max(1, Math.min(2, kata.length)); };
  const p = ((await r.json()).hits || []).find((h) => !used.has(String(h.id)) && !TAG_BURUK.test(h.tags || '') && cocok(h));
  if (!p) return null;
  return { id: String(p.id), url: p.largeImageURL, credit: `Foto: ${p.user} / Pixabay`, license: 'Pixabay License' };
}
async function wikimedia(q) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: q + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: '20', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '2000' });
  const j = await (await fetch(u, { headers: UA })).json();
  for (const p of Object.values(j.query?.pages || {})) {
    const i = p.imageinfo?.[0]; if (!i) continue;
    const m = i.extmetadata, lic = strip(m.LicenseShortName?.value);
    if (!OK_LICENSE.test(lic) || i.width < 1600 || i.height < 1350 || /\.(png|svg|gif)$/i.test(p.title)) continue;
    if (/banknote|uang kertas|rupiah note|stamp|poster|logo/i.test(p.title)) continue;
    const who = strip(m.Artist?.value).replace(/Unknown author/gi, '').slice(0, 32) || 'Wikimedia Commons';
    return { url: i.thumburl, credit: `Foto: ${who} / ${lic} / Wikimedia Commons`, license: lic };
  }
  return null;
}
// Openverse: foto berlisensi terbuka, tanpa key. Hanya CC0, domain publik, dan CC BY (kredit wajib, tercantum di kartu).
async function openverse(q) {
  const r = await fetch("https://api.openverse.org/v1/images/?" + new URLSearchParams({ q, license: "cc0,pdm,by", category: "photograph", mature: "false", page_size: "20" }), { headers: UA });
  if (!r.ok) return null;
  // Filter kecocokan: judul atau tag foto harus memuat minimal satu kata kunci; kalau tidak, jangan pakai (jatuh ke kartu grafis).
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, ""));
  const fits = (x) => { const txt = (x.title + " " + (x.tags || []).map((t) => t.name).join(" ")).toLowerCase(); return words.some((w) => txt.includes(w)); };
  const p = ((await r.json()).results || []).find((x) => x.width >= 1000 && x.height >= 1000 && x.url && fits(x));
  if (!p) return null;
  const lic = p.license === "cc0" ? "CC0" : p.license === "pdm" ? "Domain publik" : `CC BY ${p.license_version}`;
  return { url: p.url, credit: `Foto: ${(p.creator || "Anonim").slice(0, 32)} / ${lic} / Openverse`, license: lic };
}
export async function pickPhoto(queries, destFile, used = new Set()) {
  for (const q of queries) for (const prov of [pexels, unsplash, pixabay, ...(process.env.USE_OPENVERSE ? [openverse] : [])]) {
    const hit = await prov(q, used).catch(() => null);
    if (!hit) continue;
    const r = await fetch(hit.url, { headers: UA });
    if (!r.ok) continue;
    writeFileSync(destFile, Buffer.from(await r.arrayBuffer()));
    return hit;
  }
  return null;
}

// Foto dari artikel sumbernya (og:image, lalu gambar di RSS), dengan kredit nama media.
export async function sourcePhoto(item, destFile) {
  const urls = [];
  try {
    const html = await (await fetch(item.link, { headers: UA, signal: AbortSignal.timeout(20000) })).text();
    const m = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    if (m) urls.push(m[1].replace(/&amp;/g, '&'));
  } catch {}
  if (item.image) urls.push(item.image);
  for (const url of urls) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      const b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || !/^image\/(jpe?g|png|webp)/.test(r.headers.get('content-type') || '') || b.length < 25000) continue;
      writeFileSync(destFile, b);
      return { url, credit: `Foto: ${item.source}`, license: 'hak cipta sumber' };
    } catch {}
  }
  return null;
}

// Ilustrasi AI via OpenRouter, hanya jalan bila OPENROUTER_API_KEY diisi. Sekitar US$0,007 per gambar (model default).
export async function aiPhoto(queries, destFile) {
  const k = process.env.OPENROUTER_API_KEY; if (!k || !queries.length) return null;
  const prompt = `Editorial stock-style photo about: ${queries.join(', ')}. Indonesian everyday business setting, natural light, subject in the upper half, calm darker lower third. No text, no letters, no logos, no brand names, no flags, no real or famous people, not a news event scene.`;
  const r = await fetch('https://openrouter.ai/api/v1/images', {
    method: 'POST', headers: { Authorization: 'Bearer ' + k, 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ model: process.env.IMAGE_MODEL || 'recraft/recraft-v4.1-flash', prompt, aspect_ratio: '4:5', n: 1 }),
  });
  if (!r.ok) throw new Error('OpenRouter gambar ' + r.status);
  const j = await r.json(), b64 = j.data?.[0]?.b64_json; if (!b64) return null;
  writeFileSync(destFile, Buffer.from(b64, 'base64'));
  console.log('gambar AI, biaya US$', j.usage?.cost ?? '?');
  return { credit: 'Ilustrasi AI: UsahaMudah', license: 'AI' };
}

// ---------- Template ----------
const MUDI = `<svg width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#FF7A1A"/><path d="M16 33l11 11 22-24" fill="none" stroke="#12A891" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BASE_CSS = `
@font-face{font-family:Fredoka;src:url("file://${root}/fonts/Fredoka.ttf");font-weight:300 700}
@font-face{font-family:Nunito;src:url("file://${root}/fonts/Nunito.ttf");font-weight:200 900}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;background:#1F1B45;font-family:Nunito;position:relative;overflow:hidden}
.logo{position:absolute;left:56px;top:52px;display:flex;align-items:center;gap:12px;z-index:3}
.logo svg{width:56px;height:56px}
.logo b{font:700 38px Fredoka;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.45)}.logo b i{font-style:normal;color:#FFC02E}
.date{position:absolute;right:56px;top:64px;font:800 24px Nunito;color:#fff;background:rgba(31,27,69,.6);padding:6px 18px;border-radius:999px;z-index:3}
h1{position:absolute;left:56px;right:56px;font:700 var(--fs)/1.12 Fredoka;color:#fff;letter-spacing:-.5px;text-shadow:0 3px 18px rgba(0,0,0,.35);z-index:3}
h1 mark{background:none;color:#FFC02E}
.bar{position:absolute;left:56px;bottom:148px;height:6px;width:120px;background:#FF7A1A;border-radius:6px;z-index:3}
.foot{position:absolute;left:56px;right:56px;bottom:84px;display:flex;justify-content:space-between;align-items:center;font:700 27px Nunito;color:#FFF9F0;z-index:3}
.foot b{color:#FFC02E;font-weight:800}.foot em{font-style:normal;font-weight:600;opacity:.85;font-size:24px}
.cred{position:absolute;left:56px;right:56px;bottom:40px;font:600 21px Nunito;color:#FFF9F0;opacity:.75;z-index:3}`;

function fontSize(plain) { return plain.length > 70 ? 64 : plain.length > 55 ? 72 : 80; }
const mark = (h) => esc(h).replace(/\*([^*]+)\*/g, '<mark>$1</mark>');

export const LAYOUTS = ['penuh', 'split', 'bingkai', 'jeruk'];
function photoHtml({ headline, img, source, credit, dateLabel, layout = 0 }) {
  const plain = headline.replace(/\*/g, '');
  const fs = fontSize(plain);
  const head = `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}`;
  const tail = `<div class="logo">${MUDI}<b>Usaha<i>Mudah</i></b></div><div class="date">${esc(dateLabel)}</div>
<h1>${mark(headline)}</h1><div class="bar"></div>
<div class="foot"><span>Berita: <b>${esc(source)}</b></span><em>@usahamudah.id</em></div><div class="cred">${esc(credit)}</div>`;
  const L = LAYOUTS[layout % LAYOUTS.length];
  if (L === 'split') return head + `
body{background:#FFF9F0}
.bg{position:absolute;left:0;top:0;width:100%;height:790px;object-fit:cover;border-radius:0 0 64px 64px}
h1{--fs:${Math.min(fs, 72)}px;top:850px;color:#1F1B45;text-shadow:none}h1 mark{color:#E8650A}
.foot{color:#1F1B45}.foot b{color:#E8650A}.cred{color:#6b6486;opacity:1}`+'</style>' + `<img class="bg" src="file://${img}">` + tail;
  if (L === 'bingkai') return head + `
body{background:linear-gradient(180deg,#FFF9F0 0%,#FFEAD6 60%,#FFD3AD 100%)}
.logo b{color:#1F1B45;text-shadow:none}.logo b i{color:#E8650A}.date{background:#1F1B45}
.card{position:absolute;left:96px;top:150px;width:888px;height:690px;background:#fff;border-radius:28px;padding:26px 26px 80px;transform:rotate(-2.2deg);box-shadow:0 26px 60px rgba(31,27,69,.28)}
.card img{width:100%;height:100%;object-fit:cover;border-radius:14px}
h1{--fs:${Math.min(fs, 68)}px;top:905px;color:#1F1B45;text-shadow:none}h1 mark{color:#E8650A}
.foot{color:#1F1B45}.foot b{color:#E8650A}.cred{color:#6b6486;opacity:1}`+'</style>' + `<div class="card"><img src="file://${img}"></div>` + tail;
  if (L === 'jeruk') return head + `
body{background:linear-gradient(180deg,#FF8A2E 0%,#E8650A 100%)}
.photo{position:absolute;left:56px;right:56px;top:600px;height:540px;object-fit:cover;border-radius:44px;box-shadow:0 22px 50px rgba(80,25,0,.4)}
.date{background:rgba(31,27,69,.85)}.logo b i{color:#1F1B45}
h1{--fs:${Math.min(fs, 72)}px;top:170px}h1 mark{color:#1F1B45}
.bar{display:none}.foot b{color:#1F1B45}.cred{opacity:.9}`+'</style>' + `<img class="photo" src="file://${img}">` + tail;
  return head + `
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(31,27,69,.55) 0%,rgba(31,27,69,0) 18%,rgba(31,27,69,0) 38%,rgba(31,27,69,.88) 66%,#1F1B45 100%)}
h1{--fs:${fs}px;bottom:216px}` + '</style>' + `<img class="bg" src="file://${img}"><div class="shade"></div>` + tail;
}

const ICONS = {
  uang: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.5 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-1.9-.4-2.5-1.2M12 6v2M12 16v2"/>',
  naik: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/><path d="M15 7h5v5"/>',
  turun: '<path d="M3 3v18h18"/><path d="M7 9l4 4 3-3 6 7"/><path d="M15 17h5v-5"/>',
  toko: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
  belanja: '<circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 8H6"/>',
  kirim: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
  pajak: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  bank: '<path d="M3 9l9-6 9 6"/><path d="M4 9h16"/><path d="M6 11v7M10 11v7M14 11v7M18 11v7"/><path d="M3 21h18"/>',
  orang: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.8.2 5 2.4 5 5.4"/>',
  ponsel: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18.5h2"/>',
  paket: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>',
  promo: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
};
const iconSvg = (n) => `<svg viewBox="0 0 24 24" width="220" height="220" fill="none" stroke="#1F1B45" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ICONS.naik}</svg>`;

const VARIAN = [
  'body{background:radial-gradient(circle at 80% 18%,#3a3470 0%,#1F1B45 55%)}',
  'body{background:linear-gradient(160deg,#FF8A2E 0%,#E8650A 100%)}.logo b i{color:#1F1B45!important}.big{color:#1F1B45!important}h1 mark{color:#1F1B45!important}.lbl{color:#fff!important}.bar{background:#1F1B45!important}.foot b{color:#1F1B45!important}',
  'body{background:linear-gradient(160deg,#15B59C 0%,#0B7A69 100%)}.lbl{color:#FFF9F0!important}.bar{background:#FFC02E!important}',
];
function grafisHtml({ headline, big = '', bigLabel, source, dateLabel, icon, layout = 0 }) {
  const textOnly = !big; // berita tanpa angka: headline besar di tengah
  const fs = textOnly ? fontSize(headline.replace(/\*/g, '')) + 6 : fontSize(headline.replace(/\*/g, '')) - 6;
  const bs = big.length > 7 ? 190 : big.length > 5 ? 240 : 300;
  return `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}
.blob{position:absolute;border-radius:50%;background:#FFEAD6;opacity:.07}
.big{position:absolute;left:56px;right:56px;top:330px;text-align:left;font:700 ${bs}px/1 Fredoka;color:#FFC02E;letter-spacing:-4px;z-index:2}
.lbl{position:absolute;left:60px;top:270px;font:700 34px Fredoka;letter-spacing:4px;color:#FF7A1A;text-transform:uppercase;z-index:2}
h1{--fs:${fs}px;${textOnly ? 'top:690px;bottom:auto' : 'bottom:216px'}}${VARIAN[layout % VARIAN.length]}</style>
<div class="blob" style="width:700px;height:700px;right:-220px;top:300px"></div><div class="blob" style="width:360px;height:360px;left:-120px;top:760px"></div>
<div class="logo">${MUDI}<b>Usaha<i>Mudah</i></b></div><div class="date">${esc(dateLabel)}</div>
<div class="lbl">${esc(textOnly ? 'Berita bisnis' : (bigLabel || ''))}</div>${textOnly ? `<div style="position:absolute;left:56px;top:330px;width:300px;height:300px;border-radius:80px;background:#FFC02E;display:flex;align-items:center;justify-content:center;z-index:2;box-shadow:12px 12px 0 #FF7A1A">${iconSvg(icon)}</div>` : `<div class="big">${esc(big)}</div>`}
<h1>${mark(headline)}</h1><div class="bar"></div>
<div class="foot"><span>Berita: <b>${esc(source)}</b></span><em>@usahamudah.id</em></div><div class="cred">Ilustrasi: UsahaMudah</div>`;
}

function toJpeg(png, jpg) {
  for (const [bin, args] of [['convert', [png, '-quality', '92', jpg]], ['magick', [png, '-quality', '92', jpg]], ['sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', png, '--out', jpg]]]) {
    try { execFileSync(bin, args, { stdio: 'ignore' }); return; } catch {}
  }
  throw new Error('tidak ada konverter JPEG (convert/magick/sips)');
}

// opts: {mode:'foto'|'grafis', headline, source, dateLabel, img?, credit?, big?, bigLabel?}; outJpg: path
export function renderCard(opts, outJpg) {
  const tmp = path.join(root, 'data/tmp'); mkdirSync(tmp, { recursive: true });
  const page = path.join(tmp, 'card.html'), png = path.join(tmp, 'card.png');
  writeFileSync(page, opts.mode === 'grafis' ? grafisHtml(opts) : photoHtml(opts));
  const chrome = process.env.CHROME || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  execFileSync(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--allow-file-access-from-files', '--virtual-time-budget=5000', '--window-size=1080,1350', `--screenshot=${png}`, 'file://' + page], { stdio: 'ignore' });
  toJpeg(png, outJpg);
  rmSync(png, { force: true });
}
