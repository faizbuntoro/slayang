# Kanvas Presentasi

Aplikasi presentasi ala Prezi di kanvas tak terbatas — dibangun dengan **Next.js (App Router) + TypeScript + React**, diimplementasi dari desain di `../project/`.

## Halaman

| Rute | Deskripsi |
| --- | --- |
| `/` | Landing page dengan demo kanvas interaktif (pan, zoom, jalur langkah) |
| `/dashboard` | Dasbor semua kanvas: buat, duplikat, hapus, ganti nama, filter status |
| `/kanvas?doc=<id>` | Editor kanvas penuh |

## Fitur editor

- Objek: kotak teks, teks bebas, kotak, lingkaran, gambar (unggah), bingkai
- Pan (seret), zoom (scroll), multi-select (Shift+klik / Shift+seret marquee)
- Pindah, ubah ukuran, putar (Shift = kelipatan 15°), snap + garis bantu
- Koneksi panah antar objek dengan label (klik dua kali untuk edit)
- Undo/redo (Ctrl+Z / Ctrl+Shift+Z), copy/paste/cut/duplikat (Ctrl+C/V/X/D, Alt+seret)
- Urutan lapisan (`[` / `]`, dengan Ctrl = paling depan/belakang)
- Font (Instrument Sans, Lora, Space Grotesk, Caveat) & warna per objek
- Jalur presentasi: simpan tampilan sebagai langkah, atau pakai Bingkai; urutkan dengan seret-lepas; thumbnail langsung
- Mode presentasi dengan animasi kamera sinematik (spasi/panah untuk navigasi)
- Rekam layar + mikrofon saat presentasi, unduh sebagai MP4/WebM
- Ekspor/impor dokumen sebagai JSON, simpan otomatis, tema gelap/terang

## Penyimpanan data

Saat ini semua data disimpan di **localStorage** browser (per perangkat, tanpa akun) —
lihat [lib/storage.ts](lib/storage.ts). Saat nanti dipublish untuk user umum,
lapisan ini yang diganti dengan API + database (mis. Vercel Postgres / Supabase)
plus auth (mis. Clerk / NextAuth) tanpa perlu mengubah framework.

## Menjalankan lokal

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # build produksi
```

## Deploy ke Vercel

1. Push folder repo ini ke GitHub/GitLab.
2. Di [vercel.com](https://vercel.com) → **Add New Project** → impor repo.
3. Set **Root Directory** ke `web` (karena proyek Next.js ada di subfolder).
4. Framework terdeteksi otomatis (Next.js) — tidak perlu konfigurasi lain. Deploy.

Atau lewat CLI: `npx vercel` dari dalam folder `web/`.
