# CAPTAIN YAMUK — kalıcı kurallar
Tam spec: docs/SPEC.md (sadece görevdeki bölümü oku, tamamını okuma).

- Stack: Vite + TypeScript + Three.js. Büyük bağımlılık ekleme. CDN yok.
- GitHub Pages alt dizin: vite base = '/captain-yamuk/'. Tüm asset yolları import.meta.env.BASE_URL ile.
- Mobil öncelikli, yatay ekran. Kontroller büyük, safe-area uyumlu.
- Arayüz dili Türkçe.
- Görsel: stylized, yuvarlak hatlı (lathe/extrude/bevel, smooth normals). Küp karakter, blok araç, kutu gemi, üçgen ağaç YASAK.
- Dış model kullanırsan sadece CC0/uygun lisans; docs/ASSETS.md'ye yaz.
- Sahte buton/ekran/istatistik yok. Bitmeyen özelliği menüde "Yakında" diye kilitli göster.
- Sahne değişiminde geometry/material/texture dispose et.
- Grafik kalitesi: low/medium/high (gölge, pixelRatio, efektler).
- Her görev sonunda: `npx tsc --noEmit` + `npm run build` geçmeli, kısa rapor ver (yapılan / eksik). Uzun açıklama yazma.
