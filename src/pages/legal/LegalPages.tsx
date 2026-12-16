import { Link } from 'react-router-dom';
import { BUSINESS as B } from './BusinessInfo';

export function LegalFooter() {
  return (
    <footer className="border-t mt-10 pt-6 pb-8 text-xs text-muted-foreground space-y-2">
      <p className="font-semibold text-foreground">{B.name}</p>
      <p>{B.address}</p>
      <p>Customer Care: {B.phone} · {B.email}</p>
      <nav className="flex flex-wrap gap-3 pt-2">
        <Link to="/faq" className="underline">FAQ</Link>
        <Link to="/terms" className="underline">Syarat & Ketentuan</Link>
        <Link to="/refund-policy" className="underline">Kebijakan Refund</Link>
        <Link to="/kontak" className="underline">Kontak</Link>
      </nav>
    </footer>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-2xl px-5 py-10">
        <Link to="/customer-app" className="text-sm text-primary">← {B.name}</Link>
        <h1 className="text-2xl font-bold mt-4 mb-6">{title}</h1>
        <div className="space-y-4 text-sm leading-relaxed">{children}</div>
        <LegalFooter />
      </div>
    </main>
  );
}
const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-base font-semibold pt-2">{children}</h2>;

const faqs = [
  ['Bagaimana cara memesan?', 'Buka aplikasi/website Zeger Coffee, pilih outlet, pilih menu, masukkan ke keranjang, lalu lanjutkan ke pembayaran.'],
  ['Metode pembayaran apa saja yang tersedia?', 'Tunai di outlet, QRIS, transfer bank virtual account, dan e-wallet melalui payment gateway resmi.'],
  ['Berapa lama pesanan diproses?', 'Umumnya 5–15 menit untuk pick up/dine-in. Delivery tergantung jarak dan kondisi pengiriman.'],
  ['Bagaimana cara mendapatkan poin member?', 'Masuk sebagai member dengan nomor HP. Setiap transaksi yang berhasil otomatis menambah poin yang bisa ditukar dengan reward.'],
  ['Apakah poin bisa kadaluarsa?', 'Ya, poin memiliki masa berlaku sesuai ketentuan program loyalitas yang tertera di aplikasi.'],
  ['Pesanan saya salah atau tidak sesuai, apa yang harus dilakukan?', 'Hubungi Customer Care melalui WhatsApp dengan menyertakan nomor pesanan dan foto. Lihat juga Kebijakan Refund.'],
  ['Apakah data saya aman?', 'Data pribadi hanya digunakan untuk memproses pesanan dan program member. Data pembayaran diproses langsung oleh payment gateway dan tidak disimpan oleh kami.'],
];

export function FAQPage() {
  return <Shell title="FAQ — Pertanyaan Umum">
    {faqs.map(([q, a]) => <div key={q}><H>{q}</H><p className="text-muted-foreground">{a}</p></div>)}
  </Shell>;
}

export function TermsPage() {
  return <Shell title="Syarat & Ketentuan">
    <p>Dengan menggunakan aplikasi dan website {B.name}, Anda menyetujui syarat & ketentuan berikut.</p>
    <H>1. Layanan</H><p>{B.name} menyediakan pemesanan minuman dan makanan untuk dine-in, take away, pick up, dan delivery, serta program member/loyalitas.</p>
    <H>2. Akun</H><p>Pengguna wajib memberikan nama dan nomor HP yang valid. Pengguna bertanggung jawab menjaga kerahasiaan kode OTP dan akunnya.</p>
    <H>3. Harga & Pembayaran</H><p>Harga ditampilkan dalam Rupiah dan dapat berubah sewaktu-waktu. Pesanan diproses setelah pembayaran berhasil dikonfirmasi oleh payment gateway atau kasir.</p>
    <H>4. Pembatalan</H><p>Pesanan yang sudah dibayar dan mulai diproses tidak dapat dibatalkan, kecuali sesuai Kebijakan Refund.</p>
    <H>5. Poin & Voucher</H><p>Poin dan voucher tidak dapat diuangkan, tidak dapat dipindahtangankan, dan memiliki masa berlaku. Penyalahgunaan dapat menyebabkan pembatalan poin.</p>
    <H>6. Privasi</H><p>Data pribadi digunakan untuk memproses pesanan, layanan pelanggan, dan program member. Kami tidak menjual data pribadi kepada pihak lain.</p>
    <H>7. Perubahan</H><p>{B.name} berhak mengubah syarat & ketentuan ini. Perubahan berlaku sejak dipublikasikan di halaman ini.</p>
    <H>8. Kontak</H><p>Pertanyaan dapat disampaikan ke {B.phone} atau {B.email}.</p>
  </Shell>;
}

export function RefundPolicyPage() {
  return <Shell title="Kebijakan Refund">
    <H>Kondisi yang dapat direfund</H>
    <ul className="list-disc pl-5 space-y-1"><li>Pembayaran berhasil tetapi pesanan tidak diproses atau outlet tutup.</li><li>Produk yang diterima salah, kurang, atau rusak.</li><li>Pembayaran terpotong ganda.</li></ul>
    <H>Cara mengajukan</H><p>Hubungi Customer Care via WhatsApp {B.phone} maksimal 1×24 jam setelah transaksi, sertakan nomor pesanan, bukti pembayaran, dan foto produk (bila ada).</p>
    <H>Proses & waktu</H><p>Pengajuan diverifikasi maksimal 2×24 jam kerja. Jika disetujui, dana dikembalikan ke metode pembayaran asal dalam 3–14 hari kerja tergantung bank/e-wallet, atau berupa penggantian produk sesuai pilihan pelanggan.</p>
    <H>Tidak dapat direfund</H><ul className="list-disc pl-5 space-y-1"><li>Perubahan selera setelah pesanan dibuat.</li><li>Kesalahan alamat/data yang diinput pelanggan.</li><li>Pengajuan melewati batas waktu.</li></ul>
  </Shell>;
}

export function ContactPage() {
  return <Shell title="Kontak Kami">
    <p><b>{B.name}</b></p>
    <p><b>Alamat:</b> {B.address}</p>
    <p><b>Telepon / WhatsApp:</b> <a className="text-primary underline" href={`https://wa.me/${B.wa}`}>{B.phone}</a></p>
    <p><b>Email:</b> <a className="text-primary underline" href={`mailto:${B.email}`}>{B.email}</a></p>
    <p><b>Jam layanan:</b> {B.hours}</p>
  </Shell>;
}
