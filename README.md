# Autopost berita bisnis UsahaMudah

Alur tiap run (6x sehari lewat GitHub Actions, maks 1 postingan per run, maks 6 per hari):
RSS (8 media) → saring relevan UMKM → buang duplikat & yang sudah diposting → LLM (GitHub Models, gratis) menulis ulang headline + caption → foto bebas (Pexels → Wikimedia, lisensi aman) atau kartu grafis angka → JPEG 1080x1350 di `posts/` → (mode live) posting via Instagram Graph API.

## Aktifkan (semua dilakukan user sendiri)
1. Buat repo GitHub **publik** (agar gambar punya URL publik gratis), unggah isi folder ini (termasuk `.github/`).
2. Settings → Actions → General → Workflow permissions: **Read and write**.
3. **Wajib untuk tulis-ulang headline:** key Gemini gratis dari aistudio.google.com/apikey → Secret `GEMINI_API_KEY`.
3b. (Disarankan) key foto gratis, simpan di Settings → Secrets → Actions: `PIXABAY_API_KEY` (pixabay.com/api/docs, key langsung muncul setelah login) dan/atau `UNSPLASH_ACCESS_KEY` (unsplash.com/developers). Pexels (`PEXELS_API_KEY`) juga didukung tapi pendaftaran key barunya sedang ditutup.
4. Jalankan manual: tab Actions → autopost-berita → Run workflow, mode `draft`. Cek hasil di folder `posts/` (gambar + .txt caption). Tidak ada yang terkirim ke Instagram.
5. Siap posting: siapkan IG Business/Creator + Facebook Page + app Meta (izin `instagram_basic`, `instagram_content_publish`, `pages_show_list`). Simpan Secrets `IG_TOKEN` (Page access token jangka panjang, tidak kedaluwarsa) dan `IG_USER_ID`. Lalu Settings → Variables → `POST_MODE` = `live`.
Kembali ke draf kapan saja: ubah `POST_MODE` jadi `draft` atau hapus variabelnya.

## Catatan
- Tanpa `IG_TOKEN`, mode live pun tidak memposting apa-apa.
- Foto Wikimedia hanya lisensi CC0 / domain publik / CC BY; kredit tercetak di kartu dan caption.
- Tes lokal: `FIXTURE=1 node run.mjs` (tanpa LLM, memakai `data/fixture-contoh.json`).
