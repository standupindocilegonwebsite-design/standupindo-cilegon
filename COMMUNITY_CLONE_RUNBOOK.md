# Runbook Clone Mandiri Komunitas

Panduan ini untuk membuat website komunitas baru yang mandiri sepenuhnya dari Standupindo Cilegon. Contoh: Standupindo Serang, Standupindo Rangkasbitung, dan Standupindo Pandeglang.

## Pembaruan dokumentasi 18 November 2026

Audit status migration di bawah tetap merupakan snapshot **1 November 2026**, bukan hasil audit ulang schema/ledger pada 18 November. Folder lokal sekarang berisi **130 file migration**; delapan file bertanggal 2–10 November ditambahkan setelah snapshot tersebut. Jumlah remote dan keadaan schema project sumber belum diverifikasi ulang. Karena itu, blocker baseline clone tetap berlaku sampai rekonsiliasi schema dan pengujian database kosong dilakukan.

Perubahan source aplikasi sejak catatan 2 November dirangkum pada bagian “Perubahan aplikasi 2–18 November 2026”. Clone harus memakai source dan migration yang sama versinya; daftar migration lokal bukan baseline yang otomatis aman untuk dijalankan.

## Status audit database 1 November 2026 (snapshot historis)

Audit ini bersifat dokumentasi dan tidak menjalankan SQL, tidak mengubah database, serta tidak mengubah kode aplikasi. Kesimpulan pada saat snapshot:

- **Aplikasi/frontend:** secara konsep dapat dijadikan template dengan fitur yang sama, tetapi masih memiliki fallback, SEO, API, Service Worker, dan Edge Function yang spesifik Cilegon.
- **Database:** belum ada satu baseline clone netral yang terbukti berhasil dari database Supabase kosong.
- **Migration:** terdapat 122 file migration, dua jalur fondasi yang tumpang tindih, pasangan migration dengan isi/fungsi yang sama, seed data Cilegon, dan patch yang tampaknya pernah dijalankan manual melalui SQL Editor.
- **Migration ledger Cilegon:** pemeriksaan read-only `supabase migration list --linked` menunjukkan 47 migration tercatat remote, sedangkan 75 dari 122 file lokal tidak tercatat remote. Ini bukan bukti 75 migration belum pernah diterapkan; sebagian dapat berasal dari SQL Editor/manual SQL atau sudah diserap ke perubahan lain. Jangan menyamakan status ledger dengan kondisi schema.
- **Provisioning:** `supabase/config.toml` sudah tersedia, tetapi belum ada bukti repository ini telah lulus `supabase db reset` dari nol dengan seluruh fitur aktif.
- **Validasi lokal:** pemeriksaan `supabase db dump --linked --schema public` belum dapat dilakukan di mesin ini karena Docker/Podman tidak tersedia. Audit berikutnya memerlukan environment teknis dengan Docker dan staging Supabase kosong.
- **Kesimpulan:** repository **belum boleh dipakai langsung untuk onboarding komunitas baru** dengan cara menjalankan seluruh folder migration atau menyalin SQL secara acak. Siapkan dan uji satu paket baseline canonical terlebih dahulu.

### Verdict audit SQL migration

Hasil pemeriksaan statis terhadap seluruh migration saat ini:

| Severity | Temuan | Dampak |
| --- | --- | --- |
| **BLOCKER** | `20261004090000_isolate_pwa_push_subscriptions.sql` mengubah `public.push_subscriptions`, tetapi tidak ditemukan migration lokal yang membuat tabel tersebut. | Database clone kosong dapat gagal sebelum fitur Push selesai dibuat. |
| **HIGH** | `20260912000000_restore_public_select_grants.sql` memberi grant kolom `featured_order`, sedangkan `20260912010000_add_komika_featured_order.sql` baru menambahkan kolom tersebut pada timestamp berikutnya. | Urutan timestamp canonical dapat gagal pada database kosong karena grant mereferensikan kolom yang belum ada. |
| **HIGH** | Dua fondasi schema dan beberapa pasangan migration lama/baru masih berada di folder yang sama. | Menjalankan seluruh folder dapat menghasilkan policy/schema berbeda atau error akibat objek sudah ada. |
| **HIGH** | Migration fondasi memasukkan seed data Cilegon; migration `20260903040009_create_admin_auth_user.sql` membuat akun/password admin Cilegon. | Clone dapat membawa data/credential sumber dan tidak netral. |
| **HIGH** | Policy awal memakai `TO authenticated USING (true) WITH CHECK (true)` sebelum hardening role diterapkan. | Jika urutan terpotong, member biasa dapat memperoleh akses management. |
| **MEDIUM** | Beberapa migration Storage melakukan `INSERT INTO storage.buckets` tanpa pola `ON CONFLICT`, dan ada bucket yang didefinisikan oleh jalur lama/baru. | Rerun manual dapat gagal atau menghasilkan konfigurasi bucket yang tidak konsisten. |
| **MEDIUM** | `20261002120000`, `20261003050000`, dan `20261006110000` memakai `pg_cron`; push juga memakai `pg_net` dan Vault. | Migration atau scheduler dapat gagal jika extension, Vault, secret, atau function belum tersedia. |
| **MEDIUM** | `20261010100000_update_community_logo.sql` mengisi path logo Cilegon; beberapa RPC/arsip/CCS juga memiliki teks atau aturan Cilegon. | Branding clone dapat kembali ke identitas sumber setelah migration dijalankan. |
| **MEDIUM** | Snapshot 1 November menunjukkan 122 file lokal tetapi hanya 47 record migration remote; 75 file lokal tidak punya record remote. | Tidak ada kepastian bahwa urutan file lokal merepresentasikan schema production pada snapshot tersebut. Lihat pembaruan 18 November untuk jumlah file lokal terbaru. |

**Kesimpulan audit:** migration saat ini **belum “benar dan siap clone”**. Fitur aplikasi dapat menjadi target clone, tetapi perlu paket migration canonical baru yang dibangun dari hasil rekonsiliasi schema production dan diuji dari database kosong. Jangan mengubah urutan timestamp atau menghapus migration production secara langsung; perbaikan harus dilakukan melalui baseline clone terpisah atau migration kompensasi yang terdokumentasi.

## Rekomendasi: cara menandai migration untuk master clone

Jangan menjadikan file di `supabase/migrations` saat ini sebagai daftar centang “jalankan/tidak” hanya berdasarkan nama atau urutan tanggal. Folder itu adalah histori perubahan source Cilegon, bukan paket setup clone yang sudah dibuktikan. Rekomendasi paling aman dan mudah dirawat:

1. **Pertahankan 130 migration source apa adanya.** Jangan menghapus, memindahkan, mengganti nama, atau mengubah migration historis hanya agar clone terlihat rapi; migration tersebut mungkin tetap dibutuhkan untuk histori project sumber.
2. **Buat master clone terpisah dari histori source.** Untuk commit aplikasi yang dipilih, susun satu baseline database netral yang mencakup semua schema, RPC, trigger, grant, RLS, Storage, dan dependency fitur yang masih dipakai aplikasi. Perubahan berikutnya untuk master clone ditambahkan sebagai migration baru dengan dependency yang jelas. Jangan menaruh dua jalur fondasi ke dalam paket clone.
3. **Jadikan daftar per-file sebagai manifest audit, bukan perintah eksekusi.** Beri setiap file salah satu label:
   - **JANGAN SALIN MENTAH** — seed/akun/data/config khusus Cilegon, perbaikan data baris tertentu, atau SQL yang berbahaya untuk komunitas baru.
   - **DUPLIKAT / PILIH SATU** — isi identik atau jalur schema yang tumpang tindih; bandingkan hasil akhirnya, lalu representasikan sekali di baseline.
   - **KANDIDAT FITUR** — perubahan schema atau fungsi yang dibutuhkan source saat ini; pertahankan perilakunya, tetapi masukkan ke baseline menurut dependency, bukan otomatis menjalankan file historis tersebut.
   - **BELUM TERPASTIKAN** — punya prerequisite yang tidak ditemukan, bergantung pada perubahan manual/remote, atau memerlukan extension, secret, scheduler, atau policy yang belum direkonsiliasi.
4. **Catat bukti dan versi.** Manifest harus menyebut commit aplikasi yang dicocokkan, file/objek yang masuk baseline, yang dikecualikan beserta alasannya, dependency, serta bukti validasi yang tersedia. Jika staging clone memang sudah pernah lulus, catat commit dan hasil uji yang cocok; jangan mengulang setup staging tanpa kebutuhan. Namun audit file saja tidak membuktikan bahwa baseline dapat diterapkan atau aman.
5. **Jangan gunakan label “benar/siap clone” untuk kandidat statis.** Jika belum ada bukti baseline pada commit yang sama, status paket tetap **KANDIDAT — BELUM TERVERIFIKASI**. Ini mencegah daftar hasil audit disalahartikan sebagai urutan SQL untuk dijalankan.

### Contoh klasifikasi awal dari audit statis

| File/kelompok | Label awal | Tindakan yang disarankan |
| --- | --- | --- |
| `20260826072748_create_standup_indo_cilegon_schema.sql` dan `20260903035848_create_standup_indo_cilegon_schema.sql` | **OVERLAP / REBUILD — jangan salin mentah** | Keduanya fondasi yang tumpang tindih tetapi bukan file identik, dan membawa seed Cilegon. Ambil kebutuhan schema finalnya, lalu representasikan dalam baseline netral; jangan menjalankan kedua file atau menganggap salah satunya siap clone. |
| `20260903040009_create_admin_auth_user.sql` | **JANGAN SALIN MENTAH** | Membuat akun/password Admin Cilegon. Buat akun komunitas baru melalui Auth dengan prosedur aman, bukan dari migration berisi credential. |
| `20260912000000_restore_public_select_grants.sql` dan `20260912010000_add_komika_featured_order.sql` | **KANDIDAT FITUR — dependency salah urut** | `featured_order` harus tersedia sebelum grant kolom. Gabungkan/reorder representasinya dalam baseline clone; jangan memakai urutan file sekarang sebagai urutan apply. |
| `20261004090000_isolate_pwa_push_subscriptions.sql` | **BELUM TERPASTIKAN / BLOCKER dependency** | File mengubah `push_subscriptions`, tetapi pembuat tabel belum ditemukan pada audit lokal. Telusuri definisi dan pemakai tabel sebelum memasukkan schema push ke baseline. |
| `20261004100000_add_event_documentation_photos.sql` dan `20261004110000_ensure_event_documentation_schema.sql` | **DUPLIKAT** | Hash isi kedua file identik. Representasikan perubahan tersebut satu kali, setelah memastikan tidak ada prerequisite lain. |
| Migration rekonsiliasi lineup dan penghapusan riwayat member tertentu | **JANGAN SALIN MENTAH** | Audit SQL `UPDATE`/`DELETE` yang menunjuk data/ID orang atau event tertentu. Pertahankan perubahan struktur yang relevan bila ada, tetapi jangan membawa perbaikan data produksi ke database komunitas baru. |
| Migration fitur lain sampai commit aplikasi yang dipilih | **KANDIDAT FITUR atau BELUM TERPASTIKAN** | Cocokkan setiap objek yang dibuat/diubah dengan pemakaian source, dependency migration, RLS, Edge Function, dan konfigurasi layanan sebelum memasukkannya. Belum ada whitelist final dari audit statis ini. |

Label di atas adalah hasil klasifikasi awal, bukan keputusan final untuk menjalankan file. Audit per-file tetap perlu mencakup seluruh migration; contoh di atas hanya file yang sudah memiliki bukti konkret dari pemeriksaan saat ini.

## Perubahan aplikasi 2–18 November 2026

Bagian ini mencatat perubahan yang harus ikut diverifikasi ketika aplikasi ini dijadikan sumber clone. Perubahan berikut bersifat additive dan tidak menghapus histori evaluasi atau data tiket lama.

### Evaluasi Member dan season

- Evaluasi Member sekarang dikelompokkan secara deterministik berdasarkan tanggal Open Mic:
  - **Season 1:** Januari–Juni.
  - **Season 2:** Juli–Desember.
- Filter periode menyediakan season aktif, season sebelumnya, dan semua riwayat. Pergantian season tidak menghapus atau mereset data lama.
- Hanya evaluasi berstatus `submitted` yang masuk ke metrik selesai dan skor.
- Skor utama ditampilkan sebagai rata-rata per aspek dalam skala **0–10**, dengan persentase dan keterangan enam aspek. Draft tidak dihitung.
- Ringkasan Member menampilkan empat metrik: **Open Mic**, **Evaluasi**, **Selesai**, dan **Skor**.
- **Open Mic** hanya menghitung Open Mic internal unik dengan `open_mic_registrations.status = 'confirmed'` dan `attendance_status = 'attended'`, sesuai season yang dipilih.
- Pemilihan Open Mic menggunakan combobox searchable yang menampilkan poster, nama, tanggal, dan tempat. Default kosong; pilihan diurutkan dari tanggal terbaru; opsi `Semua Open Mic` tersedia.
- Detail evaluator dibuka melalui modal/tabel ringkas. Ikon mata pada kartu Evaluasi menampilkan evaluator yang belum mengirim evaluasi.
- Tombol Japri membuat URL WhatsApp dengan nama evaluator, nama/tanggal Open Mic, dan URL detail Open Mic yang tepat. Template pesan menggunakan penekanan WhatsApp dengan tanda `*...*`.
- Empty state selector evaluasi harus bertuliskan **“Open Mic tidak ditemukan.”**, bukan “Event tidak ditemukan.”

Saat melakukan clone, pastikan tabel dan policy berikut tersedia dan tetap konsisten:

- `evaluations` dengan status `draft`/`submitted`.
- `evaluator_assignments` dengan assignment aktif per Open Mic atau assignment global.
- `open_mic_registrations` dengan status `confirmed` dan `attendance_status`.
- Profil evaluator pada `komika` dengan `user_id` dan `whatsapp` agar follow-up dapat dibuat.
- RLS member hanya mengizinkan pembacaan evaluasi milik performer terkait; evaluator hanya dapat mengelola evaluasi miliknya sesuai assignment aktif.

### Ticketing dan QR per pembelian

- Migration `20261102150000_add_ticket_qr_per_purchase.sql` menambahkan `qr_per_purchase` dengan default `1` dan batas `1–10`.
- Kuota dihitung berdasarkan total QR (`quantity × qr_per_purchase`), sedangkan harga tetap dihitung berdasarkan jumlah paket.
- Checkout publik, OTS, Free Pass, pembayaran manual, Midtrans, dan penerbitan token QR harus memakai konfigurasi ini.
- UI admin memakai stepper QR dengan default `1`; tiket lama tetap kompatibel melalui default tersebut.
- Migration QR sudah diterapkan pada project Supabase sumber secara target-only dan dicatat sebagai `applied`. Untuk clone baru, migration tetap harus masuk dalam baseline canonical yang diuji dari database kosong; jangan menyalin ledger project sumber secara manual.

### Perubahan 3–18 November

- **Pengaturan konten publik:** Settings dapat mengelola copy publik dan cerita komunitas (judul, tagline, dan isi). Migration terkait mengisi default bermerek Cilegon; saat clone, tinjau dan ganti default tersebut dengan identitas komunitas baru.
- **Partner:** profil partner dapat memiliki PIC internal berupa member Komika atau nama manual. Uji pemilihan, penyimpanan, dan tampilan data PIC; jangan menyalin data partner sumber.
- **Ticketing:** selain QR per pembelian, source menambahkan perbaikan alokasi QR pembayaran, penolakan email tersamarkan untuk order, serta penerbitan Free Pass yang idempotent. Paket clone harus merekonsiliasi migration `20261103100000_fix_ticket_payment_qr_allocation.sql`, `20261103110000_reject_masked_ticket_order_emails.sql`, dan `20261103120000_idempotent_free_pass_issuance.sql` dengan RPC ticketing canonical.
- **Ketersediaan tiket publik:** daftar kategori tetap berasal dari Admin Tiket. Untuk event mode gratis tanpa kategori, halaman publik menampilkan keterangan gratis; mode berbayar tanpa kategori menampilkan bahwa tiket belum tersedia/penjualan mungkin belum dibuka. Jika kategori tersedia, kategori tetap ditampilkan. Uji mode gratis/berbayar baik dengan maupun tanpa kategori aktif, termasuk kegagalan layanan availability.
- **Home Open Mic:** terdapat ranking Open Mic di Home dan pengaturan `home_open_mic_ranking_enabled` (`20261110150000_add_home_open_mic_ranking_setting.sql`), beserta tampilan berbagi ranking. Uji pengaturan tampil/sembunyi, urutan/perhitungan ranking, dan berbagi.
- **Recap dan laporan tiket:** flow Annual Recap publik/statistik serta laporan check-in tiket mengalami pembaruan. Uji pembacaan statistik publik dan laporan berdasarkan role, tanpa membuka data privat.
- **Popup promosi publik:** popup Instagram lama telah digantikan oleh promosi event berbayar terdekat yang memiliki tiket online publik tersedia; jika tidak ada, popup mencoba Open Mic terdekat. Popup menunggu sekitar 4 detik, hanya untuk pengunjung anonim, tidak muncul pada halaman tiket/pendaftaran, dan hanya diklaim sekali per tab sesi. Uji seluruh kondisi tersebut pada browser bersih.
- **Bio Komika:** input Admin Penuh dan Member dibatasi maksimal **500 karakter**, menampilkan penghitung, dan membatasi nilai yang dimuat/disimpan. Uji kedua jalur edit serta profil lama yang melebihi batas.

### Verifikasi minimum setelah clone

- Buat satu Open Mic dengan pendaftar `confirmed`, tandai `attended`, lalu pastikan jumlah Open Mic season bertambah satu.
- Buat assignment evaluator, buat evaluasi draft, lalu pastikan draft tidak masuk skor atau Selesai.
- Submit evaluasi, lalu pastikan Selesai bertambah dan skor rata-rata berubah.
- Pastikan evaluator yang belum submit muncul pada modal ikon mata dan link WhatsApp menunjuk ke Open Mic yang benar.
- Cari Open Mic dengan selector, pilih Open Mic terbaru, pilih `Semua Open Mic`, dan uji empty state.
- Buat tiket dengan `qr_per_purchase` 1, 2, dan 10; pastikan kuota serta jumlah token QR sesuai.
- Uji event mode GRATIS dan TIKET BERBAYAR dengan kategori tiket aktif maupun tanpa kategori; pastikan pesan status sesuai dan kategori Admin Tiket tetap muncul.
- Uji Bio melalui Admin dan Member pada 500 karakter, serta pastikan input tidak menerima karakter ke-501.
- Uji popup promosi dengan event berbayar yang memiliki tiket online, tanpa event tersebut (fallback Open Mic), pada pengguna login, dan pada rute pembelian.

### Temuan yang harus ditangani sebelum clone pertama

| Area | Temuan audit | Rekomendasi |
| --- | --- | --- |
| Baseline database | Jalur `202608...` dan `202609030358...` sama-sama berisi fondasi schema; beberapa migration feature juga memiliki pasangan lama/baru. | Tetapkan satu baseline netral yang idempotent dan simpan daftar file yang benar-benar termasuk. Jangan menjalankan kedua jalur. |
| Migration terbaru | Catatan kandidat lama berhenti pada `20261029130000_add_merch_banner_settings_and_bucket.sql`; source sekarang memiliki migration sampai `20261110150000_add_home_open_mic_ranking_setting.sql`, termasuk perubahan konten publik, About, PIC partner, QR, email order, Free Pass, dan ranking Home. | Buat ulang dependency map dari seluruh migration yang dipilih untuk commit aplikasi yang akan dipakai clone. |
| SQL manual | Menjalankan SQL Editor tidak otomatis menyamakan `supabase_migrations.schema_migrations` dengan source migration. Riwayat yang tidak cocok dapat menyebabkan `db push` mengulang, melewati, atau menolak perubahan. | Inventarisasikan SQL yang pernah dijalankan, cocokkan schema/function/policy aktual, lalu gunakan satu mekanisme resmi untuk baseline baru. |
| Seed dan Auth | Fondasi lama memasukkan data contoh Cilegon; ada migration lama yang membuat/mengubah akun Auth tertentu. | Buat seed demo terpisah dan opt-in. Buat Admin Penuh melalui Auth API/Dashboard, bukan password atau `INSERT` Auth dari migration. |
| RLS dan Storage | Sebagian policy awal terlalu luas untuk semua `authenticated`; bucket media juga harus diuji terhadap member/evaluator biasa. | Uji anon, member, evaluator, admin operasional, Admin Event/Tiket, dan Admin Penuh pada setiap tabel serta `storage.objects`. |
| Push dan scheduler | Migration push mengasumsikan `public.push_subscriptions`, `pg_cron`, `pg_net`, Vault, dan secret project. | Pastikan migration pembuat tabel/prasyarat tersedia, extension aktif, secret unik tersedia, dan function sudah ter-deploy sebelum job dijadwalkan. |
| Branding aktif | Masih ada URL/domain/nama Cilegon di SEO, API server-side, Service Worker, email ticketing, dan push function. | Parameterkan ke Settings atau environment/domain komunitas. Jadikan hasil pencarian hardcode sebagai gate sebelum publish. |
| Konfigurasi publik | `.env.example` masih terikat ke project Supabase/VAPID publik milik Cilegon. Nilai publishable memang bukan secret, tetapi tetap dapat membuat clone salah menunjuk backend lama. | Ganti dengan placeholder sebelum repository dijadikan template; untuk saat ini buat `.env` clone secara manual dan jangan menyalin `.env.example` apa adanya. |

### Temuan baru dari pemeriksaan project Cilegon

Perintah berikut aman untuk audit karena hanya membaca daftar migration yang diketahui Supabase:

```bash
supabase migration list --linked
```

Snapshot hasil pada 1 November 2026:

```text
local migration files: 122
remote migration records: 47
local files without matching remote record: 75
```

Interpretasinya harus hati-hati. Angka tersebut menunjukkan **ledger migration tidak menjadi sumber kebenaran tunggal** untuk project lama. Sebelum membuat baseline clone, teknisi harus membandingkan ledger dengan schema aktual, function/RPC, trigger, policy, Storage, extension, dan scheduler. Jangan memperbaiki mismatch dengan mengisi tabel migration secara manual atau menghapus ledger.

Pada pemeriksaan dokumentasi 18 November, terdapat 130 file migration lokal (delapan lebih banyak daripada snapshot 1 November). Angka remote 47 dan selisih 75 di atas tidak diperbarui atau dianggap berlaku untuk kondisi sekarang.

Dump schema dari project sumber juga harus dilakukan dari environment yang memiliki Docker/Podman, karena Supabase CLI memerlukannya untuk menjalankan `pg_dump`. Dump tersebut hanya bahan rekonsiliasi; jangan dipakai mentah sebagai data clone dan jangan menyalin secret, Auth user, order, pendaftar, atau file Storage.

### Prinsip keputusan

Target clone adalah **fitur dan perilaku sama**, bukan salinan data. Setiap komunitas harus memiliki repository, Supabase project/database, Auth, Storage, Edge Functions, secrets, email sender, domain, dan backup sendiri. Afiliasi Stand Up Indo boleh tetap menjadi identitas pusat; nama, logo, warna, kontak, dan data operasional komunitas harus berasal dari konfigurasi komunitas baru.

## Target pengalaman clone yang diinginkan

Setelah paket migration canonical selesai disiapkan dan diuji, proses untuk komunitas baru harus sesederhana ini:

### Yang disiapkan komunitas

- Supabase project baru.
- Akun Resend dan domain pengirim yang sudah diverifikasi.
- Domain website dan HTTPS.
- Logo komunitas utama.
- Logo/aset masing-masing PWA yang digunakan.
- Repository GitHub milik komunitas.
- Project Vercel yang terhubung ke repository tersebut.
- Data branding: nama resmi, nama singkat, warna tema, kontak, sosial media, alamat, dan afiliasi.

### Yang dilakukan AI/penanggung jawab teknis

1. Menggunakan commit aplikasi yang disetujui, bukan working copy yang belum dirilis.
2. Menghubungkan clone ke Supabase project, Resend, domain, GitHub, dan Vercel milik komunitas.
3. Menerapkan **satu paket migration canonical** yang sudah diuji dari database kosong; tidak menjalankan seluruh folder migration secara membabi buta.
4. Menyiapkan Auth, Storage, RLS, RPC, Edge Functions, scheduler, dan secrets sesuai fitur yang digunakan.
5. Mengisi branding komunitas melalui Settings dan mengganti konfigurasi statis yang memang belum dapat berasal dari Settings, termasuk warna tema dan aset PWA.
6. Menghapus referensi aktif komunitas sumber dari domain, email, SEO, API, Service Worker, push, dan ticketing.
7. Menjalankan type-check, lint, build, smoke test publik/admin/member, serta verifikasi bahwa tidak ada resource yang masih menunjuk ke project sumber.

Hasil akhirnya harus memiliki menu, fitur, alur, role, dan perilaku yang sama dengan aplikasi sumber. Yang berbeda hanya identitas komunitas, warna, aset, kontak, domain, akun layanan, dan isi database.

> **Catatan penting:** AI boleh membantu mengganti branding dan menyiapkan deployment, tetapi tidak boleh menebak migration, menyalin secret, memakai database komunitas lain, atau menjalankan SQL manual yang belum divalidasi. Jika paket migration canonical belum tersedia, proses harus berhenti pada tahap persiapan dan staging.

Prompt siap-copas untuk pengelola non-programmer tersedia di [COMMUNITY_BRANDING_CLONE_PROMPT.md](./COMMUNITY_BRANDING_CLONE_PROMPT.md). Isi data dalam tanda kurung siku, lalu berikan prompt tersebut kepada AI coding assistant dari repository clone. Prompt ini tidak menggantikan validasi migration dan tidak boleh digunakan untuk memaksa AI melewati blocker database.

## Tutorial untuk Pemula

Tujuan clone adalah memakai **aplikasi dan fitur yang sama**, tetapi setiap komunitas mempunyai repository, Supabase/database, akun layanan, domain, dan data sendiri. Logo, nama, warna, kontak, serta teks komunitas diganti. Data Cilegon seperti akun, pendaftar, event, order tiket, file Storage, dan subscription push **tidak** ikut disalin.

Cara paling mudah untuk pengelola yang bukan web developer adalah mengurus identitas dan akun layanan sendiri, lalu meminta satu penanggung jawab teknis mengerjakan database, secrets, dan bagian kode yang masih khusus Cilegon. Jangan menebak atau menjalankan SQL sendiri.

### Urutan yang harus diikuti

1. **Siapkan identitas komunitas.** Kumpulkan nama resmi dan nama singkat, kota/alamat, logo, warna utama, WhatsApp, sosial media, domain, email pengirim, dan daftar fitur yang ingin diaktifkan. Checklist lengkap ada di bagian Sebelum mulai.
2. **Pilih versi aplikasi yang disetujui.** Minta pengelola source menentukan commit/release yang sudah berjalan dan layak dijadikan titik awal. Jangan clone working copy yang belum disetujui, karena bisa berisi fitur setengah jadi atau perubahan yang belum dirilis.
3. **Buat repository baru milik komunitas.** Gunakan GitHub Import Repository atau minta pengelola source menyalin seluruh source dari commit yang disetujui. Pastikan repository tujuan berbeda dari repository Cilegon. Jangan hanya menyalin beberapa halaman.
4. **Buat akun layanan baru.** Buat Supabase project, akun hosting, dan akun email/Resend atas nama komunitas. Pakai domain sendiri bila siap. Jangan memakai project, akun, database, Storage, atau secret Cilegon.
5. **Catat konfigurasi publik dengan aman.** Simpan URL Supabase dan publishable/anon key project baru untuk langkah frontend nanti. Key ini memang dipakai browser, tetapi tetap catat project ref agar tidak tertukar. Service-role key, password, Resend API key, VAPID private key, dan webhook secret adalah rahasia: jangan kirim lewat chat atau commit ke Git.
6. **BERHENTI sebelum membuat database.** Saat runbook ini diperbarui, belum ada paket migration clone yang sudah lulus uji dari database kosong. Jangan menekan `db push`, jangan menjalankan SQL satu per satu, dan jangan deploy aplikasi seolah-olah database sudah siap. Minta penanggung jawab teknis menyiapkan paket bersih, netral, dan tervalidasi. Jika belum ada teknisi atau paketnya belum dinyatakan siap, proses peluncuran memang harus menunggu.
7. **Setelah paket database dinyatakan siap,** minta teknisi menerapkan migration ke Supabase baru, menguji RLS/Storage, menyiapkan Edge Functions/secrets yang dipakai, serta membuat akun Admin Penuh dengan prosedur aman. Jangan membuat role admin dengan menyalin akun atau password dari Cilegon.
8. **Hubungkan frontend ke project baru.** Cara yang disarankan untuk pemula adalah mengimpor repository komunitas ke Vercel dan memasukkan URL/key publik Supabase komunitas tersebut sebagai Environment Variables. Jangan menyalin nilai `.env.example` apa adanya; file itu saat ini masih berisi konfigurasi publik Cilegon. Petunjuk rinci ada di Tahap 7 dan Tahap 8.
9. **Ganti branding dan isi data awal.** Setelah teknisi mengonfirmasi database serta akun Admin siap, isi Settings dengan identitas komunitas, ganti aset/teks statis yang masih menyebut Cilegon, lalu buat data Open Mic, Event, dan Komika baru. Database clone dimulai dengan data sendiri, bukan salinan database Cilegon.
10. **Uji dulu, baru umumkan.** Ikuti checklist pada Tahap 9. Pastikan semua URL memakai domain/project baru, role non-admin tidak bisa melakukan tindakan admin, dan alur yang akan dipakai komunitas berhasil di desktop serta mobile.

### Siapa mengerjakan apa?

| Pengelola komunitas | Penanggung jawab teknis |
| --- | --- |
| Menentukan nama, warna, logo, kontak, domain, fitur, serta pemilik akun layanan | Memilih commit source yang benar dan menyiapkan repository clone |
| Membuat/menjadi pemilik akun GitHub, Supabase, hosting, dan email | Menyiapkan dan menguji baseline migration di staging kosong |
| Menyediakan konten awal dan memeriksa tampilan branding | Mengatur RLS, Storage, Auth role, Edge Functions, dan secrets |
| Mengikuti smoke test dan melaporkan masalah | Menghubungkan environment frontend, memperbaiki teks/kode statis, build, dan deploy |

### Pilihan hosting termudah

Repository ini memiliki `vercel.json` untuk mengarahkan route aplikasi ke `index.html`, sehingga Vercel adalah opsi sederhana untuk website statis: pilih repository clone, gunakan build `npm run build` dan output `dist`, lalu isi Environment Variables milik komunitas. Jangan lakukan deploy database dari Vercel; migration dan secrets backend ditangani terpisah oleh teknisi.

Jika memakai Hostinger/Apache, ikuti langkah upload `dist` pada Tahap 8. Jangan mengunggah `.env`, `node_modules`, service-role key, atau file rahasia.

**Status saat ini:** bagian repository, akun layanan, domain, aset, dan konten dapat dipersiapkan. Database dan peluncuran belum siap sampai blocker migration pada Tahap 4 dibereskan. Daftar file di Tahap 4 adalah bahan kerja teknisi, bukan urutan paste/run untuk pemula.

## Ringkasan untuk pengelola komunitas

Tujuannya adalah memakai **fitur, alur, struktur database, aturan akses, dan fungsi backend yang sama** dengan Standupindo Cilegon, tetapi dengan identitas dan data komunitas sendiri: nama lengkap/nama singkat, logo, warna, kontak, domain, dan data komunitas. Migration clone harus mempertahankan kebutuhan fitur tersebut, tetapi tidak boleh membawa data, akun, credential, atau konfigurasi project Cilegon. Gunakan satu versi source code yang utuh; jangan mengambil beberapa halaman atau migration secara acak.

Yang bisa disiapkan tanpa kemampuan pemrograman:

1. Kumpulkan identitas dan aset komunitas pada checklist di bawah.
2. Buat akun layanan komunitas sendiri atau minta penanggung jawab komunitas membuatnya.
3. Ikuti bagian pengisian Settings, pengaturan hosting, dan pengujian setelah penanggung jawab teknis menyiapkan aplikasi dan database.

**Penting:** pada pemeriksaan 1 November 2026, setup database dari nol masih belum memiliki paket migration lengkap yang sudah diuji untuk seluruh fitur terbaru. Karena itu, komunitas baru belum boleh menekan `db push` atau menjalankan SQL satu per satu sendiri. Minta pengelola teknis menyiapkan dan menguji paket database untuk clone terlebih dahulu. Instruksi ini mencegah database rusak atau fitur tertentu hilang; jangan melewati blocker ini demi membuat website cepat online.

### Yang disalin dan yang tidak

| Salin/pakai dari source Standupindo Cilegon | Jangan salin dari lingkungan Cilegon |
| --- | --- |
| Seluruh source code aplikasi dari satu commit yang disepakati, termasuk `src/`, `public/`, `supabase/functions/`, migration, dan file konfigurasi yang memang dilacak Git | `.env`, kredensial, API key, service-role key, password, token, atau isi password manager |
| Versi dependency yang ditetapkan manifest dan lockfile (`package.json`, `package-lock.json`) | Folder `.git`, `node_modules`, `dist`, log, backup, atau file lokal |
| Fitur dan alur aplikasi tanpa menghapus bagian yang tidak dikenal | Data database, pengguna/Auth, order, bukti pembayaran, data pendaftar/member, file Storage, dan subscription push Cilegon |
| Migration sebagai berkas sumber **untuk diperiksa dan diuji oleh penanggung jawab teknis** | Menjalankan semua SQL di folder migration secara langsung; termasuk migration seed akun admin |

Buat repository tujuan dan project layanan baru milik komunitas. Jangan melakukan perubahan langsung atau push ke repository Cilegon. Pengambilan source penuh tidak berarti backend/datanya ikut tersalin.

## Prinsip isolasi

Setiap komunitas mengelola dan membayar layanannya sendiri. Jangan menggunakan kredensial atau resource produksi komunitas lain.

| Resource | Yang disiapkan untuk setiap komunitas |
| --- | --- |
| Source code | Repository Git sendiri; fitur awal sama, perubahan berikutnya dikelola sendiri |
| Domain | Domain dan akses registrar/DNS sendiri |
| Hosting | Akun hosting dan deployment sendiri |
| Supabase | Organization/project, database, Auth, Storage, Edge Functions, secrets, dan backup sendiri |
| Email | Akun Resend, domain pengirim terverifikasi, API key, dan pengelola sendiri |
| Push notification | VAPID key, webhook secret, konfigurasi Vault, dan jadwal sendiri jika fitur push diaktifkan |
| Operasional | Admin, password manager, metode pembayaran layanan, dan penanggung jawab sendiri |

Satu orang boleh membantu mengelola beberapa komunitas jika memang dipilih, tetapi itu tidak membuat akun, billing, database, atau kredensial menjadi terpisah. Untuk kepemilikan mandiri sungguhan, buat akun/organisasi layanan atas nama pengelola komunitas masing-masing dan undang pihak lain dengan role seperlunya.

## Sebelum mulai

Tentukan dan kumpulkan:

- Nama resmi (lengkap), nama singkat untuk header, kota, dan deskripsi komunitas.
- Logo berkualitas baik untuk header, favicon/PWA, serta gambar untuk pratinjau tautan/Open Graph.
- Warna utama, hover, aksen, dan netral (kode warna seperti `#123ABC`).
- Domain, akses DNS, akun hosting, dan nama penanggung jawab.
- Nomor WhatsApp untuk admin, pendaftaran, kerja sama, dan tiket; akun sosial dan alamat.
- Email pengirim serta domain email yang akan diverifikasi di Resend.
- Admin awal, email admin, dan password kuat yang disimpan di password manager.
- Penanggung jawab/pemilik akun Supabase dan metode pembayaran layanan.
- Fitur yang akan digunakan sejak peluncuran: Open Mic, Member, Evaluasi, Event, tiket, Gate/QR, email, dan push.

Jangan meminta atau menyimpan password, API key, service-role key, atau token orang lain di repository, chat, atau dokumen ini.

## Tahap 1 — Buat repository dan salinan kode

1. Minta pengelola source menetapkan commit yang akan dijadikan versi awal.
2. Buat repository baru milik organisasi/pengelola komunitas, lalu salin seluruh file source yang dilacak Git dari commit tersebut.
3. Pastikan `src/`, `public/`, `supabase/functions/`, migration, `package.json`, dan `package-lock.json` tersedia di repository baru.
4. Jangan salin `.env`, `.git`, `node_modules`, `dist`, log, backup, atau file kredensial lokal.
5. Pastikan remote Git mengarah ke repository komunitas baru sebelum melakukan push. Jika proses ini dikerjakan melalui GitHub, periksa nama repository tujuan sebelum menekan tombol **Create repository** atau **Push**.
6. Catat URL repository sumber dan commit yang disalin agar versi fitur awal dapat ditelusuri.

Contoh nama repository:

```text
standupindo-serang
standupindo-rangkasbitung
standupindo-pandeglang
```

Salinan repository berdiri sendiri. Perbaikan bug dan fitur baru di repository Cilegon tidak otomatis masuk; pengelola perlu memilih dan menerapkan perubahan tersebut sendiri.

## Tahap 2 — Buat layanan mandiri

Lakukan untuk setiap komunitas:

1. Buat domain dan hosting atas nama/pengelolaan komunitas tersebut.
2. Buat Supabase project baru. Jangan menghubungkan situs baru ke URL/key Cilegon.
3. Buat akun Resend dan verifikasi domain email pengirim milik komunitas tersebut.
4. Buat secret push/VAPID sendiri bila push notification akan digunakan.
5. Catat URL, key publik, project ref, domain, dan status setup di password manager atau inventaris privat. Jangan memasukkan secret ke Git.

Email frontend hanya memakai `VITE_SUPABASE_URL` dan publishable/anon key milik project baru. Service-role key, Resend API key, VAPID private key, dan secret webhook hanya berada di server/Supabase Secrets/Vault.

## Tahap 3 — Periksa branding yang tertanam di kode

Admin Settings dapat mengubah sebagian branding database, tetapi bukan semua teks/assets statis. Sebelum build, cari dan putuskan nilai komunitas untuk:

- `index.html`: title, description, favicon, Open Graph/Twitter image, dan theme color.
- `src/lib/types.ts`, `src/lib/useSiteSettings.ts`: fallback nama, logo, sosial media, dan alamat.
- Halaman publik serta formulir admin yang memiliki teks/lokasi default Cilegon.
- Footer di `src/components/AppShell.tsx`: copyright memakai nama situs dari Settings; periksa teks deskripsi dan informasi/footer statis lain agar sesuai dengan komunitas baru. `src/components/AppCredit.tsx` memuat kredit pembuat tetap—tentukan apakah kredit itu dipertahankan atau diganti sesuai kebutuhan clone.
- `public/`: logo, ikon PWA, manifest, service worker, dan gambar fallback.
- Supabase Edge Functions: template email, nama pengirim, URL tiket, pesan push/WhatsApp.
- Seed SQL: nama, lokasi, URL, dan data contoh.

Contoh: template ticketing saat ini memiliki branding/pengirim email tertentu di kode Edge Function. Domain dan akun Resend baru saja tidak otomatis mengganti `from`, logo, atau copy HTML. Pastikan semua nilai memakai branding komunitas baru sebelum deploy.

Perubahan hanya untuk identitas dan konfigurasi layanan. Jangan menghapus atau mengubah fitur aplikasi saat melakukan proses branding.

## Tahap 4 — Siapkan database baru dengan migration yang tervalidasi

### Status migration saat audit

Jangan menjalankan seluruh file dalam `supabase/migrations` secara membabi buta dan jangan langsung menjalankan `supabase db push` terhadap project baru berdasarkan urutan yang ada sekarang.

Catatan dan daftar kandidat A/B/C pada subbagian ini merupakan **snapshot audit 1 November 2026**. Daftar tersebut berhenti sebelum sejumlah migration dan fitur source terbaru; jangan perlakukan sebagai inventaris lengkap atau urutan canonical terkini.

Status Annual Recap berubah sejak audit snapshot: Annual Recap sekarang digunakan oleh aplikasi dan termasuk feature parity yang harus dipertahankan. Migration `20261009100000_create_annual_recaps.sql` dan migration pendukungnya harus diperiksa sebagai bagian kebutuhan baseline clone; jangan lagi mengecualikannya hanya karena catatan proposal pada audit lama. Namun, status penerapan di project Supabase sumber belum diverifikasi ulang dan file tersebut tetap tidak boleh dijalankan sendirian tanpa dependency map serta uji staging kosong.

Catatan audit 1 November menyatakan `20261029114944_add_partner_publication_controls.sql` belum diverifikasi penerapannya. Karena source sekarang menggunakan kontrol publikasi partner, periksa kondisi schema/ledger project sumber sebelum menetapkan migration canonical; jangan menganggap catatan status lama masih berlaku.

Migration seed admin berikut tidak boleh dijalankan untuk produksi:

```text
20260903040009_create_admin_auth_user.sql
```

Panduan arsip `DUPLICATE_DEPLOY_GUIDE.md` pernah mencantumkan urutan yang hanya mencakup baseline/fitur lama. **Jangan menyalin urutan itu** untuk project baru saat ini; itu belum mencakup seluruh fitur terbaru, termasuk ticketing, push, materi, sesi akun, serta foto kartu Komika.

### Yang wajib disiapkan penanggung jawab teknis

1. Siapkan satu baseline migration bersih dan berurutan dari **seluruh fitur yang akan dipakai**, bukan hanya schema awal. Urutan kandidat bagian A, lalu B, lalu C di bawah hanya panduan penelaahan teknis; jangan jalankan daftar tersebut sebelum staging kosong membuktikannya.
2. Periksa dependensi, tabel/kolom yang diasumsikan ada, policy RLS/Storage, seed/demo, trigger/RPC, dan fungsi yang memanggil layanan eksternal.
3. Hapus dari paket produksi credential seed dan semua URL/key milik Cilegon; jangan melonggarkan policy untuk mempermudah setup.
4. Jalankan urutan tersebut pada database Supabase staging baru yang kosong. Uji dari nol; jangan memakai database Cilegon sebagai percobaan.
5. Uji RLS (anon, member, role operasional, admin), Storage, RPC, Edge Functions, dan alur aplikasi untuk seluruh fitur terpilih.
6. Simpan urutan migration yang lolos, hasil pengujian, dan commit paketnya. Setelah itu barulah pengelola dapat mengikuti instruksi migration yang spesifik pada paket tersebut untuk project production.
7. Deploy Edge Functions yang cocok dengan commit aplikasi dan set secret milik komunitas. Jangan mengaktifkan job push sebelum secrets dan endpoint project baru benar.

**Status praktis pada pemeriksaan 1 November 2026 (historis):** dependency migration sudah ditelusuri sebagian dan urutan kandidat di bawah hanya membantu penanggung jawab teknis. Namun urutan itu **belum diuji/diaplikasikan pada database kosong**, belum mencakup seluruh migration terbaru, dan bukan perintah deploy siap pakai. Migration prasyarat `public.push_subscriptions` belum ditemukan, beberapa policy/seed Cilegon perlu dibersihkan, dan ada migration dokumentasi Event yang tumpang tindih. Pemeriksaan dokumentasi 18 November belum menguji ulang database/ledger atau menyelesaikan blocker tersebut; tahan deployment publik sampai blocker diverifikasi dan seluruh paket lolos uji.

Jangan pernah menganggap daftar A/B/C sebagai urutan resmi hanya karena sudah dikelompokkan. Penanggung jawab teknis harus menghasilkan satu paket/commit final dengan urutan yang benar-benar diuji, serta menyatakan migration mana yang termasuk dan tidak termasuk. Paket harus mencakup dependency seluruh fitur source yang dipertahankan, termasuk Annual Recap.

### Urutan kandidat hasil telaah dependensi (snapshot 1 November 2026)

Daftar berikut adalah bahan telaah pada snapshot audit 1 November, bukan inventaris source terkini. Daftar disusun ulang bila suatu migration memakai kolom yang ditambahkan migration sesudahnya, tetapi tidak mencakup migration yang ditambahkan setelah tanggal audit. Daftar bukan instruksi untuk paste ke SQL Editor, dan belum membuktikan bahwa tiap file berhasil pada project Supabase kosong.

**A. Fondasi, Open Mic, profil, dan event**

```text
20260903035848_create_standup_indo_cilegon_schema.sql
20260903035853_add_registration_seq_rpc.sql
20260903035858_add_maps_url_and_contacts.sql
20260903035903_add_social_affiliation_settings.sql
20260903035907_add_ticket_price_to_events.sql
20260903035912_extend_event_tickets_with_url_status_sort.sql
20260903035918_fix_open_mic_registrations_rls_protect_whatsapp.sql
20260903035924_create_media_storage_bucket.sql
20260903050000_add_branding_settings.sql
20260904090000_add_open_mic_attendance_status.sql
20260904100000_add_komika_joined_at.sql
20260904110000_add_context_whatsapp_settings.sql
20260904120000_add_whatsapp_contact_names.sql
20260909100000_add_community_and_event_participants.sql
20260910100000_add_full_name_to_komika.sql
20260910110000_link_open_mic_registrations_to_komika.sql
20260910120000_restrict_komika_private_columns.sql
20260910130000_public_event_lineup.sql
20260912010000_add_komika_featured_order.sql
20260912000000_restore_public_select_grants.sql
20260912020000_add_event_rules_to_events.sql
20260913000000_add_partners_and_event_partnerships.sql
20260913010000_add_partner_event_pic_columns.sql
```

`20260912010000_add_komika_featured_order.sql` harus diterapkan sebelum `20260912000000_restore_public_select_grants.sql` karena migration grant memberi akses kolom `featured_order`, sehingga kolom itu harus sudah ada. Namun Supabase CLI mengurutkan migration berdasarkan version/timestamp pada nama file, sehingga daftar teks yang menaruh `12010000` sebelum `12000000` tidak mengubah urutan eksekusi. Ini adalah blocker yang harus diselesaikan dalam baseline clone dengan penamaan/penyusunan migration canonical baru; jangan mengandalkan urutan visual daftar.

**B. Tiket awal, member, evaluator, dan role admin**

```text
20260913110000_create_ticket_orders.sql
20260913120000_add_email_to_ticket_orders.sql
20260913130000_add_order_number_to_ticket_orders.sql
20260915000000_add_evaluator_assignment_and_evaluation.sql
20260915100000_extend_member_profile_and_notifications.sql
20260915110000_harden_member_rls_and_profile_updates.sql
20260915120000_close_authenticated_public_registration.sql
20260915130000_support_global_evaluator_assignments.sql
20260915140000_allow_global_evaluator_assignments.sql
20260915150000_member_read_evaluations_by_profile.sql
20260916100000_add_operational_admin_roles.sql
20260917100000_register_member_open_mic_rpc.sql
20260917110000_prevent_duplicate_member_open_mic_registration.sql
20260917120000_register_public_open_mic_rpc.sql
20260917130000_allow_open_mic_admin_read_komika.sql
20260918000000_add_member_notification_reads.sql
20260921150000_allow_open_mic_admin_manage_evaluator_assignments.sql
20260921152000_add_karya_url_to_komika.sql
20260921153000_create_private_materials.sql
20260921154000_create_private_material_nodes.sql
20260921155000_create_private_material_setlists.sql
20260921160000_create_member_open_mic_history_submissions.sql
20260921170000_fix_public_open_mic_lineup_access.sql
20260922000000_restore_public_komika_read_access.sql
20260923100000_allow_members_delete_rejected_open_mic_history.sql
20261001090000_add_material_premis.sql
```

**C. Ticketing V1, Gate, push, dokumentasi Event, dan penyempurnaan**

```text
20261002100000_ticketing_v1_access_foundation.sql
20261002110000_ticketing_v1_core_schema.sql
20261002120000_ticketing_v1_order_rpcs.sql
20261002130000_ticketing_v1_lifecycle_rpcs.sql
20261002140000_grant_authenticated_ticket_order_rpc.sql
20261002150000_limit_ticket_order_quantity_to_10.sql
20261002160000_allow_legacy_sudah_bayar_payment_review.sql
20261002170000_restrict_event_ticket_crud_to_scoped_ticket_admins.sql
20261002180000_fix_ticket_access_session_expiry_ambiguity.sql
20261002190000_ticketing_checkout_drafts_until_proof.sql
20261002200000_reset_ticket_login_limits_on_success.sql
20261002210000_scope_ticket_login_limits.sql
20261002220000_ticket_gates_checkin_windows.sql
20261002230000_optional_ticket_gate_restrictions.sql
20261002235500_default_checkin_event_day.sql
20261003000000_preserve_disabled_gate_config.sql
20261003020000_enable_ticket_order_notifications.sql
20261003030000_ticket_payment_email_logs.sql
20261003050000_automate_event_open_mic_push_notifications.sql
20261004090000_isolate_pwa_push_subscriptions.sql
20261004100000_add_event_documentation_photos.sql
20261004110000_ensure_event_documentation_schema.sql
20261004114000_ticketing_free_pass.sql
20261004120000_reuse_ticket_payment_methods.sql
20261004130000_clear_default_whatsapp_contact_numbers.sql
20261006100000_add_ots_ticket_sales.sql
20261006110000_auto_deactivate_event_payment_methods.sql
20261006120000_add_mc_member_history.sql
20261007082000_fix_ticket_order_payment_assignment_lookup.sql
20261007083000_default_ticket_payment_method.sql
20261007134000_add_account_active_sessions.sql
20261008120000_add_komika_card_photo.sql
```

Urutan terakhir penting: setelah model pembayaran Event dipindah ke tabel assignment oleh `20261004120000_reuse_ticket_payment_methods.sql`, migration penjualan OTS mengganti fungsi order, lalu `20261007082000_fix_ticket_order_payment_assignment_lookup.sql` memperbaiki fungsi itu agar membaca assignment. Checkout publik jangan diaktifkan sebelum fungsi final ini dan smoke test pembayaran berhasil.

### Blocker dan perubahan wajib sebelum urutan kandidat dapat disahkan

| Temuan | Dampak / tindakan |
| --- | --- |
| `20260903035848_create_standup_indo_cilegon_schema.sql` bukan schema-only: ia memasukkan contoh Komika/Open Mic/Event/tiket Cilegon dan memberi policy awal `authenticated` yang luas. Beberapa migration berikut juga menulis kontak/branding Cilegon. | Buat baseline clone netral tanpa seed/data Cilegon; set identitas baru setelah migration yang memodifikasi Settings selesai. Jangan bawa data atau akun produksi. |
| Tidak ditemukan migration yang membuat `public.push_subscriptions`, tetapi `20261004090000_isolate_pwa_push_subscriptions.sql` langsung mengubah tabel itu. | Tambahkan/temukan migration dasar yang membuat tabel tersebut dan uji prasyaratnya sebelum migration isolasi push; kalau tidak, urutan gagal. |
| `20261004110000_ensure_event_documentation_schema.sql` mengulang kolom/constraint dari `20261004100000_add_event_documentation_photos.sql`. | Keduanya tampak idempotent, tetapi pilih satu sumber definisi di baseline bersih atau buktikan keduanya berjalan berurutan. Jangan menghapus migration dari ledger database yang sudah berjalan. |
| `20260903035924_create_media_storage_bucket.sql` mengizinkan semua role `authenticated` upload, update, dan hapus media; migration hardening tabel tidak mengganti policy Storage ini. | Buat policy Storage yang membatasi tindakan ke role operasional yang sesuai dan uji akun member/evaluator biasa. |
| `20260917100000_register_member_open_mic_rpc.sql` dan `20261006120000_add_mc_member_history.sql` berisi teks komunitas Cilegon di fungsi SQL. | Jadikan nama komunitas konfigurasi/brand baru, atau pastikan fungsi tersebut diganti pada paket clone dan dites. |
| Migration push menggunakan `pg_cron`, `pg_net`, schema Vault, dan secret URL/service-role di Vault. Ticketing juga memakai job cron dan secrets Edge Function. | Pastikan extension tersedia, secrets project baru diset, dan job baru diaktifkan setelah function ter-deploy serta dites. Jangan salin secrets atau job dari project lain. |
| Policy awal beberapa tabel memberi akses kepada semua `authenticated`. Migration `20260915110000_harden_member_rls_and_profile_updates.sql` dan `20260916100000_add_operational_admin_roles.sql` menggantinya untuk sebagian besar tabel, termasuk community applications dan partners. | Kedua migration role tersebut wajib ada sebelum akun non-admin dibuat. Verifikasi policy final seluruh tabel—khususnya Storage dan tabel yang tidak disentuh migration tersebut—dengan akun member/evaluator biasa. |

### File yang dikecualikan dari paket clone baru

Berkas berikut merupakan baseline/patch lama yang duplikat, perubahan untuk memperbaiki Auth yang dibuat manual, atau seed Cilegon. Jangan jalankan sebagai tambahan setelah jalur kandidat di atas:

```text
20260826072748_create_standup_indo_cilegon_schema.sql
20260826073021_add_registration_seq_rpc.sql
20260826080529_revision_add_maps_url_and_contacts.sql
20260827044933_20260827090000_add_social_affiliation_settings.sql.sql
20260828023943_20260828091000_fix_auth_users_null_columns.sql.sql
20260828025351_20260828092000_set_admin_app_role.sql.sql
20260829015642_20260828100000_create_media_storage_bucket.sql.sql
20260902014716_add_ticket_price_to_events.sql
20260903023741_extend_event_tickets_with_url_status_sort.sql
20260903024408_fix_open_mic_registrations_rls_protect_whatsapp.sql
20260903040009_create_admin_auth_user.sql
```

Catatan: migration Auth lama bukan pengganti pembuatan admin melalui Supabase Auth API. Jangan membuat akun dengan password SQL yang tertanam di source.

Sebelum label status di bagian ini diubah menjadi “tervalidasi”, penanggung jawab teknis perlu membuat Supabase staging kosong, menyusun baseline netral, menjalankan seluruh urutan terpilih dari nol, memverifikasi schema/policies/RPC/extensions/functions, dan mencatat hasilnya. `supabase/config.toml` sudah tersedia, tetapi keberadaannya belum membuktikan bahwa `db reset` dari source ini berhasil.

### Supabase CLI atau SQL Editor?

- **Pilihan yang disarankan setelah paket tervalidasi tersedia:** minta penanggung jawab teknis memakai Supabase CLI sesuai instruksi paket. CLI membantu menyimpan riwayat migration.
- SQL Editor hanya boleh dipakai oleh orang yang diberi urutan SQL hasil validasi; jalankan sesuai urutan, satu langkah per satu langkah, dan catat hasilnya.
- Jangan campur SQL Editor dengan `db push` tanpa menyelaraskan riwayat migration. Hal ini dapat membuat migration terulang atau status riwayat tidak sesuai.
- CLI bukan pengganti pengujian. Bila paket belum diuji dari database kosong, kedua cara tetap berisiko.

### Rekonsiliasi SQL manual yang pernah dijalankan

Karena sebagian perubahan pernah dijalankan dengan copy-paste ke SQL Editor, penanggung jawab teknis harus membuat rekonsiliasi sebelum menyusun baseline clone:

1. Bekukan perubahan manual sementara dan catat project, tanggal, operator, serta tujuan setiap SQL yang pernah dijalankan.
2. Export schema, function/RPC, trigger, policy, extension, bucket, dan scheduled job dari project sumber. Jangan mengekspor isi data produksi atau secret.
3. Bandingkan hasil export dengan seluruh file migration yang ingin dipakai dan tandai tiga status: **sudah ada**, **belum ada**, atau **berbeda**.
4. Periksa riwayat `supabase_migrations.schema_migrations` dan jangan menganggap migration sudah tercatat hanya karena SQL-nya berhasil di SQL Editor.
5. Untuk database clone baru, gunakan baseline/migration canonical yang sudah diuji; jangan mencoba meniru ledger project Cilegon dengan insert manual.
6. Untuk project yang sudah berjalan, buat migration kompensasi yang eksplisit untuk perbedaan schema/policy/function. Jangan mengedit atau menghapus migration yang telah diterapkan.
7. Jalankan validasi pada staging kosong dan staging yang menyerupai kondisi production sebelum menyetujui paket untuk komunitas lain.

Output minimum rekonsiliasi adalah: daftar migration canonical, daftar SQL manual yang sudah diserap atau digantikan, diff schema/policy yang ditutup, bukti `db reset`/apply dari nol, dan hasil smoke test fitur.

Jangan memasukkan data komunitas Cilegon ke database baru. Buat admin baru melalui prosedur Auth yang disiapkan dan diuji penanggung jawab teknis; role Admin Penuh harus diberikan dengan mekanisme server-side yang aman. Pengelola non-teknis jangan mengedit tabel `auth.users`, menjalankan SQL untuk role, atau menebak lokasi metadata Auth. Jangan gunakan seed admin/password yang ada di migration.

## Tahap 5 — Konfigurasi Supabase dan Edge Functions

Setelah schema lolos validasi dan diterapkan ke project baru:

1. Atur Auth Site URL dan redirect URL ke domain HTTPS komunitas baru.
2. Periksa RLS untuk semua tabel serta policy `storage.objects`. Pastikan anon hanya mendapat akses publik yang memang diperlukan, dan operasi admin benar-benar dibatasi dengan role.
3. Buat bucket/policy sesuai migration tervalidasi. Jangan menggunakan bucket atau Storage project lain.
4. Masukkan secrets Edge Function ke Supabase Secrets/Vault project ini, bukan `.env` frontend.
5. Deploy Edge Functions yang digunakan aplikasi, termasuk fungsi auth/admin, ticketing, dan push jika fitur terkait diaktifkan.
6. Untuk push automation, migration menjadwalkan job dan memerlukan extension/configuration serta URL dan service-role key project ini di Vault. Gunakan VAPID dan webhook secret khusus komunitas.
7. Periksa log function setelah deploy. Jangan mengaktifkan scheduler sebelum secrets dan endpoint target telah benar.

Daftar nama secret harus diinventarisasi dari `Deno.env.get(...)` di setiap function yang akan dideploy. Masukkan hanya secret yang memang diperlukan fungsi tersebut, dan simpan nilainya secara privat.

Source saat audit menyediakan Edge Functions berikut; deploy hanya versi dari repository clone yang sama dan ikuti inventaris secret per fungsi:

| Fungsi | Kegunaan |
| --- | --- |
| `admin-create-member`, `admin-manage-members`, `admin-manage-admins` | Pembuatan dan pengelolaan akun |
| `ticketing-public`, `ticketing-admin`, `ticketing-check-in-report` | Alur tiket publik, administrasi tiket, dan laporan check-in |
| `manage-push-subscription`, `send-web-push`, `automate-public-event-push` | Subscription dan pengiriman/jadwal push bila fitur push digunakan |

Jangan menyalin/deploy folder `_shared` sebagai function terpisah; itu adalah kode bersama. Penanggung jawab teknis harus memeriksa perubahan fungsi, dependensi database, dan secret wajib sebelum deploy.

### Fitur terbaru yang perlu disiapkan pada clone

Fitur di bawah sudah ada pada source saat runbook ini diperbarui. Jika fitur dipakai di komunitas baru, masukkan migration dan konfigurasinya ke baseline bersih yang telah diuji; jangan menyalin data atau secrets produksi Cilegon.

| Fitur | Yang wajib disesuaikan atau diuji |
| --- | --- |
| Login lintas perangkat | Migration `20261007134000_add_account_active_sessions.sql` membuat catatan perangkat aktif, RLS, dan Realtime. Sertakan dalam paket migration tervalidasi dan terapkan sebelum frontend yang memakai fitur ini. Uji login Admin dan Member di dua browser/perangkat, pilihan batal dan pindah, serta logout. Realtime mengeluarkan sesi aplikasi lama; Supabase tidak dapat membatalkan access JWT yang sudah diterbitkan sebelum masa berlakunya habis. |
| Email dan akses tiket | `ticketing-admin` saat ini memakai `noreply@standupindocilegon.id` dan tautan `https://standupindocilegon.id/tiket` secara hardcode. Ganti keduanya dengan domain komunitas clone, verifikasi domain di Resend, dan set `RESEND_API_KEY` milik komunitas. Buat nilai rahasia unik untuk `TICKET_ACCESS_CODE_ENCRYPTION_KEY`, `TICKET_ACCESS_CODE_PEPPER`, dan `TICKET_ACCESS_RATE_LIMIT_PEPPER` sesuai kebutuhan `ticketing-admin`/`ticketing-public`; jangan gunakan ulang nilai Cilegon. |
| Ketersediaan tiket | Uji kategori yang kuotanya benar-benar habis (tidak dapat dipesan dan tidak ditawarkan sebagai tiket tersedia) terpisah dari kategori yang kuotanya sedang tertahan order belum selesai (tetap terlihat tetapi pemesanan nonaktif). Pastikan pemeriksaan server pada `ticketing-public` tetap menjadi otoritas, bukan hanya status UI. |
| Notifikasi Admin dan Member | Buat order tiket uji dan pastikan notifikasi Admin Tiket menampilkan nama pembeli, event, dan kategori/status yang tepat. Pastikan badge mengikuti menu tujuan untuk setiap role Admin dan Member, bukan hanya total lonceng. Uji perubahan status/realtime dan hak akses tiap role. |
| Popup promosi Event/Open Mic | Popup memprioritaskan event berbayar terdekat yang memiliki tiket online publik tersedia, lalu memakai Open Mic terdekat sebagai fallback. Popup hanya untuk pengunjung anonim, menunggu sekitar 4 detik, tidak tampil di rute tiket/pendaftaran, dan hanya sekali per tab sesi. Tidak lagi bergantung pada `instagram_url`; uji kandidat Event, fallback Open Mic, kondisi tidak ada kandidat, tab sesi baru, serta pengguna login. |

## Tahap 6 — Isi data dan branding

1. Login menggunakan akun admin baru.
2. Isi Settings: nama komunitas, logo, warna, kontak, sosial, alamat, dan afiliasi.
3. Ganti semua seed Open Mic/Event/Komika dengan data komunitas baru sebelum publikasi.
4. Upload logo/favicons/PWA assets ke lokasi project baru dan perbarui aset yang masih spesifik Cilegon.
5. Konfigurasikan penerima pembayaran/QRIS serta kebijakan tiket komunitas tersebut.
6. Verifikasi email Resend memakai `from` yang telah diverifikasi dan template/tautan menampilkan identitas komunitas yang tepat.

Jangan menyalin order, bukti pembayaran, nomor WhatsApp pendaftar, akun Auth, subscription push, atau data pribadi komunitas lama.

## Tahap 7 — Environment dan build frontend

**Peringatan penting:** `.env.example` yang ada di repository saat panduan ini diperbarui masih berisi URL Supabase, publishable/anon key, dan VAPID public key milik Cilegon. Nilai tersebut bukan konfigurasi untuk clone baru. Jangan copy file itu menjadi `.env` lalu langsung build. Pengelola source perlu mengganti nilai-nilai itu dengan placeholder sebelum menjadikan repository sebagai template umum; sampai itu dilakukan, buat `.env` baru secara manual atau isi Environment Variables hosting dengan nilai project komunitas baru.

Gunakan hanya nilai publik dari Supabase project komunitas baru:

```env
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
VITE_VAPID_PUBLIC_KEY=YOUR_COMMUNITY_PUBLIC_VAPID_KEY
```

`VITE_*` dimasukkan ke bundle dan dapat dilihat di browser. Isinya hanya boleh berupa konfigurasi publik; jangan masukkan `service_role`, Resend API key, VAPID private key, atau secret webhook.

Untuk Vercel, buka pengaturan project clone lalu tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Tambahkan `VITE_VAPID_PUBLIC_KEY` hanya jika push diaktifkan dan teknisi sudah membuat pasangan VAPID khusus komunitas. Setelah mengganti Environment Variables, jalankan deployment ulang agar build membaca nilai baru. Jangan lanjut bila URL masih berakhir dengan project ref Cilegon.

Jalankan quality gate dari repository komunitas baru:

```bash
npm ci
npm run typecheck
npm run lint
npm run build
```

Jangan publish bila perintah wajib gagal atau konfigurasi masih menunjuk ke project/domain komunitas lain.

## Tahap 8 — Deploy hosting dan domain

### Vercel (opsi paling sederhana)

1. Masuk ke akun Vercel milik komunitas dan pilih **Add New Project**.
2. Import repository GitHub clone, bukan repository Cilegon.
3. Gunakan root directory repository. Periksa build command `npm run build` dan output directory `dist`.
4. Isi Environment Variables sesuai Tahap 7. Jangan masukkan service-role key atau secret server di sini.
5. Deploy ke URL preview lebih dulu. Pastikan konfigurasi Supabase Auth dan Edge Functions telah memakai project/domain clone.
6. Hubungkan domain komunitas setelah smoke test lolos, aktifkan HTTPS, lalu perbarui Site URL dan redirect URL Supabase Auth.

Vercel hanya membangun dan menyajikan frontend. Vercel tidak membuat schema database, akun admin, Storage bucket, atau secrets Edge Function.

### Hostinger/Apache

1. Arahkan DNS domain ke hosting komunitas baru dan aktifkan HTTPS.
2. Upload isi folder `dist` ke web root hosting (misalnya `public_html`), bukan folder `dist` sebagai subfolder.
3. Pastikan `index.html`, aset, dan aturan SPA fallback tersedia. Untuk Apache, pastikan `.htaccess` dari `public/` ikut masuk hasil deploy.
4. Jangan mengunggah `.env`, `node_modules`, service-role key, file lokal, atau source jika hosting hanya membutuhkan static build.
5. Pastikan konfigurasi Supabase Auth memakai domain baru.
6. Uji refresh langsung pada halaman publik, admin, member, event, dan Open Mic.

Perubahan `.env` frontend memerlukan build dan upload ulang `dist`.

## Tahap 9 — Uji sebelum diumumkan

### Isolasi layanan

- Domain mengarah ke hosting yang benar.
- Frontend memakai URL/key publishable milik Supabase project komunitas tersebut.
- Auth user, database, Storage, dan Edge Functions berada di project komunitas tersebut.
- Resend memakai akun/domain pengirim komunitas ini.
- Push memakai VAPID/webhook/Vault sendiri jika aktif.
- Tidak ada nama, logo, kontak, link, poster, email pengirim, atau URL tiket komunitas lain.

### Keamanan dan fitur

- Pengunjung publik tidak dapat membaca data pribadi pendaftar, bukti pembayaran, atau kolom internal.
- User login non-admin tidak dapat menjalankan operasi admin.
- Role operasional dibatasi pada scope yang benar.
- Uji registrasi publik/member, kapasitas, approval/attendance, event, order tiket, pembayaran, email, QR/check-in, expiry, dan upload sesuai fitur yang digunakan.
- Uji login/logout, reset/auth redirect, HTTPS, pembatasan Storage, serta error Edge Function.
- Periksa log tanpa menampilkan token, password, kode akses, nomor pembayaran, atau data pribadi.
- Uji desktop dan mobile serta route langsung/refresh.

## Tahap 10 — Operasional berkelanjutan

- Setiap pengelola bertanggung jawab atas biaya, billing, rotasi secret, admin, backup, dan incident response resource-nya.
- Aktifkan backup database dan dokumentasikan pemulihan.
- Batasi admin hanya kepada orang yang perlu; cabut akses ketika tidak lagi bertugas.
- Catat versi/commit yang sedang live per komunitas.
- Terapkan security update dan perbaikan bug secara terpisah ke setiap repository mandiri.

## Checklist ringkas per komunitas

- [ ] Repository baru dan remote Git sudah benar.
- [ ] Domain, DNS, hosting, dan HTTPS mandiri.
- [ ] Supabase organization/project/database mandiri.
- [ ] Paket migration lengkap telah diuji pada database kosong.
- [ ] RLS dan Storage policies sudah diuji dengan anon, non-admin, dan admin.
- [ ] Admin baru dibuat; migration seed credential tidak dijalankan.
- [ ] Resend account, domain, sender, dan API key mandiri.
- [ ] Push secrets/VAPID/Vault mandiri jika push diaktifkan.
- [ ] Secrets ticket-access unik; sender email dan tautan tiket tidak lagi menunjuk ke Cilegon.
- [ ] Login lintas perangkat diuji setelah migration aktif dan sebelum frontend dirilis.
- [ ] Ketersediaan tiket, notifikasi pembeli, serta badge per-menu diuji untuk role terkait.
- [ ] Popup promosi Event/Open Mic dan aturan tampilnya diuji tanpa ketergantungan pada Instagram.
- [ ] Branding statis dan dinamis sudah diperiksa.
- [ ] `.env` hanya berisi URL/key publik dari project baru dan tidak di-commit.
- [ ] `npm run typecheck`, `npm run lint`, dan `npm run build` lulus.
- [ ] Smoke test isolasi dan fitur lulus sebelum pengumuman.
