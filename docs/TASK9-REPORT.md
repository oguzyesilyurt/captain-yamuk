# Görev 9 — İç mekân render düzeltmeleri

## Yapılanlar

- **Kaide z-fighting:** ana kaidenin ve ahşap kaplamanın üst yüzeyleri aynı `y=0` düzlemindeydi. Ana kaidenin üstü `-0.06` seviyesine indirildi; ahşap kaplama onun üstünde `-0.06..0` aralığında duruyor. Kamera dönerken kenarda beliren tarak/parazit deseni giderildi.
- **Yakın yüzeyler:** zemin `0.008`, halılar `0.02` seviyesine ayrıldı. Zemin, halı ve masa örtüsü materyallerine `polygonOffset` uygulandı. Fotoğraf, sertifika, ekran ve saat ibrelerinde yüzey açıklıkları artırıldı.
- **Derinlik hassasiyeti:** iç mekân kamerasının near/far aralığı `0.1/120` yerine `0.35/60`. Gölge `bias=-0.0006`, `normalBias=0.05`; kaide gölge almıyor.
- **Duvarlar ve dekor:** kapalı extrude duvarların kalınlığı 18 cm'den 24 cm'ye çıkarıldı. Duvara asılı tablolar, raflar, pencere/kapı parçaları, saat ve diğer dekorlar `wall-* → wall-decor-*` hiyerarşisinde. Kamera tarafındaki duvar, dekorları ve gölgeleri birlikte gizleniyor; karşı açıya geçildiğinde birlikte geri geliyor. Çok katmanlı duvarı yarı saydam çizmek yerine tamamen kesmek, alpha sıralama sorunlarını da önlüyor. Görünürlük eşiğindeki histerezis küçük kamera hareketlerinde açılıp kapanmayı engelliyor.
- **Model kesişimleri:** kabin masası ve dolabı duvar kaplamasından ayrıldı; dolap üstü kitaplar destek yüzeyine taşındı. Eğilen kitapların alt köşeleri raf içine batmayacak şekilde yükseltiliyor. Dinlenme alanının kitaplığı, kitapları içine alan dolu gövde yerine açık panellerle kuruldu. TV dolabındaki üst üste üretilen çıta düzeltildi. Köprüüstü konsolu/ekranları pencere pervazlarından ayrıldı.
- **Regresyon sırasında bulunan ses hatası:** TikTak'tan menüye geçerken bekleyen `AudioContext.resume()` çağrısı, kapanan context nedeniyle reddedilebiliyordu. Context durumu ve async kapanma yarışları güvenli karşılanıyor.

## Görsel kontrol

Her senaryoda kamera, gerçek fare sürüklemesiyle 0° → 45° → 90° → 135° → 180° → 225° → 270° → 315° → 360° döndürüldü. 1366×768 çözünürlükte dokuz görüntü, ardından 844×390 çözünürlükte gölgesiz bir görüntü alındı. **Toplam 60 PNG** görüntü tek tek incelendi. Kabin iki modda da sınandı.

| Alan | 0° | 45° | 90° | 135° | 180° | 225° | 270° | 315° | 360° | 844×390 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kaptanın Kabini modu | [PNG](../artifacts/interiors/captain-cabin-000.png) | [PNG](../artifacts/interiors/captain-cabin-045.png) | [PNG](../artifacts/interiors/captain-cabin-090.png) | [PNG](../artifacts/interiors/captain-cabin-135.png) | [PNG](../artifacts/interiors/captain-cabin-180.png) | [PNG](../artifacts/interiors/captain-cabin-225.png) | [PNG](../artifacts/interiors/captain-cabin-270.png) | [PNG](../artifacts/interiors/captain-cabin-315.png) | [PNG](../artifacts/interiors/captain-cabin-360.png) | [PNG](../artifacts/interiors/captain-cabin-mobile.png) |
| Koridor | [PNG](../artifacts/interiors/corridor-000.png) | [PNG](../artifacts/interiors/corridor-045.png) | [PNG](../artifacts/interiors/corridor-090.png) | [PNG](../artifacts/interiors/corridor-135.png) | [PNG](../artifacts/interiors/corridor-180.png) | [PNG](../artifacts/interiors/corridor-225.png) | [PNG](../artifacts/interiors/corridor-270.png) | [PNG](../artifacts/interiors/corridor-315.png) | [PNG](../artifacts/interiors/corridor-360.png) | [PNG](../artifacts/interiors/corridor-mobile.png) |
| Av / Kabin | [PNG](../artifacts/interiors/cabin-000.png) | [PNG](../artifacts/interiors/cabin-045.png) | [PNG](../artifacts/interiors/cabin-090.png) | [PNG](../artifacts/interiors/cabin-135.png) | [PNG](../artifacts/interiors/cabin-180.png) | [PNG](../artifacts/interiors/cabin-225.png) | [PNG](../artifacts/interiors/cabin-270.png) | [PNG](../artifacts/interiors/cabin-315.png) | [PNG](../artifacts/interiors/cabin-360.png) | [PNG](../artifacts/interiors/cabin-mobile.png) |
| Köprüüstü | [PNG](../artifacts/interiors/bridge-000.png) | [PNG](../artifacts/interiors/bridge-045.png) | [PNG](../artifacts/interiors/bridge-090.png) | [PNG](../artifacts/interiors/bridge-135.png) | [PNG](../artifacts/interiors/bridge-180.png) | [PNG](../artifacts/interiors/bridge-225.png) | [PNG](../artifacts/interiors/bridge-270.png) | [PNG](../artifacts/interiors/bridge-315.png) | [PNG](../artifacts/interiors/bridge-360.png) | [PNG](../artifacts/interiors/bridge-mobile.png) |
| Yemek salonu | [PNG](../artifacts/interiors/mess-000.png) | [PNG](../artifacts/interiors/mess-045.png) | [PNG](../artifacts/interiors/mess-090.png) | [PNG](../artifacts/interiors/mess-135.png) | [PNG](../artifacts/interiors/mess-180.png) | [PNG](../artifacts/interiors/mess-225.png) | [PNG](../artifacts/interiors/mess-270.png) | [PNG](../artifacts/interiors/mess-315.png) | [PNG](../artifacts/interiors/mess-360.png) | [PNG](../artifacts/interiors/mess-mobile.png) |
| Dinlenme alanı | [PNG](../artifacts/interiors/lounge-000.png) | [PNG](../artifacts/interiors/lounge-045.png) | [PNG](../artifacts/interiors/lounge-090.png) | [PNG](../artifacts/interiors/lounge-135.png) | [PNG](../artifacts/interiors/lounge-180.png) | [PNG](../artifacts/interiors/lounge-225.png) | [PNG](../artifacts/interiors/lounge-270.png) | [PNG](../artifacts/interiors/lounge-315.png) | [PNG](../artifacts/interiors/lounge-360.png) | [PNG](../artifacts/interiors/lounge-mobile.png) |

Her odanın `*-audit.json` dosyası kamera açısını, near/far değerlerini, gerçek geometri kalınlığını, duvar/dekor görünürlüğünü ve parent ilişkisini içerir. Son denetimlerde 24 cm duvar kalınlığı, tam 360° dönüş, sonlu geometri koordinatları ve duvar/dekorun birlikte gizlenmesi doğrulandı.

## Testler

- Production build ve TypeScript kontrolü başarılı.
- Altı iç mekân 360° testi **6 passed (2.3m)** ile tamamlandı; tarayıcı hata listeleri boş. Son denetimler pointer olayından sonraki gerçek render karesinde alındı.
- Dokuz oyun regresyon testi, ses kapanma düzeltmesinden sonra **9 passed (3.1m)** ile tamamlandı.

Tekrar çalıştırma: `npm run test:e2e`. Yalnızca oda turları: `npx playwright test tests/interiors.spec.ts` (önce build gerekir).

Kontroller Chromium/SwiftShader ile yapıldı. 844×390 ek görüntüler masaüstü oturumunun küçük kadraj/gölgesiz sahne kontrolüdür; fiziksel telefon veya Safari testi değildir. Geometri denetimi bütün mesh çiftleri için otomatik çarpışma ispatı içermez; model kesişimleri görüntüler üzerinden incelendi.
