// Langkah 1: ambil RSS -> saring relevan -> buang duplikat -> data/candidates.json
// Tanpa dependensi (Node 18+). Jalankan: node fetch.mjs
import { writeFileSync } from 'node:fs';

const FEEDS = [
  { id: 'antara', name: 'ANTARA', url: 'https://www.antaranews.com/rss/ekonomi-bisnis.xml' },
  { id: 'cnbc', name: 'CNBC Indonesia', url: 'https://www.cnbcindonesia.com/news/rss' },
  { id: 'cnn', name: 'CNN Indonesia', url: 'https://www.cnnindonesia.com/ekonomi/rss' },
  { id: 'detik', name: 'detikFinance', url: 'https://finance.detik.com/rss' },
  { id: 'liputan6', name: 'Liputan6', url: 'https://feed.liputan6.com/rss/bisnis' },
  { id: 'okezone', name: 'Okezone Economy', url: 'https://sindikasi.okezone.com/index.php/rss/11/RSS2.0' },
  { id: 'republika', name: 'Republika', url: 'https://www.republika.co.id/rss/ekonomi' },
  { id: 'tempo', name: 'Tempo Bisnis', url: 'https://rss.tempo.co/bisnis' },
  { id: 'antaraeko', name: 'ANTARA', url: 'https://www.antaranews.com/rss/ekonomi.xml' },
  { id: 'antaratek', name: 'ANTARA', url: 'https://www.antaranews.com/rss/tekno.xml' },
  { id: 'katadata', name: 'Katadata', url: 'https://katadata.co.id/rss' },
  { id: 'cnntek', name: 'CNN Indonesia', url: 'https://www.cnnindonesia.com/teknologi/rss' },
  { id: 'sindo', name: 'SINDOnews', url: 'https://ekbis.sindonews.com/rss' },
  { id: 'idx', name: 'IDXChannel', url: 'https://www.idxchannel.com/rss' },
  { id: 'jpnn', name: 'JPNN', url: 'https://www.jpnn.com/index.php?mib=rss&id=215' },
  { id: 'dailysocial', name: 'DailySocial', url: 'https://dailysocial.id/feed' },
];

// Kata kunci relevan untuk audiens UMKM + skor
const KEYWORDS = {
  umkm: 6, 'usaha kecil': 5, 'pelaku usaha': 4, wirausaha: 4, 'kur ': 4, 'ultra mikro': 4, koperasi: 3,
  'pajak': 3, ppn: 3, 'umk': 2, 'upah': 2, 'harga': 2, 'bahan pokok': 3, sembako: 3, beras: 2, 'minyak goreng': 3,
  ekspor: 2, impor: 2, 'e-commerce': 3, 'belanja online': 3, 'marketplace': 3, 'qris': 4, 'paylater': 3, fintech: 2,
  'suku bunga': 3, 'bi rate': 3, inflasi: 3, rupiah: 2, 'ekonomi': 1, 'bisnis': 1, 'ritel': 2, 'retail': 2,
  'ojk': 2, 'kemendag': 3, 'kemenkop': 3, 'bank indonesia': 2, 'subsidi': 2, 'insentif': 3, 'umrah': 0,
  // pasar & ekonomi umum
  ihsg: 3, saham: 2, emiten: 2, kripto: 2, bitcoin: 2, emas: 3, dolar: 3, 'kurs': 2, obligasi: 2, 'bursa': 2,
  'pertumbuhan ekonomi': 3, 'daya beli': 4, deflasi: 3, 'phk': 3, 'bbm': 3, 'listrik': 2, 'lpg': 2, 'tarif': 2,
  'perbankan': 2, 'kredit': 3, 'pinjaman': 2, 'properti': 2, 'otomotif': 1, 'manufaktur': 2, 'industri': 2,
  'pariwisata': 2, 'kuliner': 3, 'fashion': 3, 'logistik': 2, 'perdagangan': 2, 'pasar': 1, 'perusahaan': 1,
  // digital & tren
  'kecerdasan buatan': 3, 'akal imitasi': 3, 'tiktok': 3, 'shopee': 3, 'tokopedia': 3, 'gojek': 2, 'grab': 2,
  'digital': 1, 'brand': 2, 'pemasaran': 3, 'iklan': 2, 'tren': 2, 'gen z': 2, 'karyawan': 2, 'karier': 1,
  'startup': 2, 'konsumen': 2, 'waralaba': 3, 'franchise': 3, 'ekonomi digital': 3, 'investasi': 1, 'lapangan kerja': 2,
};
const BLOCK = ['togel', 'judi', 'pembunuhan', 'pencabulan', 'sinetron', 'artis', 'gosip', 'olahraga', 'sepak bola', 'zodiak', 'ramalan'];

const decode = (s = '') => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? decode(m[1]).trim() : ''; };
const stripHtml = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function imageOf(x, desc) {
  const m = x.match(/<enclosure[^>]*url="([^"]+)"/i) || x.match(/<media:content[^>]*url="([^"]+)"/i)
    || x.match(/<media:thumbnail[^>]*url="([^"]+)"/i) || desc.match(/<img[^>]*src="([^"]+)"/i);
  return m ? decode(m[1]) : '';
}

async function load(f) {
  try {
    const r = await fetch(f.url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; UsahaMudahBot/0.1)' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(r.status);
    const xml = await r.text();
    return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).map((x) => {
      const rawDesc = tag(x, 'description') || tag(x, 'content:encoded');
      return {
        source: f.name, sourceId: f.id,
        title: stripHtml(tag(x, 'title')),
        link: tag(x, 'link') || tag(x, 'guid'),
        date: (() => { const d = new Date(tag(x, 'pubDate') || tag(x, 'dc:date')); return isNaN(d) ? new Date().toISOString() : d.toISOString(); })(),
        summary: stripHtml(rawDesc).slice(0, 400),
        image: imageOf(x, rawDesc),
      };
    });
  } catch (e) { console.error('GAGAL', f.id, e.message); return []; }
}

const tokens = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
const jaccard = (a, b) => { let i = 0; for (const w of a) if (b.has(w)) i++; return i / (a.size + b.size - i || 1); };

const all = (await Promise.all(FEEDS.map(load))).flat();
const maxAge = Date.now() - 36 * 3600e3;
let items = all.filter((i) => i.title && i.link && +new Date(i.date) > maxAge).map((i) => {
  const hay = (i.title + ' ' + i.summary).toLowerCase();
  let score = 0; for (const [k, v] of Object.entries(KEYWORDS)) if (hay.includes(k)) score += v;
  if (BLOCK.some((b) => hay.includes(b))) score -= 10;
  if (i.image) score += 1;
  return { ...i, score };
}).filter((i) => i.score >= 2);

// dedup: judul mirip (jaccard) -> simpan skor tertinggi
items.sort((a, b) => b.score - a.score);
const kept = [];
for (const i of items) {
  const t = tokens(i.title);
  if (!kept.some((k) => jaccard(t, k._t) > 0.4 || k.link === i.link)) kept.push({ ...i, _t: t });
}
const out = kept.map(({ _t, ...r }) => r);
writeFileSync(new URL('./data/candidates.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`${all.length} item -> ${out.length} kandidat. Per sumber:`, Object.fromEntries(FEEDS.map((f) => [f.id, out.filter((o) => o.sourceId === f.id).length])));
