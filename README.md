# AquaWatch — Dashboard Supabase Realtime

Dashboard React + Vite yang disesuaikan dengan tabel Supabase milik Anda: `public.pasta`.

## Jalankan lokal
Pastikan Node.js 18+ terpasang.

```bash
npm install
npm run dev
```

Buka alamat lokal yang ditampilkan Vite, biasanya http://localhost:5173.

## Pemetaan kolom dari tabel `pasta`
Disesuaikan dari screenshot Table Editor yang dikirim:

| Kolom Supabase | Dipakai sebagai |
|---|---|
| `id` | ID pembacaan |
| `created_at` | Waktu pembacaan |
| `distance_cm` | Jarak sensor ke permukaan air (cm) |
| `water_raw` | Nilai mentah sensor |
| `water_percent` | Level air (%) dan persentase sensor (%) |
| `level` | Status teks jika berisi PENUH / RENDAH / NORMAL / ERR |
| `buzzer` | Tersedia di tabel, belum dipakai untuk menentukan status |
| `jarak` | Kolom tambahan; dashboard memakai `distance_cm` |

**Catatan penting:** screenshot memperlihatkan `water_percent` bernilai 0 pada baris yang tampak, dan `level` bernilai NULL. Karena itu, dashboard akan menampilkan 0% jika nilai tersebut memang 0; ia tidak bisa menyimpulkan persentase yang benar dari `distance_cm` tanpa mengetahui tinggi wadah dan kalibrasi sensor. Saat `level` kosong, status dihitung dari `water_percent` (RENDAH ≤ 20%, PENUH ≥ 90%, selain itu NORMAL).

Jika `water_percent` ternyata bukan persentase level air, beri tahu rumus konversi atau tinggi wadah agar mapping dapat diperbaiki.

## Aktifkan Realtime dan akses baca
1. Buka Supabase Dashboard → SQL Editor.
2. Jalankan isi `supabase/schema.sql`.
3. Script menambahkan izin SELECT untuk role anon/authenticated, policy baca bernama `Dashboard can read pasta` (jika belum ada), dan memasukkan `public.pasta` ke publication `supabase_realtime` (jika belum ada).
4. Jangan menaruh `service_role` key di browser. Publishable key memang untuk frontend publik; akses tetap dibatasi RLS.

## Cara kerja
Saat halaman dibuka, aplikasi mengambil 36 baris terbaru dari `public.pasta`, lalu berlangganan event INSERT, UPDATE, DELETE melalui Supabase Realtime. Grafik dan kartu metrik diperbarui ketika ada perubahan.

## Build
```bash
npm run build
```
Folder `dist/` siap untuk deployment ke Vercel/Netlify. Atur environment variables yang sama pada platform deployment.

## Deploy ke Netlify
1. Upload folder project ini ke GitHub, lalu pilih **Add new site → Import an existing project** di Netlify.
2. Build command: `npm run build`; Publish directory: `dist` (sudah diatur dalam `netlify.toml`).
3. Di Site configuration → Environment variables, tambahkan:
   - `VITE_SUPABASE_URL` = URL proyek Supabase Anda
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key proyek Anda
   - `VITE_SUPABASE_TABLE` = `pasta`
4. Deploy / trigger deploy ulang setelah mengisi environment variables.

Jangan gunakan `service_role` key di frontend. Gunakan publishable key dan RLS.
