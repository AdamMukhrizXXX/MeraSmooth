# MeraSmooth Camera Plus

Kamera web PWA dengan zum lancar dan editor gambar yang berjalan sepenuhnya dalam browser.

## Ciri

- **Zum lancar sehingga 10x**: interpolasi animasi (requestAnimationFrame) ke had zum perkakasan kamera; kamera tanpa zum perkakasan menggunakan zum digital dengan pemotongan bingkai semasa rakaman.
- **Mod pencahayaan Auto / Off / On**: kilat (torch) melalui track constraints; Auto meminta pendedahan berterusan (`exposureMode: continuous`) jika disokong.
- **Editor gambar**:
  - Potong (nisbah 1:1, 4:3, 16:9, 9:16 atau bebas dengan seretan)
  - Pertingkat (kecerahan, kontras, ketepuan, ketajaman)
  - Naik resolusi 2K HD (2560px) dan 4K HD (3840px), diproses bertahap pada peranti
  - Buang latar belakang dengan model RMBG-1.4 (dimuat turun sekali ke browser, kira-kira 40 MB, kuantisasi q8)
- **PWA**: boleh dipasang, shell app di-cache, halaman utama tersedia luar talian.
- **Galeri**: gambar disimpan dalam IndexedDB pada peranti.

## Teknologi

Next.js (App Router) + TypeScript + Tailwind CSS 4, dijalankan dengan Bun. Editor AI menggunakan `@huggingface/transformers` yang di-import dinamik dari CDN semasa ciri digunakan, jadi tiada model berat dalam bundle.

## Menjalankan

```bash
bun install
bun run dev
```

Nota: akses kamera memerlukan HTTPS atau `localhost`.

## Kredit dan nota

- Komponen `components/reactbits/` diadaptasi daripada corak komponen [ReactBits](https://www.reactbits.dev) (ShinyText, AnimatedContent).
- Ikon app (`public/icons/`) ialah placeholder; ganti dengan logo rasmi apabila sedia.
