// Pipeline harian: RSS -> saring -> dedup -> tulis ulang (LLM) -> foto bebas / kartu grafis -> JPEG + caption.
// Tidak memposting. Posting dilakukan publish.mjs, hanya bila POST_MODE=live dan token IG ada.
// Env: GITHUB_TOKEN (otomatis di Actions, untuk GitHub Models), PEXELS_API_KEY (opsional), POST_MODE=draft|live,
//      DAILY_CAP (6), MAX_PER_RUN (1), FIXTURE=1 (tes lokal tanpa LLM, pakai data/rewrites.json)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { root, pickPhoto, sourcePhoto, aiPhoto, renderCard } from './lib/card.mjs';

const MODE = process.env.POST_MODE === 'live' ? 'live' : 'draft';
const DAILY_CAP = +(process.env.DAILY_CAP || 6), MAX_PER_RUN = +(process.env.MAX_PER_RUN || 1);
const J = (f, d) => (existsSync(path.join(root, f)) ? JSON.parse(readFileSync(path.join(root, f), 'utf8')) : d);
const posted = J('data/posted.json', []);
const fotoDipakai = new Set(posted.map((p) => p.photoId).filter(Boolean));
const wib = new Date(Date.now() + 7 * 3600e3);
const today = wib.toISOString().slice(0, 10);
const doneToday = posted.filter((p) => p.day === today).length;
if (doneToday >= DAILY_CAP) { console.log(`Batas harian ${DAILY_CAP} tercapai.`); process.exit(0); }

await import('./fetch.mjs'); // menulis data/candidates.json
const cands = J('data/candidates.json', []);

const tok = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
const jac = (a, b) => { let i = 0; for (const w of a) if (b.has(w)) i++; return i / (a.size + b.size - i || 1); };
const recent = posted.filter((p) => Date.now() - +new Date(p.at) < 72 * 3600e3).map((p) => tok(p.title));
const fresh = cands.filter((c) => !posted.some((p) => p.link === c.link) && !recent.some((t) => jac(t, tok(c.title)) > 0.4));

const SYSTEM = `Kamu editor akun Instagram "UsahaMudah" (SOP & template untuk UMKM Indonesia). Dari satu berita (judul + ringkasan), buat JSON:
{"relevan":bool (menarik bagi pembaca media bisnis: pemilik usaha, pekerja, dan calon pengusaha; termasuk kondisi pasar, saham, emas, kurs, teknologi, dan tren konsumen. false bila gosip/politik murni/kriminal/olahraga),
"headline":"maks 75 karakter, bahasa Indonesia santai, DITULIS ULANG dengan kata sendiri (jangan menyalin judul asli), sisipkan 1 frasa kunci/angka diapit tanda bintang *seperti ini*",
"poin":"2 kalimat untuk caption: ringkas isi berita dengan kata sendiri + 1 kalimat apa artinya bagi pembaca (bukan ajakan membeli atau menjual aset). Jangan menyalin kalimat sumber, jangan menambah fakta di luar ringkasan",
"mode":"foto" atau "grafis" (grafis bila inti berita adalah satu angka/persentase/kebijakan yang sulit difotokan),
"big":"angka utama untuk kartu grafis, mis. 6,25% (kosong bila mode foto)","bigLabel":"label pendek angka, mis. BI-Rate",
"ikon":"pilih SATU yang paling mewakili inti berita: uang, naik, turun, toko, belanja, kirim, pajak, bank, orang, ponsel, paket, promo",
"foto":["3 kata kunci pencarian foto stok, SEMUA bahasa Inggris, 2 sampai 3 kata, berupa benda atau aktivitas konkret yang benar-benar tampak di foto (contoh: coins stack, cashier shop, warehouse boxes, bank building, tax form, clothing store). JANGAN kata abstrak (award, recovery, digital, collaboration), jangan orang berdoa, siluet, anak-anak, atau simbol agama. Urut dari paling spesifik ke paling umum"]}
Hanya JSON.`;

async function rewrite(c) {
  if (process.env.FIXTURE) {
    const f = J('data/fixture-contoh.json', []).find((r) => c.title.includes(r.match)); return f ? { relevan: true, mode: f.big ? 'grafis' : 'foto', ...f } : null;
  }
  const user = `Judul: ${c.title}\nRingkasan: ${c.summary}\nSumber: ${c.source}`;
  if (process.env.OPENROUTER_API_KEY) {
    // Model murah (sekitar Rp1.000 per bulan untuk 6 kartu sehari). max_tokens mengunci biaya per berita.
    const model = process.env.OPENROUTER_MODEL || "deepseek/deepseek-v4.1-flash-1214";
    let o, ot;
    for (let t = 0; t < 4; t++) {
      o = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ model, temperature: 0.7, max_tokens: 1500, reasoning: { effort: "low" }, response_format: { type: "json_object" },
          messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }] }) });
      ot = await o.text();
      const kosong = o.ok && !JSON.parse(ot).choices?.[0]?.message?.content;
      if (o.status !== 503 && o.status !== 429 && o.status < 500 && !kosong) break;
      await new Promise((r) => setTimeout(r, 8000 * (t + 1)));
    }
    if (!o.ok) throw new Error("OpenRouter " + o.status + " " + ot.slice(0, 300));
    const txt = JSON.parse(ot).choices?.[0]?.message?.content;
    if (!txt || !txt.includes("{")) throw new Error("OpenRouter jawaban kosong: " + ot.slice(0, 200));
    return JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
  }
  if (process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    let g, gt;
    for (let t = 0; t < 4; t++) {
      g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.7 } }) });
      gt = await g.text();
      if (g.status !== 503 && g.status !== 429) break;
      await new Promise((r) => setTimeout(r, 8000 * (t + 1)));
    }
    if (!g.ok) throw new Error('Gemini ' + g.status + ' ' + gt.slice(0, 300));
    return JSON.parse(JSON.parse(gt).candidates[0].content.parts[0].text);
  }
  if (!process.env.GITHUB_TOKEN) throw new Error('Tidak ada GEMINI_API_KEY maupun GITHUB_TOKEN');
  const r = await fetch('https://models.github.ai/inference/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'openai/gpt-4o-mini', temperature: 0.7, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error('LLM ' + r.status + ' ' + txt.slice(0, 300));
  let j; try { j = JSON.parse(txt); } catch { throw new Error('LLM balasan bukan JSON [' + r.status + ' ' + r.headers.get('content-type') + ']: ' + txt.slice(0, 300)); }
  return JSON.parse(j.choices[0].message.content);
}

const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
mkdirSync(path.join(root, 'posts'), { recursive: true });
mkdirSync(path.join(root, 'data/tmp'), { recursive: true });
let made = 0; const baru = [];
// Maks gambar AI per bulan: 140 x US$0,007 = di bawah US$1
let aiUsed = posted.filter((p) => p.ai && p.day.slice(0, 7) === today.slice(0, 7)).length;
const AI_MAX = +(process.env.AI_MAX_PER_MONTH || 140);
for (const c of fresh.slice(0, 12)) {
  if (made >= MAX_PER_RUN || doneToday + made >= DAILY_CAP) break;
  try {
    const rw = await rewrite(c);
    if (!rw?.relevan || !rw.headline) continue;
    if (jac(tok(rw.headline), tok(c.title)) > 0.7) { console.log('headline terlalu mirip judul asli, lewati:', c.title); continue; }
    const d = new Date(c.date), dateLabel = `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
    const stamp = wib.toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const file = `posts/${stamp}-${c.sourceId}-${made + 1}.jpg`;
    let credit = 'Ilustrasi: UsahaMudah', mode = 'foto', img, photoId;
    // tata letak bergiliran: tidak pernah sama dengan kartu sebelumnya
    const terakhir = [...posted, ...baru].reverse().find((p) => p.layout !== undefined);
    const layout = terakhir ? (terakhir.layout + 1) % 4 : (posted.length % 4); // selalu coba foto asli dulu; grafis hanya cadangan
    if (mode === 'foto') {
      img = path.join(root, 'data/tmp/foto.jpg');
      const hit = (await sourcePhoto(c, img)) || (await pickPhoto(rw.foto || [], img, fotoDipakai)) || (aiUsed < AI_MAX && await aiPhoto(rw.foto || [], img).catch((e) => (console.log(e.message), null)));
      if (hit?.license === 'AI') aiUsed++;
      if (hit) { credit = hit.credit; photoId = hit.id; }
      else mode = 'grafis'; // tanpa foto bebas: kartu grafis (angka besar, atau teks saja bila tidak ada angka)
    }
    renderCard({ layout, mode, headline: rw.headline, big: rw.big, bigLabel: rw.bigLabel, source: c.source, dateLabel, img, credit, icon: rw.ikon }, path.join(root, file));
    const plain = rw.headline.replace(/\*/g, '');
    const caption = `${plain}\n\n${rw.poin}\n\nSumber berita: ${c.source}\n${c.link}\n${credit}\n\n— UsahaMudah: SOP & template usaha yang mudah.\n#UMKM #BeritaBisnis #UsahaMudah #EkonomiIndonesia #BisnisIndonesia`.slice(0, 2200);
    writeFileSync(path.join(root, file.replace('.jpg', '.txt')), caption);
    const entri = { at: new Date().toISOString(), day: today, title: c.title, link: c.link, source: c.source, file, layout, photoId, ai: credit.startsWith('Ilustrasi AI'), status: MODE === 'live' ? 'pending' : 'draft' };
    posted.push(entri); baru.push(entri);
    made++; console.log('DIBUAT', file, '|', plain);
  } catch (e) { console.error('gagal:', c.title, e.message); }
}
writeFileSync(path.join(root, 'data/posted.json'), JSON.stringify(posted, null, 1));
console.log(`Selesai: ${made} kartu baru (mode ${MODE}).`);
