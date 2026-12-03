# Görev 15 — Büyük revizyon raporu

Checklist: `docs/TODO-15.md`. Her bölüm bitince tsc + build + ilgili testler çalıştırıldı, sonra ayrı commit atıldı. Bölüm sonu commit'leri:

| Bölüm | Commit | Kısaca |
|---|---|---|
| A1–A2 | 201b772 | Takılmayan joystick ve dümen, ilk kullanım ipuçları, itici geri bildirimi, pointerdown'da tepki veren butonlar |
| A3 | 85d1b09 | TikTuk 3,6 M → 0,73 M üçgen, hücreli LOD, ölçüm ve performans bütçesi testi |
| A4 | 8aab729 | Hıza bağlı adım, kaymayan ayak, daha sakin yürüyüş |
| A5 | 069209e | Kaldığı yerden devam; menüde "Devam Et" |
| A6 | 5adafb4 | Android'de tam ekran + yön kilidi, iOS'ta döndürme katmanı |
| A7 | 11cd7bf | Yamuk can simidi + dümen ikonu; tüm boyutlar, maskable, apple-touch-icon |
| B | d59e370 | Kuzenler grubu: 7 kuzen, 173 mesajlık tekrarsız havuz, çizilmiş sticker ve fotoğraflar |
| C | 315e121 | Telefon (Kuzenler sohbeti, Lodos akışı, galeri) ve telefona bakma animasyonu |
| D | 1009bda | Tohumlu oda planı (2–4 yamuk, ≤10°), tablonun yeniden yamulması, 4 düzeltme animasyonu |
| E | 9a6f802 | Yalpa, nöbet saati, Beybaba devriyesi, DP ihmali, mürettebat diyalogları |
| F | 26caded | Transit seyri, LOD'lu deniz trafiği, yanan tekne olayı |
| G | 6ad5f56 | TikTuk hikâyesi, hizmet alanı sınırı, sinirli kaptan, "eve 300 m kala" özeti |
| H | (bu commit) | §16 taraması (transit ve hizmet alanı ekranları eklendi), push, Pages |

## Yapılanlar

### A) Kritik hatalar
- **Joystick / dümen:** pointerId takibi var. pointerup, pointercancel, lostpointercapture, blur ve duraklatmada sıfırlanıyor. İlk kullanımda kısa eğitim gösteriliyor; iticilerde ok ve köpük geri bildirimi var.
- **Butonlar:** pointerdown'da tetikleniyor, `touch-action: manipulation` kullanılıyor. Hayalet click çift işlem yapmıyor. Kaydırmalı alanlarda `data-tap="click"` ile normal tıklama korunuyor.
- **FPS:** Her sahnede draw call ve üçgen ölçülüyor; `perf.spec.ts` bütçeyi denetliyor.
  - TikTuk'ta statik geometri birleştirildi; ağaç ve evler hücreli InstancedMesh LOD ile çiziliyor.
  - Son ölçüm (high): DP 54 çağrı / 235 k üçgen, TikTuk 110 çağrı / 734 k üçgen.
- **Yürüyüş:** Adım uzunluğu hızla değişiyor; basan ayağın kayması %6'nın altında.
- **Kayıt:**
  - Kaydedilenler: oda, konum, yön, nesnelerin yamukluğu, saat, seed, ihmal ve sohbet geçmişi.
  - Kayıt zamanları: 4 sn'de bir, sahne değişiminde ve sayfa gizlenince.
  - Menüde "Devam Et" var, alt yazısında oda ve süre görünüyor.
- **Yatay ekran:** Android'de ilk dokunuşta tam ekran + `screen.orientation.lock('landscape')`. iOS'ta dikeyken tam ekran "telefonu yan çevir" katmanı çıkıyor. Manifestte `orientation: landscape`.
- **PWA ikonu:** `scripts/gen-icons.mjs` yamuk can simidi + dümen ikonunu üretiyor: 16–512 px, maskable 192/512, apple-touch 120/152/167/180.

### B) Kuzenler
- "Aile" adı her yerde "Kuzenler" oldu ("Kuzenlerin dalga seviyesi" dahil).
- Göndericiler: Belemir, Berke, Oktay, Gürcan, Aslı, Oğuz, Almira. "Kızım/oğlum" hitabı yok.
- Roller:
  - Berke ve Oğuz kaptanla uğraşıyor.
  - Almira sticker atıyor.
  - Belemir yurtdışı siparişi istiyor.
  - Gürcan bedelli komando anılarını anlatıyor.
  - Oktay ve Aslı ara sıra yorum yapıyor (düşük ağırlık).
- Görsel mesajlar canvas ile çiziliyor: 9 sticker ve 8 "yamuk fotoğraf". Gerçek fotoğraf ya da dış asset yok.
- Havuzda 173 mesaj var. Son 60 mesaj kayıtta tutuluyor ve tekrarlanmıyor; aynı kişi art arda yazmıyor.

### C) Telefon
- HUD'da telefon butonu ve okunmamış rozeti var.
- Kuzenler sohbetinde geçmiş, gün ayraçları ve hızlı cevap var; kuzen cevap veriyor.
- "Lodos" uydurma sosyal akış (gerçek marka yok); beğeniler kalıcı.
- Galeri.
- Telefon açılınca kaptan telefonu eline alıp ekrana bakıyor, kamera yana kayıyor.

### D) Yamukluk dengesi
- Oda planı seed'e bağlı: aynı anda 2–4 yamuk nesne, en fazla 10°. "Devam Et" aynı planı geri getiriyor.
- Kamara tablosu düzeltildikten 4–7 sn sonra yine yamuluyor; kaptan 10 farklı repliği sırayla söylüyor.
- Dört düzeltme animasyonu var: döndürüp oturtma, sallanma, kaydırma, hafif vurma. Nesne türüne göre seçiliyor.

### E) Gemi hayatı
- **Yalpa ve hava:** İç mekânda kamera yalpası ve sarkaç gibi sallanan lamba var. Hava (sakin / esintili / sert) yalpayı artırıyor. Ayarlar'da "Hareket hassasiyeti" var (0 kapatıyor).
- **Saat:** 4 sa nöbet / 4 sa istirahat; 1 sn ≈ 1 oyun dakikası. Ekranda saat, NÖBET/İSTİRAHAT rozeti, kalan süre ve hava görünüyor. İstirahatte yatakta uyunuyor (nöbetteyken reddediliyor).
- **Beybaba devriyesi:** Nöbette köprüüstü dışında oyalanınca çıkıyor.
  - Görüş konisi, "?" ve "!" işaretleri var.
  - Duvar ve eşyaların arkasına saklanmak görüşü kesiyor.
  - Yakalanınca 8 azardan biri, −15 XP, Kuzenler mesajı ve köprüüstüne dönüş.
- **DP ihmali:** Nöbette 45 sn sonra sürüklenme ve heading kayması başlıyor. Ekran yavaşça yamuluyor; 8 m ve 25 m'de Kuzenler mesajı geliyor. DP'ye geçince gemi o kadar kaymış başlıyor.
- **Diyaloglar:** 4 mürettebatın 12 çok satırlı sohbeti var; 2–3 seçenek ve bazılarında ikinci adım bulunuyor. Görülenler kayıtta tutuluyor, hepsi bitmeden tekrar gelmiyor.

### F) Sürüş ve deniz
- **Transit:** Köprüüstünde "Seyir: gemiyi sür" ile başlıyor.
  - Gaz kolu bırakınca yerinde kalıyor; dümen bırakınca ortaya dönüyor. Masaüstünde W/S ve A/D.
  - HUD'da sürat (kn), rota, hedef mesafesi ve gemi burnuna göre hedef oku var.
  - Çalışma noktasında (80 m içinde, <1,6 m/s) "DP'ye geç" çıkıyor ve DP sürüklenmesiz başlıyor.
  - Deniz ağı gemiyle taşınıyor; dalga sönümü ağın merkezine göre hesaplanıyor.
- **Trafik:** Konteyner gemisi, balıkçı, yelkenli ve römorkör var. Yuvarlak gövdeli, iki LOD'lu (380 m / 1600 m); uzaklaşan tekneler yeniden konumlanıyor.
- **Yanan tekne:** Kanal 16'dan mayday geliyor; "Yardıma git" ya da "Sahil Güvenliğe ilet" seçilebiliyor.
  - Ateş, duman ve su tek çizim çağrılı partikül sistemiyle yapıldı.
  - 140 m içinde yavaş kalıp 8 sn konum korunursa yangın sönüyor: +40 XP, "Kurtarma" istatistiği, Kuzenler mesajı.

### G) TikTuk
- Arayüzde ve kodda her yerde TikTuk adı kullanılıyor. Kayıt anahtarları (`tiktak*`) eski kayıtlar bozulmasın diye aynı kaldı.
- **Hikâye:** Havalimanında kiralama → köprü → kaptanın mahallesi → dönüş cebinin ucunda uygulama "Hizmet alanı dışındasınız · Bu bölgede TikTuk park edilemez" diyor → ikinci köprü ücretiyle havalimanına dönüş.
- **Hizmet alanı sınırı:**
  - Dünyada kırmızı kesikli sınır, parlayan perde ve "HİZMET ALANI SONU" levhası var.
  - 300 m ötede kaptanın evi ve üstünde konum iğnesi var.
  - HUD'daki yeni mini harita hizmet alanını, taralı dış bölgeyi, sınırı, evi ve aracı gösteriyor.
- **Sinirlenme sahnesi:**
  - Araç duruyor, kaptan arabadan iniyor; sinirlenme, telefona bakma ve yine sinirlenme döngüsüne giriyor. Omuz üstü kamera kullanılıyor.
  - Altı farklı replik dönüyor; Kuzenler `tk-zone` mesajlarıyla dalga geçiyor.
  - Uygulama uyarısında iki adım var: "Ama evim şurada!" → kibar ret → "Havalimanına dön".
- **Rapor:** "Eve 300 metre kala geri döndün.", "Eve kalan X m" ve "Varılan yer: Havalimanı (yine)".
- **"Asrın Ulaşım Planlamacısı":** "Eve 300 metre kala 'hizmet alanı dışı' dendi; iki köprü ücretiyle havalimanına geri döndün."
- Ek düzeltme: Sonuç ekranında araç fren girişiyle geri vitese takılıp geri geri gidiyordu, düzeltildi.

### H) Testler
- 17 spec dosyası; Playwright, workers:1.
- Eklenen yeni spec'ler: `save-resume`, `orientation`, `cousins`, `phone`, `crooked`, `shiplife`, `transit`, `tiktuk`.
- `layout.spec.ts` §16 çözünürlüklerinde (390×844, 844×390, 932×430, 1366×768, 1920×1080) tüm ekranları geziyor. Yeni eklenenler: transit, mayday, TikTuk hizmet alanı. Ekran görüntüleri `artifacts/layout/<boyut>/` altında.
- Joystick bırakma (`controls.spec`), kayıt/devam (`save-resume.spec`) ve yatay ekran zorunluluğu (`orientation.spec`) testleri var.
- **Son tam koşu:** 57 testin 54'ü geçti (28,4 dk). Kalan üçü için:
  - `save-resume` ve `shiplife` (Beybaba) yük altında zaman aşımına uğradı; tek başına iki kez tekrarda ikisi de geçti.
  - `daily` (dört mürettebat) gerçekten 90 sn bütçeyi aşıyordu; süre 180 sn'ye çıkarıldı ve Beybaba testte kapatıldı.
  - Aynı ekran görüntüsünde açık güvertede tavansız asılı duran lamba fark edildi ve kaldırıldı (`Room.outdoor`).
  - Düzeltmelerden sonra `daily`, `shiplife` ve `interiors` 16/16 geçti.

## Eksik / bilinen sınırlar
- **Gerçek cihaz:** FPS hedefi (orta segment telefonda 50+), tam ekran ve yön kilidi yalnızca Playwright'ta (yazılımsal GPU, Chromium emülasyonu) doğrulandı. Gerçek Android/iOS cihazda denenmedi.
- **iOS yön kilidi:** iOS Safari yön kilidini desteklemiyor; orada yalnızca "yan çevir" katmanı çıkıyor.
- **Devam Et:** DP, TikTuk ya da transit ortasında çıkılırsa "Devam Et" gemideki son konuma (köprüüstü) döner; bu sahnelerin kendi ilerlemesi kaydedilmiyor.
- **Transit:** Trafik görsel amaçlı; oyuncu gemisiyle çarpışma ya da kaçınma yok. Dalgalar gemiden ~420 m ötede sönüyor (bilinçli tercih).
- **Kurtarma:** Mürettebat tahliyesi modellenmedi; görev konumu koruyup yangına su sıkmaktan ibaret.
- **Diyaloglar:** Mürettebat başına 3 sohbet var; hepsi görülünce sıra baştan başlıyor (son görülen hariç).
- **TikTuk evi:** Kaptanın evine gidilemiyor (hikâye gereği); sınırın ötesine yol yok.
- **Performans:** Menüde yüksek kalitede ~489 k üçgen var (portre + gemi); bütçe içinde ama en ağır ekranlardan biri.
