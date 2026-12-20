# Roadmap
- [x] Bonus member baru (5) dan lengkapi profil (4) terpisah di tab Poin Selamat Datang. Tes SQL rollback: 5+4=9, profil belum lengkap ditolak, klaim ulang/rebuat baris member tidak mengulang bonus, dua notifikasi tercatat. Layar/simpan diuji simulasi desktop/HP; login asli belum diuji.
- [x] Export/import Excel Varian Menu, Resep & HPP, Bahan WIP: tombol template/export/import dengan pratinjau langsung di masing-masing halaman; master gabungan memuat sheet varian. Uji simulasi desktop 1280 dan HP 390: unduhan terbaca, tambah/update dan HPP WIP benar, tidak ada perubahan stok. Login/simpan melalui akun asli belum diuji (Supabase eksternal).
- [x] Laporan X & Tutup Shift POS pas di HP/tablet: navigasi tanpa geser, kolom selaras, riwayat shift adaptif dan tombol cetak/PDF. Semua tab, hitung selisih dan buka detail Z diuji dengan data simulasi pada lebar 360/390/768/876/1024/1280; tanpa overflow atau kesalahan halaman. Login asli dan printer fisik belum diuji karena sesi Supabase eksternal tidak tersedia.
- [x] Tambahkan Ekspor PDF pada Laba Rugi Mitra Hub/Rider; isi mengikuti angka laporan yang sudah dimuat, tanpa mengubah perhitungan.
- [x] Laba rugi Mitra (sb_report) bisa dibuka: penjualan app outlet sendiri terbaca tanpa hak kasir/nomor HP; tombol Ekspor PDF di Laba Rugi Outlet; menu Financial Report dobel dihapus. Uji izin dengan identitas Bu Reni di database lulus; layar belum diuji lewat login Mitra asli.
- [ ] Samakan dasar hitung Laba Rugi Accounting (per unit, omzet per cara bayar + MDR QRIS) dengan Laba Rugi Outlet — menunggu keputusan owner.
- [x] Laba rugi: pos beban standar selalu tampil (Rp 0 bila kosong) di laporan outlet, per unit/PDF dan finance; kas keluar kasir masuk Beban Operasional Harian termasuk KPI dashboard. Bluru November kas keluar Rp206.900 lulus uji data riil; 4 tes baru lulus, tampilan desktop/HP diuji dengan simulasi. Akses tanpa login ditolak.
- [x] Laba rugi: jurnal bank/manual posted masuk outlet, per-unit/PDF, Hub dan KPI dashboard sesuai tanggal/cabang; jurnal auto tidak dihitung ulang. Bluru November gaji Rp1.400.000 + listrik Rp100.000, beban Rp1.706.900 dan laba Rp224.252; 6 tes dan uji SQL riil lulus, simulasi layar desktop/HP lulus. Laporan jurnal sudah membaca beban; ringkasan rider tidak menerima beban outlet. Catatan lama tidak diubah.
- [ ] Uji laporan laba rugi lewat akun HO/cabang asli — sesi Supabase eksternal tidak tersedia. RPC jurnal sengaja memerlukan SECURITY DEFINER dengan login/tenant/cabang terverifikasi; temuan keamanan lama tidak diubah.
- [x] POS Pesanan Rider: filter Brand Cetak Manual/Tambah Menu, default On The Wheels; pencarian tidak menembus brand, tes dan simulasi tablet/ponsel lulus.
- [x] Customer Ajak Teman: poin Back Office (10) lewat pembacaan publik terbatas, tanpa cadangan 50; akses layanan asli dan tampilan 10 terverifikasi; 10 tes lulus.
- [ ] Uji filter pengiriman dan klaim referral melalui akun kasir/customer asli — sesi Supabase eksternal tidak tersedia; tidak mengubah stok atau poin akun untuk pengujian.
- [x] Banner customer: gambar tanpa lapisan gelap, rasio 1:1 dan panduan zona isi; pilihan tujuan Menu/Panggil Rider dan 8 uji lulus; klik/form diuji dengan simulasi. Simpan melalui akun asli dan tampilan status bar iOS/Android fisik belum teruji karena sesi/perangkat tidak tersedia.
- [x] Pesan struk WhatsApp: simpan per cabang tanpa tertimpa editor printer, tag nama/data transaksi dan pratinjau; uji penerapan setelah membuka ulang.
- [x] Tombol kembali customer: safe-area pembayaran, menu tidak menghilang, riwayat halaman browser/Android dan tutup layar pembayaran terlebih dahulu.
- [ ] Perbaiki navigasi kembali customer (tombol, browser/Android, halaman sebelumnya) dan rapikan login/PIN tanpa mengizinkan pengambilalihan akun.
- [ ] Pemulihan PIN gratis lewat email yang terhubung ke akun, tanpa customer care; pertahankan nama, poin dan riwayat.
- [ ] Sederhanakan masuk member: nomor HP → PIN/aktivasi, pertahankan poin/riwayat, pemulihan gratis tanpa mengambil alih akun berdasarkan nama/nomor saja.
- [x] Lokasi customer: izin saat membuka aplikasi, tanpa tujuan bawaan, alamat mengikuti pin, ongkir sesuai titik terbaru dan konfirmasi sebelum bayar; 36 uji lulus, layar pembuka riil dan checkout simulasi GPS aktif/ditolak/perubahan titik diuji tanpa kesalahan.
- [ ] Uji delivery lokasi melalui akun pelanggan asli dan PWA/iOS/Android fisik — sesi Supabase eksternal dan perangkat fisik tidak tersedia; tarif/pembayaran/panggilan kurir nyata tidak diuji pada perubahan ini.
- [x] Online Orders menunggu sesi siap, admin melihat semua pesanan tenant dan kasir hanya cabangnya; pilihan tarif kurir cadangan termasuk pesanan lama selesai dengan konfirmasi belum diantar, pengunci ganda, 44 uji dan uji SQL riil lulus; dialog ponsel/tablet diuji dengan simulasi. Tidak memanggil driver berbayar.
- [x] Pemeriksaan lintas alur: pelacakan dari riwayat/detail/pemulihan customer, POS, dan Back Office; tombol cadangan terkonfirmasi; laporan/rincian/dashboard/laba-rugi membaca pesanan app berbayar tanpa duplikasi; 60 uji lulus dan alur pelanggan/kasir diuji dengan simulasi. Pesanan lama, izin, dan pengaturan tidak diubah.
- [x] Kurir: tombol cadangan hanya jika belum terpesan, status/link pelacakan bersama di POS dan Back Office; riwayat Zeger App kasir dapat dibuka dan mengikuti cabang. 37 uji lulus, layar desktop/tablet/ponsel diuji dengan pengiriman simulasi; akses tanpa login ditolak.
- [ ] Uji riwayat/pelacakan melalui akun kasir dan Back Office asli — sesi Supabase eksternal tidak tersedia; pesanan lama selesai tanpa pilihan kurir tidak dipanggil ulang.
- [x] Delivery: kurir tersimpan saat checkout, booking server setelah pembayaran terverifikasi, pengunci booking ganda, tracking/kegagalan jelas; 40 uji lulus, tarif Biteship live berhasil, sesi tidak sah ditolak. Pesanan lama selesai tidak dipanggil ulang.
- [ ] Uji booking/driver Biteship nyata — memerlukan pesanan baru berbayar dan akun pelanggan asli; tidak membuat panggilan kurir berbayar untuk pengujian.
- [x] Dropdown member solid; filter/tag channel transaksi; potongan mengikuti reward; editor benefit Zeger Plan + DOKU + voucher bersama. 32 uji lulus, 6 aturan aktivasi/kuota diuji tanpa menyimpan data percobaan; tampilan ponsel/tablet diverifikasi dengan data simulasi.
- [ ] Uji pembayaran paket DOKU → pemakaian voucher di kasir/rider/customer melalui akun asli — sesi Supabase eksternal tidak tersedia; paket lama memerlukan konfigurasi benefit menu/nilai oleh pengelola sebelum dijual.
- [x] Riwayat customer tanpa kedip, nomor transaksi resmi yang sama, pencarian nama/HP/kode dan scan member bersama di POS kasir/rider; 20 uji lulus dan layar ponsel/tablet diuji dengan data contoh.
- [ ] Uji belanja member → poin → riwayat customer melalui kasir/rider asli dan scan kamera fisik — sesi Supabase eksternal serta perangkat kamera asli tidak tersedia.
- [x] Perbaiki Pick Up: status tanpa rider, unduh QR tanpa navigasi, pesanan/bukti bayar di POS cabang; 12 uji lulus dan layar ponsel/kasir diuji dengan pesanan simulasi. Satu pesanan riil yang tertahan dipulihkan menjadi pending.
- [ ] Uji alur baru dengan akun pelanggan/kasir asli, simpan QR ke Foto iPhone, suara dan cetak stiker fisik — sesi Supabase eksternal dan perangkat fisik tidak tersedia.
- [ ] Audit temuan keamanan lama — 124 temuan sebelum perubahan ini; dua RPC baru sengaja memerlukan SECURITY DEFINER dengan pemeriksaan pemilik/cabang dan tanpa akses anonim.
- [x] Pembayaran QRIS tanpa WhatsApp: pop-up otomatis di kasir termasuk pesanan saat POS dibuka, terima/cetak stiker, bukti bayar pada riwayat pelanggan; tiga uji lulus dan alur layar diuji dengan data simulasi.
- [ ] Uji pembayaran QRIS sampai cetak fisik melalui akun pelanggan/kasir asli — sesi Supabase eksternal dan printer fisik tidak tersedia.
- [x] Menu Pick Up/Delivery memakai katalog publik terbatas per outlet dan dimuat ulang setelah login/pilih outlet; 14 uji lulus, 121 menu riil tampil di browser desktop/ponsel.
- [ ] Uji Pick Up/Delivery setelah login pelanggan asli — sesi pengujian Supabase eksternal tidak tersedia.
- [x] Perbesar ikon member iPhone; pemasangan baru membuka /customer-app, bukan FlowF&B. Enam uji lulus, ikon termuat, layar pembuka → login diuji di browser; pemasangan iPhone fisik belum diuji.
- [x] Halaman member per bisnis /c/:slug dan /customer-app/:slug: nama/logo, profil dan riwayat poin server-scoped; Zeger, bisnis kedua, slug tidak valid dan HP diverifikasi.
- [x] Tombol pesan WhatsApp nota, poin dan review manual di POS/CRM; template dan link Google Review per tenant pada Kampanye; 12 uji lulus.
- [ ] Uji simpan pesan CRM, poin member dan WhatsApp dari POS melalui akun asli — sesi Supabase eksternal tidak tersedia.
- [ ] Satu identitas member untuk beberapa bisnis — identifier pelanggan masih unik global; pendaftaran tenant lain ditolak, tidak dipindahkan otomatis.
- [x] CRM mandiri: dashboard, pelanggan, segmentasi, loyalty, reward, riwayat poin, ulang tahun dan kampanye manual; akses mengikuti lingkup CRM/loyalty yang sudah ada.
- [ ] CRM: pengiriman resmi/otomatis WhatsApp, email dan media sosial — layanan dan pencatatan persetujuan pelanggan belum tersedia.
- [ ] Uji CRM melalui login HO asli — sesi terautentikasi tidak tersedia pada Supabase eksternal.
- [x] Perbaiki identitas admin manage-staff-auth dan role staf format baru; layanan terpasang dan menolak sesi tidak valid.
- [ ] Uji reset password staf melalui login HO asli — sesi login tidak tersedia pada Supabase eksternal; operasi reset nyata belum terverifikasi.
- [x] Tautan reset dari login staf/pelanggan menuju domain resmi; halaman menunggu validasi sesi recovery sebelum menampilkan formulir.
- [ ] Uji reset melalui email sungguhan — Supabase eksternal tidak menyediakan sesi recovery uji atau akses pengaturan redirect hosted.
- [x] Tombol Ubah Password dan Gunakan 123456, pembuatan staf lewat layanan admin terverifikasi; tujuh uji batas akses lulus.
- [ ] Aktifkan operasi admin dan reset akun Bu Reni — kunci yang diberikan ditolak Supabase (403 not_admin); penggantian kunci service_role dibatalkan pengguna. Pengujian melalui akun admin asli belum tersedia pada Supabase eksternal.
- [x] Perbaiki sisa stok pesanan rider agar memakai retur shift terakhir (Pak Tri Z-005: 25, bukan 64); enam uji regresi lulus dan data riil mengonfirmasi 39/25 per shift.
- [ ] Uji tombol Tambahkan Sisa Stok pada akun Hub asli — sesi terautentikasi tidak tersedia pada Supabase eksternal.
- [x] Back Office Customer App Settings: urutan kategori tersimpan dan diterapkan ke filter serta bagian menu, termasuk tamu QR.
- [ ] Uji simpan urutan kategori dengan akun admin asli — sesi terautentikasi tidak tersedia pada Supabase eksternal.
- [x] QR meja langsung membuka menu tanpa login; checkout nama + nomor HP, bayar di kasir; bill dan tiket dapur diuji tanpa meninggalkan data uji.
- [ ] Login pelanggan nomor HP + OTP — provider SMS Supabase belum aktif.
- [x] KDS multi-station (Barista/Dapur), SLA, recall
- [x] FlowF&B marketing website + company onboarding signup
- [ ] Superadmin SaaS module toggles (per-tenant feature flags)
- [ ] Full multi-tenant provisioning (tenants table, tenant_id on data) — follows docs/saas-blueprint.md
- [x] Hero pakai foto model upload user (background dihapus)

## Integrasi workspace baru (Okt 2026)
- [x] Google Maps Platform terhubung (Managed by Lovable) — browser key diverifikasi lewat get-maps-key
- [x] Supabase tetap aktif (87 tabel terbaca) — Edge Function get-maps-key di-deploy ulang
- [ ] Maps di domain custom flowfnb.flowsstack.com — perlu API key milik sendiri (managed key hanya untuk *.lovable.app)

## Mobile apps (Oct 2026)
- [x] POS kasir fit HP & tablet (bottom cart drawer, compact header)
- [x] Kasir, Rider, Customer installable on Android/iOS home screen (manifest + icons)
- [x] Rider & Customer instant taps + safe-area for phone notches
- [ ] Native store apps (Capacitor) — needs user to export to GitHub & build locally

## Customer App redesign (Okt 2026) — Zeger brand, 3D, Apple-glass
### Fondasi
- [x] Webfont Plus Jakarta Sans + Sora dimuat
- [x] Design layer `cx-*` di index.css (raised red button, glass select, 3D depth, ticket, coin, skala tipografi)
- [x] Aset 3D (cup iced/hot, botol, koin, scooter, paper bag, gift, crown)

### Layar
- [x] CustomerHome — hero banner dari Promo Banner Management + fallback, kartu poin 3D, channel picker
- [x] CustomerMenu — grid clean, kategori pill glass, placeholder gelas 3D
- [x] CustomerProductDetail — opsi glass + animasi tekan, potensi poin, sticky footer
- [x] CustomerVouchers — kartu tiket scalloped, klaim + kode promo
- [x] CustomerLoyalty — warna Zeger, reward dari loyalty_rewards
- [x] CustomerPromoReward — data nyata (promo_banners + loyalty_rewards)
- [x] CustomerSubscription — MyZeger Plan
- [x] CustomerOutletList — pilih outlet + jarak dikirim ke checkout
- [x] CustomerCartNew + CustomerCheckout — outlet asli, voucher, poin, ongkir
- [x] CustomerProfile, CustomerCare, CustomerNotifications, CustomerReferral
- [x] BottomNavigation — floating glass dock
- [x] CustomerAuth — layar masuk/daftar brand Zeger
- [x] CustomerOrders — daftar pesanan gaya baru
- [x] CustomerPaymentMethod — pilih pembayaran (glass + raised)
- [x] CustomerOrderWaiting / CustomerOrderSuccess — animasi 3D
- [x] CustomerOrderTracking + OrderDetail — peta & struk
- [x] CustomerMap (On The Wheels) — panggil rider via WhatsApp
- [x] CustomerStreetComingSoon

### Perbaikan fungsi
- [x] Nomor Zeger Care → +62 813-3180-488
- [x] Voucher kedaluwarsa diperpanjang + RPC claim_voucher idempoten
- [x] Banner promo kedaluwarsa diperpanjang; fallback gambar bila kosong
- [x] Outlet terpilih (id + jarak) terbawa ke checkout
- [x] Ongkir / diskon ongkir / biaya kemasan dapat diatur di Back Office (Customer App Settings → Ongkir & Biaya)
- [ ] Harga & benefit paket MyZeger Plan masih contoh — menunggu harga final dari owner
- [ ] 114 temuan linter Supabase lama (SECURITY DEFINER dll) — tunggu persetujuan owner
- [x] POS 3 printer (Kasir/Kitchen/Label) + Bluetooth langsung ESC/POS & TSPL
- [ ] Pisah 3 APK Android (POS, Rider, Customer) — lanjutan
- [ ] Uji cetak fisik Bluetooth XP-420B di tablet

## Printer stiker (Okt 2026)
- [x] POS bisa pakai printer Bluetooth yang sudah dipairing di tablet (Bluetooth Classic) — perlu build ulang APK
- [x] Filter printer stiker/dapur per Brand (selain kategori & menu)
- [x] QR meja smart hybrid (scan → web order / app), cetak QR, status meja di POS
- [x] Back Office: Manajemen Meja & QR per cabang, pengaturan bersama POS dan cetak QR.
- [ ] Uji tambah/edit meja dan sinkron POS dengan akun asli — koneksi Supabase eksternal tidak menyediakan sesi uji terautentikasi.
- [x] Alur panggil rider end-to-end: status 3D (dipanggil/diterima/menuju/sampai), tombol 'Sudah sampai' rider, chat WA dengan pesan otomatis + patokan lokasi
