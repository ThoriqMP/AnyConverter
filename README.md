# AnyConverter — BCA e-Statement PDF to Accounting Excel Converter

Aplikasi web *production-ready* untuk mengonversi dokumen PDF **e-Statement Rekening Giro & Tahapan BCA** (1 halaman maupun multi-halaman) menjadi file Excel (`.xlsx`) berformat pembukuan/jurnal akuntansi siap pakai.

Dirancang dengan arsitektur **1 User = 1 Personal Workspace** yang terisolasi ketat menggunakan **Supabase Row Level Security (RLS)** dan siap di-deploy ke **Vercel**.

---

## Fitur Utama

- **Parser PDF BCA Berbasis Koordinat X/Y (`pdfjs-dist` + `decimal.js`):**
  - Ekstraksi metadata otomatis: `NO. REKENING`, `NAMA NASABAH`, `PERIODE`, dan `MATA UANG`.
  - Pemotongan header berulang halaman 2 dst, kotak `CATATAN:`, serta footer halaman.
  - Penggabungan deskripsi multi-baris (3–6 baris per transaksi) dengan spasi tunggal bersih.
  - Pemisahan otomatis **Debit (`DB`)** vs **Kredit** dan rekonsiliasi saldo berjalan dengan presisi penuh (`NUMERIC(18, 2)` & `Decimal.js`).
- **Auto-Classification Rules Engine:**
  - Kamus aturan klasifikasi per workspace (terurut berdasarkan prioritas) yang otomatis mengisi **Klasifikasi Akun** dan **Keterangan**.
  - Tombol **"Simpan Aturan"** langsung dari baris transaksi di halaman Review untuk memperkaya kamus sekaligus menerapkan ke transaksi serupa pada dokumen yang sedang dibuka.
- **Generator Excel Akuntansi (`ExcelJS`):**
  - Header 2 baris (*merged*) biru pastel (`#D9E1F2`) + AutoFilter `A2:H2` + Freeze Pane `ySplit: 3`.
  - Baris `SALDO AWAL` highlight kuning krem (`#FFF2CC`).
  - Rumus saldo berjalan dinamis di Excel (`=F3-D4+E4`, dst.).
  - Excel Data Validation Dropdown di kolom `G` (`Piutang, Persediaan, Aset Tetap, Utang, Modal, Pendapatan, Beban`).
- **Direct-to-Supabase Storage Upload (Vercel-Safe):**
  - PDF diunggah langsung dari browser ke private bucket `bca-statements/{user_id}/...` untuk menghindari batas payload 4.5 MB Vercel Serverless Functions.

---

## Panduan Konfigurasi Supabase Dashboard

### 1. Buat Project Supabase Baru
1. Buka [Supabase Dashboard](https://supabase.com/dashboard) dan klik **New Project**.
2. Catat **Project URL**, **anon public key**, dan **service_role key** di menu **Project Settings → API**.

### 2. Jalankan SQL Migration
1. Buka **SQL Editor** di Supabase Dashboard.
2. Salin seluruh isi file [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) lalu klik **Run**.
3. Migration ini otomatis membuat:
   - 4 tabel: `workspaces`, `mapping_rules`, `statements`, `statement_transactions` (`NUMERIC(18, 2)` untuk semua nominal).
   - Database trigger `on_auth_user_created` (`handle_new_user`) untuk auto-provisioning 1 Personal Workspace + aturan klasifikasi bawaan saat user mendaftar.
   - Strict RLS Policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) pada keempat tabel.
   - Private Storage Bucket `bca-statements` beserta Storage RLS Policies per folder `{auth.uid()}/*`.

### 3. Konfigurasi Authentication
1. Buka **Authentication → Providers → Email**.
2. Pastikan **Enable Email provider** aktif.
3. (Opsional untuk pengembangan/testing cepat) Anda dapat menonaktifkan **Confirm email** jika ingin user langsung masuk ke `/dashboard` setelah registrasi tanpa verifikasi inbox.
4. Di **Authentication → URL Configuration**, set **Site URL** ke domain Vercel Anda (misal `https://anyconverter.vercel.app`) dan tambahkan `http://localhost:3000/**` pada **Redirect URLs**.

---

## Pengembangan Lokal (Tanpa Supabase)

Di lingkungan lokal, **AnyConverter** otomatis berjalan dalam **Local Dev Mode** selama `.env.local` tidak diisi kredensial Supabase (data & file PDF disimpan sementara di folder `.local-dev/`):

```bash
# 1. Install dependencies (jika belum)
npm install

# 2. Jalankan unit test parser & Excel exporter
npm run test:core

# 3. Jalankan dev server langsung tanpa setup Supabase
npm run dev
```

Buka `http://localhost:3000` — aplikasi akan langsung masuk ke **Local Dev Workspace** (`/dashboard`).

Jika ingin menguji dengan Supabase di lokal, salin `.env.example` menjadi `.env.local` dan isi kredensial Supabase Anda.

---

## Panduan Deployment ke Vercel

1. Push repository ini ke GitHub / GitLab / Bitbucket.
2. Buka [Vercel Dashboard](https://vercel.com/new) dan klik **Import Project**.
3. Pilih repository **AnyConverter** (Framework Preset: **Next.js**).
4. Tambahkan **Environment Variables** berikut di Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Klik **Deploy**.
6. Setelah deployment selesai, perbarui **Site URL** di Supabase Dashboard (**Authentication → URL Configuration**) dengan URL produksi Vercel Anda.
