# Rancangan Awal Keuangan Event

**Status:** Bahan audit dan diskusi saja. Belum menjadi spesifikasi final dan belum diimplementasikan.
**Diperbarui:** 19 Desember 2026.

> Jangan mulai coding, mengubah database, membuat migration, atau mengubah alur ticketing berdasarkan dokumen ini tanpa persetujuan eksplisit.

## Ringkasan

- Fitur direncanakan di **Admin Event → Lainnya**.
- Audit codebase belum menemukan modul atau skema Keuangan Event.
- Ticketing sebaiknya menjadi sumber ringkasan baca-saja terlebih dahulu, bukan transaksi yang dimasukkan ulang secara manual.
- Akses Bendahara perlu dibatasi per event agar tidak memberi akses penuh ke seluruh Admin Event.
- Dana talangan dapat dipilih per transaksi sebagai **talangan yang harus dikembalikan** atau **kontribusi sukarela**. Keputusan ini sudah dikonfirmasi pengguna.
- Rancangan lain di bawah masih berupa rekomendasi, bukan keputusan operasional.

## 1. Temuan dari sistem saat ini

- Menu Admin Event dan akses section berada di [`AdminPage.tsx`](../src/pages/admin/AdminPage.tsx). Menu **Lainnya** saat ini berisi pengelolaan akun Admin Tiket/QR dan Arsip Proposal Event.
- Role yang ditemukan meliputi Admin Penuh, Admin Event, Admin Open Mic, Admin Tiket, dan Admin QR. Scope per event sudah dipakai untuk Admin Tiket/QR, tetapi belum ada role keuangan. Lihat [`auth.tsx`](../src/lib/auth.tsx), [`AdminAccountsPage.tsx`](../src/pages/admin/AdminAccountsPage.tsx), dan [`admin-manage-admins`](../supabase/functions/admin-manage-admins/index.ts).
- Ticketing memiliki kanal `online`, `ots`, `community`, dan `free_pass`. Total order dapat mencakup harga tiket, diskon, dan biaya tambahan; nilainya tidak otomatis sama dengan dana bersih yang diterima event.
- Pembayaran online manual meminta pembayaran penuh sesuai total order. Alur ini tidak mendukung DP/cicilan tiket. OTS/komunitas memiliki konfirmasi pembayaran tersendiri, bukan pencatatan cicilan. Lihat [`TicketSalesReportPage.tsx`](../src/pages/admin/TicketSalesReportPage.tsx) dan migration ticketing terkait.
- Data Midtrans yang ditinjau menyimpan status transaksi termasuk refund/chargeback, tetapi tidak menyediakan settlement bersih atau jumlah refund aktual untuk menghitung dana bersih secara langsung.
- Data kemitraan/sponsor yang ada mencatat hubungan dan catatan, bukan nominal komitmen atau pembayaran.
- Temuan ini berasal dari codebase dan migration lokal; schema maupun data database production tidak diperiksa.

## 2. Rancangan sistem yang disarankan

Pisahkan tiga konsep agar angka dashboard tidak tercampur:

1. **Komitmen atau kewajiban** — misalnya janji sponsor dan tagihan vendor.
2. **Pendapatan atau pengeluaran event** — nilai yang menjadi pendapatan atau biaya event.
3. **Pergerakan kas** — uang yang benar-benar diterima atau dibayar, termasuk cicilan dan pengembalian talangan.

Dengan pemisahan ini, janji sponsor bukan uang masuk, tagihan belum dibayar bukan kas keluar, dan settlement tiket bukan pendapatan kedua setelah penjualan tiket dihitung.

## 3. Modul dan halaman yang dipertimbangkan

Semua halaman harus jelas menunjukkan event yang sedang dibuka.

- **Dashboard:** pemasukan, pengeluaran, saldo kas, tagihan, talangan, dan anggaran dengan definisi tiap angka.
- **Pemasukan:** sponsor, donasi, merchandise, pemasukan lain, serta ringkasan tiket dari sistem ticketing.
- **Pengeluaran:** kategori, penerima/vendor, kewajiban, status pembayaran, dan bukti.
- **Anggaran:** anggaran total/per kategori dibandingkan dengan biaya yang terjadi dan komitmen biaya.
- **Pembayaran:** DP, cicilan, pelunasan, penerimaan sponsor, dan pengembalian talangan.
- **Rekonsiliasi tiket:** perbandingan nilai order dengan penerimaan atau settlement aktual.
- **Laporan dan riwayat aktivitas:** ringkasan event, bukti perubahan, serta siapa yang membuat atau menyetujui catatan.

## 4. Alur transaksi dan definisi angka

### Pemasukan

- Sponsor yang berkomitmen dicatat terpisah dari dana yang sudah diterima. Penerimaan dapat dibayar bertahap dan mengurangi sisa tagihan.
- Donasi, merchandise, dan pemasukan lain dicatat sebagai transaksi dengan tanggal, nominal, metode, serta bukti bila tersedia.
- Penjualan tiket ditampilkan dari ticketing, tidak dimasukkan lagi sebagai pemasukan manual.

### Pengeluaran dan pembayaran bertahap

- Satu tagihan/biaya menjadi satu catatan kewajiban.
- DP, cicilan, dan pelunasan menjadi beberapa pembayaran yang mengacu ke kewajiban yang sama, bukan beberapa pengeluaran terpisah.
- Pengembalian dana talangan yang sudah dicatat sebagai biaya event mengurangi utang kepada panitia; pengembalian tersebut bukan pengeluaran event kedua.
- Kontribusi sukarela dicatat berbeda dari talangan yang wajib dikembalikan.

### Pembatalan, refund, dan saldo

- Refund/pembatalan harus merujuk ke transaksi asal, mencatat nominal aktual, tanggal, alasan, status, dan bukti.
- Status refund/chargeback dari ticketing saja tidak membuktikan jumlah dana yang dikembalikan.
- Saldo awal dicatat sebagai saldo pembukaan, bukan pemasukan. Saldo kas akhir dihitung dari saldo awal ditambah penerimaan kas aktual dikurangi pembayaran kas aktual.
- Transfer antar kas/rekening bukan pemasukan atau pengeluaran baru.

### Angka dashboard yang perlu dibedakan

- **Nilai order tiket:** nilai transaksi yang memenuhi status lunas/terkonfirmasi menurut aturan laporan ticketing.
- **Penerimaan tiket aktual:** dana yang benar-benar diterima atau settlement yang sudah masuk.
- **Tagihan belum dibayar:** kewajiban yang belum dilunasi, bukan kas keluar.
- **Sisa komitmen sponsor:** komitmen dikurangi penerimaan yang sudah diterima.
- **Pengeluaran dibayar:** jumlah pembayaran yang benar-benar dilakukan.
- **Saldo kas:** saldo awal ditambah penerimaan kas dikurangi pembayaran kas dan refund aktual.
- **Laba/rugi:** pendapatan event dikurangi biaya event; tidak sama dengan saldo kas dan tidak memasukkan saldo awal atau talangan yang merupakan utang.

Definisi final dan dasar laporan (kas, akrual, atau keduanya) masih perlu disepakati.

## 5. Role dan hak akses

Rekomendasi awal adalah role **Bendahara Event** dengan scope ke satu atau beberapa event tertentu.

| Role | Rekomendasi akses |
|---|---|
| Admin Penuh | Akses seluruh event dan laporan gabungan |
| Admin Event | Tetap menggunakan akses yang ada; jangan otomatis memperluas akses keuangan tanpa keputusan |
| Bendahara Event | Akses keuangan hanya untuk event yang ditugaskan |
| Admin Tiket | Tidak otomatis mendapat akses keuangan karena mengelola ticketing |

Izin melihat, membuat, mengedit draft, menyetujui, membatalkan, mengakses bukti, dan melihat laporan lintas event sebaiknya dapat dibedakan. Transaksi yang sudah disetujui sebaiknya dikoreksi melalui pembatalan/reversal dengan jejak audit, bukan dihapus tanpa jejak.

## 6. Struktur data konseptual

Belum ada skema yang dibuat. Entitas yang dapat dipertimbangkan setelah kebutuhan disetujui:

- **Kategori keuangan:** kategori bawaan dan kategori khusus event.
- **Item keuangan:** komitmen sponsor, kewajiban vendor, atau catatan pemasukan/pengeluaran; selalu terkait ke `event_id`.
- **Pembayaran:** penerimaan/pembayaran aktual. Satu item dapat memiliki banyak pembayaran untuk cicilan.
- **Anggaran:** anggaran per event dan kategori.
- **Kas/rekening:** saldo awal dan pergerakan per akun.
- **Bukti transaksi:** metadata file pada storage privat.
- **Riwayat aktivitas:** pembuat, penyetuju, perubahan, dan pembatalan.

Hubungan ke ticketing perlu memakai referensi sumber unik agar satu order tidak tercatat dua kali. Semua tabel keuangan perlu pembatasan akses per event.

## 7. Integrasi ticketing

Rekomendasi tahap awal: baca data ticketing untuk ringkasan dan rekonsiliasi, tanpa mengubah proses order atau membuat pemasukan tiket manual baru.

- Gunakan filter status pada laporan ticketing yang sudah berjalan; Free Pass tidak dihitung sebagai penjualan berbayar.
- Nilai order mencerminkan checkout dan belum tentu dana bersih penyelenggara.
- Status OTS/komunitas perlu dibaca sesuai aturan konfirmasi yang sudah digunakan laporan.
- Untuk pembayaran online, bedakan order lunas dari settlement bank yang benar-benar masuk.
- Jika settlement dicatat kemudian, perlakukan sebagai perpindahan/rekonsiliasi dana tiket, bukan pemasukan tiket kedua.
- Refund dan chargeback harus direkonsiliasi menggunakan nominal aktual, bukan hanya status transaksi.

Referensi implementasi saat ini: [`TicketSalesReportPage.tsx`](../src/pages/admin/TicketSalesReportPage.tsx), [`ticketing-admin`](../supabase/functions/ticketing-admin/index.ts), dan [`midtrans-notification`](../supabase/functions/midtrans-notification/index.ts).

## 8. UI/UX desktop dan mobile

- Tempatkan Keuangan Event di **Admin Event → Lainnya**.
- Tampilkan nama event secara jelas dan jangan membuka laporan gabungan sebagai tampilan default Bendahara.
- Mobile: ringkasan berupa kartu, daftar transaksi vertikal, filter sederhana, tombol tambah transaksi yang mudah dijangkau, serta unggah foto bukti dari kamera.
- Desktop: tabel transaksi dengan filter tanggal, kategori, status, dan penerima.
- Hindari tabel yang memaksa scroll horizontal di ponsel.
- Pisahkan realisasi yang sudah dibayar dari tagihan/komitmen yang belum dibayar.

## 9. Risiko dan mitigasi

| Risiko | Mitigasi yang disarankan |
|---|---|
| Penjualan tiket tercatat dua kali | Ticketing menjadi sumber terpisah; referensi order harus unik |
| Order dianggap sebagai dana bersih | Pisahkan nilai order, biaya, refund, dan settlement aktual |
| DP/pelunasan menggandakan biaya | Satu kewajiban dengan beberapa pembayaran |
| Pengembalian talangan menjadi biaya kedua | Catat sebagai pembayaran utang kepada panitia |
| Perubahan transaksi disetujui menghilangkan jejak | Kunci transaksi disetujui; gunakan reversal dan activity log |
| Akses lintas event | Validasi scope di backend/RLS dan akses bukti |
| Bukti hilang atau terbuka publik | Storage privat, tautan sementara, dan retensi yang ditentukan |
| Saldo tidak cocok | Saldo awal per akun dan rekonsiliasi berkala |
| Refund salah nominal | Catat transaksi refund terpisah dengan referensi ke transaksi asal |

## 10. Keputusan yang belum disepakati

Keputusan berikut masih terbuka; dokumen ini tidak menetapkannya:

1. **Dasar laporan:** kas, akrual/komitmen, atau keduanya.
2. **Sponsor belum membayar:** tampil sebagai piutang/komitmen pada dashboard atau hanya di daftar tagihan.
3. **Persetujuan:** transaksi apa yang wajib disetujui, siapa penyetuju, dan apakah ada batas nominal.
4. **Saldo awal:** satu saldo per event atau beberapa akun kas/rekening.
5. **Ticketing:** ringkasan baca-saja dan rekonsiliasi manual sebagai tahap awal, atau integrasi pencatatan lebih otomatis.
6. **Refund:** siapa yang boleh mencatat/menyetujui dan bukti apa yang diwajibkan.
7. **Laporan gabungan:** role yang boleh melihat keuangan seluruh event.

## Tahapan aman jika kelak disetujui

1. Sepakati keputusan bisnis dan definisi angka.
2. Rancang permission per event, skema, dan kebijakan bukti privat.
3. Uji pencatatan pemasukan/pengeluaran manual, cicilan, talangan, dan reversal tanpa mengubah ticketing.
4. Tambahkan ringkasan ticketing baca-saja dan uji rekonsiliasi agar tidak terjadi duplikasi.
5. Uji role, laporan, dan pengalaman mobile sebelum penerapan bertahap.

## Batas dokumen

Dokumen ini hanya catatan audit dan rancangan awal. Tidak ada perubahan kode, schema, migration, menu, ticketing, konfigurasi, atau database yang dilakukan untuk menyimpan rancangan ini.
