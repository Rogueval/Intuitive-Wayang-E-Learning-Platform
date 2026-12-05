# Pancasila Jaya – Website Statis

Website statis (HTML, CSS, JavaScript biasa), tanpa build tool.

## Struktur folder

    index.html          Beranda
    tentang.html        Tentang Pancasila (belum diisi)
    wayang.html         Bagian Wayang        -> teman 1
    wayang-ar.html      Bagian Wayang AR     -> teman 2
    galeri.html  artikel.html  kontak.html    (belum diisi)
    css/style.css       gaya bersama
    css/wayang.css      gaya khusus Wayang
    css/wayang-ar.css   gaya khusus Wayang AR
    js/site.js          header, menu, footer, sprite ikon (dipakai semua halaman)
    js/wayang.js        skrip khusus Wayang
    js/wayang-ar.js     skrip khusus Wayang AR
    assets/wayang/      gambar/model untuk Wayang
    assets/wayang-ar/   model 3D / aset untuk Wayang AR

## Melihat di komputer

Buka `index.html` langsung di browser. Untuk fitur kamera/AR, jalankan server lokal:

    python3 -m http.server 8000

lalu buka http://localhost:8000

## Upload ke GitHub dan aktifkan GitHub Pages

1. Buat repository baru, lalu upload ISI folder ini (bukan file zip-nya).
2. Buka Settings -> Pages -> Source: "Deploy from a branch" -> Branch: `main`, folder `/ (root)` -> Save.
3. Tunggu 1-2 menit. Situs aktif di `https://USERNAME.github.io/NAMA-REPO/`.

## Pembagian kerja (supaya tidak bentrok)

| Bagian     | File yang diedit                                                        |
|------------|-------------------------------------------------------------------------|
| Wayang     | `wayang.html`, `css/wayang.css`, `js/wayang.js`, `assets/wayang/`       |
| Wayang AR  | `wayang-ar.html`, `css/wayang-ar.css`, `js/wayang-ar.js`, `assets/wayang-ar/` |
| Lainnya    | pemilik repository                                                      |

Aturan singkat:
- Isi konten di antara komentar `MULAI BAGIAN ...` dan `SELESAI BAGIAN ...` di HTML masing-masing.
- Jangan ubah `css/style.css` dan `js/site.js` tanpa memberi tahu tim (dipakai semua halaman).
- Pakai nama file huruf kecil tanpa spasi (GitHub Pages membedakan huruf besar/kecil).
- Gunakan branch masing-masing lalu Pull Request ke `main`.
- Halaman baru: salin `wayang.html`, ubah `data-page` dan judulnya, lalu tambahkan di `PAGES` dalam `js/site.js`.
