# Panduan Setup Backend Google Apps Script (El-Roomey Travel Admin Analytics)

## Struktur Tab Google Sheets
Pastikan Spreadsheet booking Anda memiliki nama tab utama yang tepat (tab lain akan dibuat otomatis oleh sistem):
1. **`DATA ORDER ELROOMEY`** — Data booking pelanggan (Kolom `A` s/d `N` dipertahankan utuh; kolom `O` berisi `Booking ID` unik).
2. **`ADMIN FINANCE`** — Dibuat otomatis jika belum ada (`BOOKING ID`, `HARGA JUAL`, `BIAYA VENDOR`, `MARGIN`, `STATUS BOOKING`, dst.).
3. **`MONTHLY REPORT`** — Dibuat otomatis untuk arsip laporan bulanan.
4. **`SETTINGS`** — Dibuat otomatis untuk pengaturan ambang batas Seasonality & laporan otomatis.

## Langkah Deployment
1. Buka Google Spreadsheet booking El-Roomey Travel.
2. Pastikan tab pertama bernama **`DATA ORDER ELROOMEY`**.
3. Klik menu **Extensions -> Apps Script**.
4. Salin seluruh isi file `google-apps-script/Code.gs` ke editor Apps Script.
5. Pada fungsi `setupAdminCredentials()`, ubah `username` dan `password` sesuai keinginan Anda.
6. Pilih fungsi `setupAdminCredentials` di toolbar atas editor Apps Script, lalu klik **Run** (sekali saja) dan berikan izin (*Authorize*).
   - Setelah berhasil, hapus/ganti password plaintext pada kode `Code.gs` di editor Apps Script agar tidak tersimpan di script; hash SHA-256 + salt sudah tersimpan di `Script Properties`.
7. Pilih fungsi `initializeElroomeySystem` lalu klik **Run** (sekali saja) untuk membuat tab `ADMIN FINANCE`, `MONTHLY REPORT`, dan `SETTINGS`. (Tidak ada trigger otomatis bulanan; laporan dibuat manual oleh admin melalui tombol **Generate Report** di Dashboard).
8. Klik **Deploy -> Manage deployments -> Edit (ikon pensil) -> Version: New version -> Deploy**.
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
9. Gunakan URL Web App `/exec` yang sama (atau update di menu **Settings** di `admin.html` jika Anda membuat deployment baru).

## Catatan Penting
- Alur form booking pelanggan di `index.html` (`doPost` tanpa `action`) tetap berjalan 100% tanpa perubahan.
- Data booking lama tetap aman dan otomatis diberikan `Booking ID` unik berbasis tanggal + UUID (bukan nomor baris) saat pertama kali disinkronkan.
- Margin dihitung otomatis (`HARGA JUAL - BIAYA VENDOR`) baik di Google Sheets maupun di Dashboard.
