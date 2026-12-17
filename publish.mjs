// Publikasi kartu berstatus "pending" ke Instagram lewat Graph API. Dijalankan HANYA bila POST_MODE=live.
// Env wajib: IG_TOKEN, IG_USER_ID, GITHUB_REPOSITORY (otomatis di Actions). Token milik user, disimpan di GitHub Secrets.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './lib/card.mjs';

if (process.env.POST_MODE !== 'live') { console.log('POST_MODE bukan live: tidak memposting.'); process.exit(0); }
const { IG_TOKEN, IG_USER_ID, GITHUB_REPOSITORY } = process.env;
if (!IG_TOKEN || !IG_USER_ID) { console.log('IG_TOKEN / IG_USER_ID belum diisi: tidak memposting.'); process.exit(0); }
const G = 'https://graph.facebook.com/v21.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (url, body) => {
  const r = await fetch(url, body ? { method: 'POST', body: new URLSearchParams({ ...body, access_token: IG_TOKEN }) } : undefined);
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j;
};
const f = path.join(root, 'data/posted.json');
const posted = JSON.parse(readFileSync(f, 'utf8'));
for (const p of posted.filter((x) => x.status === 'pending')) {
  try {
    const caption = readFileSync(path.join(root, p.file.replace('.jpg', '.txt')), 'utf8');
    const image_url = `https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/main/${p.file}`;
    let c; for (let i = 0; i < 6; i++) { try { c = await call(`${G}/${IG_USER_ID}/media`, { image_url, caption }); break; } catch (e) { if (i === 5) throw e; await sleep(15000); } }
    for (let i = 0; i < 12; i++) { const s = await call(`${G}/${c.id}?fields=status_code&access_token=${encodeURIComponent(IG_TOKEN)}`); if (s.status_code === 'FINISHED') break; if (s.status_code === 'ERROR') throw new Error('container ERROR'); await sleep(5000); }
    const pub = await call(`${G}/${IG_USER_ID}/media_publish`, { creation_id: c.id });
    p.status = 'posted'; p.igId = pub.id; console.log('TERPOSTING', p.file, pub.id);
  } catch (e) { p.status = 'failed'; p.error = e.message; console.error('GAGAL posting', p.file, e.message); }
  writeFileSync(f, JSON.stringify(posted, null, 1));
}
