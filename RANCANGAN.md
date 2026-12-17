# Autopost Berita Bisnis UsahaMudah — rancangan & status

## Alur (semua langkah tanpa biaya, belum ada yang diposting)
1. `node fetch.mjs` — tarik RSS 8 sumber (ANTARA, CNBC, CNN, detikFinance, Liputan6, Republika, Okezone*, Tempo*), saring kata kunci UMKM/usaha/harga/pajak/kebijakan, buang berita >36 jam, buang duplikat (kemiripan judul), skor, simpan `data/candidates.json`.
   *Okezone/Tempo: feed hidup tapi 0 lolos saring hari ini; Kontan, Bisnis.com, Kompas, Suara: URL RSS lama sudah 404/kosong.
2. Tulis ulang headline + poin caption dengan kata sendiri → `data/rewrites.json`. (Prototipe: ditulis Claude. Otomatis penuh butuh LLM, lihat opsi di bawah.)
3. `node build.mjs` — unduh foto, render kartu 1080×1350 via Chrome headless (palet & font UsahaMudah, logo Mudi), simpan `drafts/kartu-NN.png` + `kartu-NN.caption.txt` (sumber + tautan + kredit foto).
4. (Belum dibangun, menunggu keputusan) kirim ke Instagram Graph API: unggah PNG ke URL publik → `POST /{ig-user-id}/media` → `/media_publish`. Batas: 6 kartu/hari, kuota Meta 100 posting/24 jam jadi aman.

## Risiko foto (jujur)
Kredit ≠ izin. Foto detik/CNN/Liputan6/dll berhak cipta (fotografer/agensi). Memakainya di akun komersial tanpa lisensi bisa berujung takedown DMCA/Meta, strike akun, atau somasi. Kartu draf sekarang memakai foto artikel HANYA untuk pratinjau desain; jangan diposting dulu. Foto RSS juga kecil (360–800 px) dan sebagian ada watermark.

Opsi foto (keputusan user):
- A. Lisensi bebas: Unsplash/Pexels (API gratis, perlu key kamu sendiri; kurang relevan untuk berita spesifik), Wikimedia Commons CC (perlu atribusi; bagus untuk tokoh/gedung/lembaga).
- B. Foto resmi instansi/siaran pers (BI, Kemendag, Kemenkop, OJK) — cek syarat pakainya per situs; sering boleh dengan kredit.
- C. Gambar buatan sendiri: ilustrasi gaya Mudi/grafik angka (aman 100%, konsisten merek, tanpa risiko).
- D. Foto artikel dengan kredit — risiko tetap ada; hanya kalau user sadar & menerima risiko. Paling aman lewat izin tertulis ke redaksi.
Saran: kombinasi B + C (+ A untuk ilustratif), D dihindari.

## Penjadwalan & biaya (pilih sebelum otomatis)
| Opsi | Biaya | Catatan |
|---|---|---|
| GitHub Actions cron (repo privat/publik kecil) | Gratis (2.000 mnt/bln privat, tak terbatas publik) | Cocok: Node + Chrome tersedia di runner; commit PNG ke repo → URL publik via raw/Pages. Saran utama. |
| Vercel Cron di `sopku/` | Hobby: 2 cron, 1×/hari, dilarang komersial | Tidak disarankan (situs komersial). |
| VPS | Berbayar | Ditunda. |
| Laptop + scheduled task | Gratis | Hanya jalan saat Mac menyala. |
Rewrite otomatis: (1) LLM API berbayar murah (±Rp 1–3 ribu/hari untuk 6 headline, butuh key milik user), atau (2) tetap semi-manual: Claude/user menulis headline sekali sehari. Hosting gambar: GitHub Pages/Vercel Blob gratis tier.

## Yang harus dikerjakan user sendiri
1. Ubah IG @usahamudah.id jadi Business/Creator.
2. Buat/hubungkan Facebook Page, tautkan ke IG tersebut.
3. Buat app di developers.facebook.com, tambahkan produk Instagram Graph API, izin `instagram_basic`, `instagram_content_publish`, `pages_show_list`.
4. Hasilkan long-lived access token + catat IG user id; simpan sebagai GitHub Secret (`IG_TOKEN`, `IG_USER_ID`) — jangan dikirim ke chat.
5. Putuskan: sumber foto (A/B/C/D), penjadwalan, rewrite semi-manual atau LLM.
6. Tinjau draf 7 kartu, lalu setujui sebelum mode posting otomatis diaktifkan.
