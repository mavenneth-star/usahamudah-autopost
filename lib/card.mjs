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
async function pixabay(q) {
  const k = process.env.PIXABAY_API_KEY; if (!k) return null;
  const r = await fetch('https://pixabay.com/api/?' + new URLSearchParams({ key: k, q, image_type: 'photo', orientation: 'vertical', min_width: '1000', min_height: '1350', safesearch: 'true', per_page: '5', order: 'popular' }));
  const p = (await r.json()).hits?.[0]; if (!p) return null;
  return { url: p.largeImageURL, credit: `Foto: ${p.user} / Pixabay`, license: 'Pixabay License' };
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
export async function pickPhoto(queries, destFile) {
  for (const q of queries) for (const prov of [pexels, unsplash, pixabay, openverse]) {
    const hit = await prov(q).catch(() => null);
    if (!hit) continue;
    const r = await fetch(hit.url, { headers: UA });
    if (!r.ok) continue;
    writeFileSync(destFile, Buffer.from(await r.arrayBuffer()));
    return hit;
  }
  return null;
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

function photoHtml({ headline, img, source, credit, dateLabel }) {
  const fs = fontSize(headline.replace(/\*/g, ''));
  return `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(31,27,69,.55) 0%,rgba(31,27,69,0) 18%,rgba(31,27,69,0) 38%,rgba(31,27,69,.88) 66%,#1F1B45 100%)}
h1{--fs:${fs}px;bottom:216px}</style>
<img class="bg" src="file://${img}"><div class="shade"></div>
<div class="logo">${MUDI}<b>Usaha<i>Mudah</i></b></div><div class="date">${esc(dateLabel)}</div>
<h1>${mark(headline)}</h1><div class="bar"></div>
<div class="foot"><span>Berita: <b>${esc(source)}</b></span><em>@usahamudah.id</em></div><div class="cred">${esc(credit)}</div>`;
}

function grafisHtml({ headline, big = '', bigLabel, source, dateLabel }) {
  const textOnly = !big; // berita tanpa angka: headline besar di tengah
  const fs = textOnly ? fontSize(headline.replace(/\*/g, '')) + 22 : fontSize(headline.replace(/\*/g, '')) - 6;
  const bs = big.length > 7 ? 190 : big.length > 5 ? 240 : 300;
  return `<!doctype html><meta charset="utf-8"><style>${BASE_CSS}
body{background:radial-gradient(circle at 80% 18%,#3a3470 0%,#1F1B45 55%)}
.blob{position:absolute;border-radius:50%;background:#FFEAD6;opacity:.07}
.big{position:absolute;left:56px;right:56px;top:330px;text-align:left;font:700 ${bs}px/1 Fredoka;color:#FFC02E;letter-spacing:-4px;z-index:2}
.lbl{position:absolute;left:60px;top:270px;font:700 34px Fredoka;letter-spacing:4px;color:#FF7A1A;text-transform:uppercase;z-index:2}
h1{--fs:${fs}px;${textOnly ? 'top:380px;bottom:auto' : 'bottom:216px'}}</style>
<div class="blob" style="width:700px;height:700px;right:-220px;top:300px"></div><div class="blob" style="width:360px;height:360px;left:-120px;top:760px"></div>
<div class="logo">${MUDI}<b>Usaha<i>Mudah</i></b></div><div class="date">${esc(dateLabel)}</div>
<div class="lbl">${esc(textOnly ? 'Berita bisnis' : (bigLabel || ''))}</div>${textOnly ? '' : `<div class="big">${esc(big)}</div>`}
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
