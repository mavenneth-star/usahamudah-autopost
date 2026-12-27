// Uji sekali: 1 ilustrasi Recraft -> 1 kartu. Bila file uji-post ada: posting kartu itu ke Instagram.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { renderCard } from './lib/card.mjs';
const FILE = 'posts/uji-emas-ai.jpg', TXT = 'posts/uji-emas-ai.txt';
if (!existsSync('uji-post')) {
  const r = await fetch('https://openrouter.ai/api/v1/images', { method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.OPENROUTER_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'recraft/recraft-v4.1-flash', aspect_ratio: '4:5', n: 1,
      prompt: 'Editorial stock-style photo: a neat stack of plain gold bars and a few gold coins on a dark wooden desk, warm side light, shallow depth of field, subject in the upper half, calm darker lower third. No text, no letters, no numbers, no logos, no brand names, no flags, no people.' }) });
  if (!r.ok) throw new Error('OpenRouter ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  mkdirSync('data/tmp', { recursive: true });
  writeFileSync('data/tmp/foto', Buffer.from(j.data[0].b64_json, 'base64'));
  writeFileSync('posts/uji-emas-ai-mentah.img', Buffer.from(j.data[0].b64_json, 'base64'));
  renderCard({ layout: 0, mode: 'foto', headline: 'Bank sentral diprediksi *borong emas hingga 700 ton* pada 2027', source: 'Liputan6', dateLabel: '27 Des 2026', img: process.cwd() + '/data/tmp/foto', credit: 'Ilustrasi AI: UsahaMudah' }, process.cwd() + '/' + FILE);
  writeFileSync(TXT, `Bank sentral diprediksi borong emas hingga 700 ton pada 2027\n\nPembelian oleh bank sentral disebut jadi salah satu penopang permintaan emas dunia. Buat kamu, ini gambaran salah satu faktor yang ikut memengaruhi harga emas, bukan ajakan membeli atau menjual.\n\nSumber berita: Liputan6\nhttps://www.liputan6.com/bisnis/read/8360227/bank-sentral-diprediksi-borong-emas-hingga-700-ton-pada-2027\nIlustrasi AI: UsahaMudah\n\n— UsahaMudah: SOP & template usaha yang mudah.\n#UMKM #BeritaBisnis #UsahaMudah #HargaEmas #EkonomiIndonesia`);
  console.log('kartu dibuat, biaya US$', j.usage?.cost ?? '?');
} else {
  if (existsSync('uji-terposting')) { console.log('sudah pernah diposting'); process.exit(0); }
  const { IG_TOKEN, IG_USER_ID, GITHUB_REPOSITORY, GITHUB_REF_NAME } = process.env;
  const G = 'https://graph.facebook.com/v21.0', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const call = async (url, body) => { const r = await fetch(url, body ? { method: 'POST', body: new URLSearchParams({ ...body, access_token: IG_TOKEN }) } : undefined); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j; };
  const c = await call(`${G}/${IG_USER_ID}/media`, { image_url: `https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/${GITHUB_REF_NAME}/${FILE}`, caption: readFileSync(TXT, 'utf8') });
  for (let i = 0; i < 12; i++) { const s = await call(`${G}/${c.id}?fields=status_code&access_token=${encodeURIComponent(IG_TOKEN)}`); if (s.status_code === 'FINISHED') break; if (s.status_code === 'ERROR') throw new Error('container ERROR'); await sleep(5000); }
  const pub = await call(`${G}/${IG_USER_ID}/media_publish`, { creation_id: c.id });
  writeFileSync('uji-terposting', pub.id); console.log('TERPOSTING', pub.id);
}
