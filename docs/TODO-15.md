# Görev 15 — Büyük revizyon (yapılacaklar)

Sırayla ilerlenir. Her bölüm bitince `npx tsc --noEmit` + `npm run build` + ilgili Playwright testleri, commit ve işaretleme yapılır. Oturum biterse kaldığı yerden devam edilir.

## A) Kritik hatalar
- [x] A1. DP sol joystick takılması: pointerId takibi; pointerup/pointercancel/lostpointercapture/blur'da sıfırlama. İlk kullanımda kısa eğitim ("Sol: gemiyi kaydır, Sağ: burnu çevir"). İticilerde ok/köpük geri bildirimi.
- [x] A2. Butonlara geç tepki: pointerdown ile tetikleme, touch-action: manipulation, büyük dokunma alanı, anında basılma animasyonu. Görünmez katmanların dokunmayı engellemediğinin kontrolü.
- [x] A3. FPS: tüm sahnelerde renderer.info ile draw call/üçgen ölçümü. TikTuk'ta statik geometri birleştirme, trafik/ağaç InstancedMesh, LOD, araç çevresinde küçük gölge frustumu, döngüde nesne oluşturmama. "Yüksek" kalite: pixelRatio min(dpr,2), antialias, dinamik çözünürlük yüksek kaliteyi ezmesin. Hedef: orta segment telefonda 50+ FPS.
- [x] A4. Yürüyüş: hıza bağlı adım uzunluğu, ayak kayması yok, animasyon gerçek hızla senkron, daha sakin yürüme hızı.
- [x] A5. Kayıt: kaldığı yerden devam (sahne, konum, saat, görevler, mesajlar). Menüde "Devam Et". Cihaz başına save, backend yok. _(Not: DP/TikTuk ortasında çıkılırsa gemideki son konuma — köprüüstü — dönülür. Saat alanı E3 ile dolacak.)_
- [x] A6. Yatay ekran zorunluluğu: Android'de fullscreen + screen.orientation.lock; iOS'ta dikeyken tam ekran "telefonu yan çevir" katmanı.
- [x] A7. PWA ikonu: yamuk can simidi + içinde küçük dümen; tüm boyutlar, maskable, apple-touch-icon.

## B) Kuzenler grubu
- [x] B1. "Aile grubu" → "Kuzenler" her yerde. Göndericiler: Belemir, Berke, Oktay, Gürcan, Aslı, Oğuz, Almira. "Kızım/oğlum" hitapları kalkar.
- [x] B2. Karakterler: Berke ve Oğuz kaptanla uğraşır; Almira özgün çizilmiş sticker'lar atar; Belemir yurtdışı siparişi ister; Gürcan bedelli komando anıları anlatır; Oktay ve Aslı ara sıra yorum yapar.
- [x] B3. Prosedürel küçük görsel mesajlar (örn. yamuk park etmiş araba). Gerçek fotoğraf yok.
- [x] B4. Büyük mesaj havuzu, son gösterilenleri hatırlama (tekrarsız).

## C) Telefon
- [x] C1. Telefon butonu; Kuzenler sohbeti (geçmiş dahil), uydurma sosyal akış (gerçek marka yok), galeri (yamuk fotoğraflar).
- [x] C2. Telefondayken karakterin telefona bakma animasyonu.

## D) Yamukluk dengesi
- [x] D1. Her girişte farklı nesneler (kayıtlı seed), aynı anda 2-4 yamuk, max ~10°, sürekli yamukluk yok.
- [x] D2. Kamara çerçevesi düzeltildikten birkaç saniye sonra tekrar yamulur; kaptan söylenir (farklı replikler).
- [x] D3. En az 4 farklı düzeltme animasyonu (döndürüp oturtma, sallanma, kaydırma, hafif vurma), nesne türüne göre.

## E) Gemi hayatı
- [x] E1. İç mekânda hafif yalpa (kamera + sallanan lambalar), kötü havada artar; Ayarlar'da "hareket hassasiyeti".
- [x] E2. NPC sohbetleri: çok satırlı diyalog, 2-3 cevap seçeneği, tekrarlamayan replikler.
- [x] E3. Vardiya düzeni: 4 saat nöbet / 4 saat istirahat (hızlandırılmış saat, ekranda saat ve durum). İstirahatte uyku/telefon/gezme serbest.
- [x] E4. Beybaba (1. Zabit) devriyesi: nöbette boş gezerken görüş konisi, "!" uyarısı, saklanma/kaçma; yakalanınca komik azar + XP cezası.
- [x] E5. Nöbette DP uzun süre kontrol edilmezse sürüklenme, heading kayması, ekranın yavaşça yamulması, Kuzenler mesajı.

## F) Gemi sürüşü ve deniz trafiği
- [x] F1. Transit modu: köprüüstünden gaz + dümen ile sür, sonraki çalışma noktasına git, orada DP'ye geç.
- [x] F2. Deniz trafiği (tekne, konteyner gemisi, balıkçı), az sayıda ve LOD'lu.
- [x] F3. Rastgele olay: yanan gemi (ateş/duman partikülü, telsizden mayday, yardım görevi).

## G) TikTuk
- [ ] G1. TikTak adı her yerde TikTuk.
- [ ] G2. Hikâye: havalimanından kiralama → köprü → eve çok yakın → "Bu bölgede TikTuk park edilemez / hizmet alanı dışında" → ikinci köprü ücretiyle havalimanına dönüş.
- [ ] G3. Haritada hizmet alanı sınırı; uyarıda kaptanın sinirlenme animasyonu ve Kuzenler'den dalga mesajları; sonuçta "Eve 300 metre kala geri döndün" özeti.
- [ ] G4. "Asrın Ulaşım Planlamacısı" açıklaması hikâyeye göre güncellenir.

## H) Son
- [ ] H1. SPEC §16 çözünürlüklerinde Playwright testleri + ekran görüntüleri; joystick bırakma, kayıt/devam, yatay zorunluluğu testleri.
- [ ] H2. Commit + push, Pages deploy takibi, canlı URL; docs/TASK15-REPORT.md (yapılan/eksik).
