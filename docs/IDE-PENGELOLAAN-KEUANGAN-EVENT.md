# Ide Pengelolaan Keuangan per Event

**Status:** Ide untuk pembahasan/pengembangan mendatang — belum diimplementasikan dan belum menjadi spesifikasi final.  
**Dicatat:** 18 November 2026.

Dokumen ini mencatat konsep awal agar pengelola dan AI/kontributor lain dapat meninjaunya bersama. Jangan menganggap fitur sudah tersedia, mengubah kode berdasarkan catatan ini tanpa persetujuan, atau mengubah perilaku Admin Event yang ada.

## Tujuan

Menambahkan akses **Keuangan** pada kartu Event di Admin Event, dengan pola aksi/popup yang konsisten dengan kelola pengisi acara, partner, dokumentasi, edit, dan hapus. Akses tersedia untuk Event **Mendatang** maupun **Selesai**. Event gratis tetap dapat memiliki pengeluaran dan pendapatan non-tiket.

## Konsep tampilan

- Tambahkan aksi berikon dompet/keuangan dengan label yang mudah dikenali dan tetap nyaman ditekan di layar ponsel.
- Buka popup/panel **Keuangan Event** dengan nama Event dan ringkasan:
  - Pendapatan
  - Pengeluaran
  - Surplus/defisit (pendapatan dikurangi pengeluaran)
  - Kas awal dan saldo kas, ditampilkan terpisah dari pendapatan
- Sediakan tab **Ringkasan** dan **Transaksi**, serta tombol **Tambah Transaksi**.
- Daftar transaksi menampilkan jenis, kategori, nominal, tanggal, metode pembayaran, dan menu tindakan.
- Form transaksi menyediakan jenis pendapatan/pengeluaran, kategori, nominal, tanggal, metode pembayaran, catatan, serta bukti opsional seperti foto struk.
- Pendapatan dan pengeluaran manual dapat dilihat dan diedit. Penghapusan sebaiknya berupa pembatalan dengan konfirmasi dan jejak perubahan agar riwayat keuangan tidak hilang tanpa jejak.

## Sumber pendapatan

### Tiket

Penjualan tiket berbayar yang telah **Lunas** diharapkan otomatis menjadi pendapatan Event, tanpa dicatat ulang:

- Order pembayaran manual yang disetujui Admin Tiket dan berubah menjadi `Lunas`.
- Order Midtrans yang tervalidasi berhasil dan berubah menjadi `Lunas`.
- Tiket OTS hanya dihitung setelah status pembayarannya dikonfirmasi.
- Order yang masih menunggu pembayaran/verifikasi, ditolak, kedaluwarsa, atau dibatalkan tidak dihitung.
- Free Pass tidak dihitung sebagai pendapatan.
- Pendapatan otomatis harus tertaut ke order/tiket sumber dan tidak dapat diedit atau dihapus dari CRUD transaksi manual, untuk mencegah duplikasi dan menjaga angka mengikuti data ticketing.

Perlakuan refund, partial refund, chargeback, dan transaksi Midtrans yang memerlukan pemeriksaan Admin perlu ditentukan sebelum implementasi. Jangan tetap menganggap nilai sebagai pendapatan bersih jika dana telah dikembalikan.

### Non-tiket

Pendapatan selain tiket dicatat manual, misalnya sponsor/kontribusi partner berupa uang, merchandise, donasi, atau pendapatan lain-lain. Kontribusi barang/jasa bukan pendapatan tunai kecuali ada keputusan pencatatan khusus.

## Sumber pengeluaran

Pengeluaran dicatat manual, misalnya sewa venue, honor pengisi acara/MC/kru, transportasi dan akomodasi, konsumsi, sound/lighting/perlengkapan, dokumentasi/desain/cetak, promosi, biaya layanan pembayaran, dan kategori lain-lain.

## Kas awal dan saldo

- Kas awal adalah saldo yang tersedia sebelum transaksi Event, bukan pendapatan Event.
- Kas awal sebaiknya dicatat terpisah dan opsional.
- Saldo kas dihitung dari kas awal ditambah pemasukan tunai dikurangi pengeluaran tunai. Saldo bank/non-tunai perlu dibedakan atau ditampilkan terpisah agar tidak disalahartikan sebagai uang tunai yang tersedia.
- Surplus/defisit Event tetap dihitung dari seluruh pendapatan dikurangi seluruh pengeluaran; kas awal tidak masuk ke perhitungan pendapatan.

## Hak akses dan hal yang perlu diputuskan

- Data keuangan harus dibatasi untuk role yang secara eksplisit berwenang; jangan otomatis membuka akses hanya karena role dapat mengelola Event.
- Tentukan role yang boleh melihat, menambah, mengedit, membatalkan transaksi, dan mengubah kas awal.
- Tentukan apakah bukti transaksi memakai Storage privat dan bagaimana akses serta retensinya.
- Tentukan perlakuan biaya platform, potongan voucher, biaya tambahan, refund/chargeback, dan tanggal pengakuan pendapatan tiket.
- Tentukan apakah tahap awal hanya mencakup transaksi aktual dan kas awal. Anggaran rencana dapat ditambahkan kemudian agar versi awal tetap sederhana.

## Batas implementasi saat ini

Belum ada perubahan kode, schema, migration, menu, atau perilaku ticketing berdasarkan dokumen ini. Catatan ini adalah bahan diskusi; audit teknis dan persetujuan kebutuhan harus dilakukan sebelum implementasi.
