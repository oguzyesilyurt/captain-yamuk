# Görev 8 — SPEC §13 ve §16

Tarih: 2 Aralık 2026. Yerel doğrulama: Windows, Node.js 26.13.1, Playwright 1.65.2 / Chromium 159, SwiftShader WebGL.

## Tamamlananlar

- Ortak Web Audio katmanı: deniz atmosferi, gemi motoru, özgün menü melodisi, DP alarmı, başarı, aile bildirimi ve mizahi efektler. Mevcut prosedürel araç motoru, yol/lastik, gişe, korna, çarpma ve köprü efektleriyle birlikte çalışır.
- AudioContext ilk gerçek pointer/klavye etkileşiminde açılır. Duraklatma/arka plan durumu sesi de durdurur. Müzik ve efekt sesleri ayrı ayarlanır; değerler kaydedilir ve araç sesine de anında uygulanır. Dış ses/müzik dosyası yoktur; [kaynak notları](ASSETS.md).
- Başarı ekranı gerçek kayıtları, açılış tarihlerini, XP ödüllerini ve kilit açma koşullarını gösterir. İstatistik ekranı gerçek DP, av, kabin, TikTak ve oturum verilerini gösterir. Bilinmeyen eski başarı anahtarları başarı toplamını şişirmez. Geçersiz başarı tarihleri kayıt yüklenirken elenir.
- [README](../README.md): kurulum, kontroller, typecheck/build, Playwright, PWA, kayıt ve GitHub Pages yayın adımları.
- Tekrarlanabilir test komutu `npm run test:e2e`; PR'larda ve elle çalıştırılabilen [Browser checks workflow](../.github/workflows/test.yml). Mevcut Pages deployment workflow korunmuştur.

## Düzeltilen hatalar

1. **Av ekranında radar/duraklatma çakışması:** radar yana taşındı, genel duraklatma katmanı öne alındı. Radarın duraklatma tıklamasını yakalaması ve menüye dönüşü engellemesi giderildi.
2. **Boş 3B kare:** dinamik çözünürlük `setSize` çağrısı çizimden sonra tamponu temizliyordu. Ölçek güncellemesi çizimden önceye alındı. Açılış perdesi ilk sahne karesi çizilene kadar tutulur.
3. **Kısalan menü başlıkları:** ikincil ikon boyutları ve yazı düzeni ayarlandı, gereksiz oklar kaldırıldı; mobil yatay ve masaüstü başlıkları okunur hale geldi.
4. **Çevrimdışı lazy sahne yükleme:** statik varlıklarda `Vary: Origin`, precache ve modül isteklerini farklılaştırıyordu. Aynı origin statik önbellek eşleşmesi `ignoreVary` kullanır. Daha önce açılmamış dört sahne de çevrimdışı yüklenir.
5. **Service worker sürümleme:** SW şablonu da sürüm hash'ine katılır; yalnızca worker mantığı değiştiğinde de yeni önbellek sürümü üretilir.
6. **Ses ayarları:** araç sesi açıkken değişen ayarlar abonelikle uygulanır; sahne kapanırken abonelik temizlenir.

## Doğrulama kapsamı

Son çalıştırma: **9 passed (3.2m)**, çıkış kodu **0**. `npm run typecheck` ve production build de başarılıdır. Beş çözünürlük senaryosunda JavaScript/console hata listeleri boş kalmıştır. Menü, paneller, DP, kabin, av ve TikTak görüntüleri görsel olarak incelenmiştir.

- TypeScript: `npm run typecheck`.
- Production: `npm run build` (TypeScript kontrolü dahildir).
- Tarayıcı: `npm run test:e2e`, dokuz test.
- Beş çözünürlükte menü, başarı/istatistik panelleri, DP → menü → kabin → menü → av → menü → TikTak → menü geçişleri. Eski sahne HUD'larının kaldırılması ve tarayıcı hata kayıtları kontrol edilir.
- Mobilde CDP ile iki eş zamanlı gerçek dokunma: konum joystick'i ve heading dümeni, bırakılınca kontrolün sıfırlanması. Masaüstünde M ile manuel moda geçiş.
- İlk etkileşim öncesinde AudioContext bulunmaması, etkileşimden sonra `running`, duraklatmada `suspended`, devamda `running`. Ses/kalite ayarlarının yeniden yüklemede korunması.
- DEV sunucusundaki mevcut DP test kancası yalnızca vardiya süresini kısaltır. Vardiya sonucu, XP, başarı tarihi, istatistik ve localStorage kaydı gerçek oyun kodundan üretilir; yenileme sonrasında ekran ve kayıt değerleri karşılaştırılır. Dört dakikalık gerçek süreyi bekleyen uçtan uca vardiya testi değildir.
- Bozuk JSON ve localStorage erişim engelinde açılış/fallback.
- `/captain-yamuk/` alt dizini, manifest başlangıç yolu ve ikon yanıtları, SW kapsamı/önbelleği. Ağ kapatılıp sayfa yenilendikten sonra dört sahnenin ilk kez açılması.

## Ekran görüntüleri

Toplam **37 PNG**: beş çözünürlükte yedişer ekran, dikey yön uyarısı ve gerçek kayıtlı istatistik ekranı. Dosyalar [artifacts/screenshots](../artifacts/screenshots/) altında tutulur. Dikey telefonda ilk üç ekran ve yön uyarısı 390×844'tür; oyun sahneleri cihaz 844×390'a çevrilerek kaydedilir. `390x844-` öneki bu test senaryosunu belirtir.

| Test boyutu | Menü | Başarılar | İstatistikler | DP | Kabin | Av | TikTak |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 390×844 | [PNG](../artifacts/screenshots/390x844-menu.png) | [PNG](../artifacts/screenshots/390x844-achievements.png) | [PNG](../artifacts/screenshots/390x844-stats.png) | [PNG](../artifacts/screenshots/390x844-dp.png) | [PNG](../artifacts/screenshots/390x844-cabin.png) | [PNG](../artifacts/screenshots/390x844-hunt.png) | [PNG](../artifacts/screenshots/390x844-tiktak.png) |
| 844×390 | [PNG](../artifacts/screenshots/844x390-menu.png) | [PNG](../artifacts/screenshots/844x390-achievements.png) | [PNG](../artifacts/screenshots/844x390-stats.png) | [PNG](../artifacts/screenshots/844x390-dp.png) | [PNG](../artifacts/screenshots/844x390-cabin.png) | [PNG](../artifacts/screenshots/844x390-hunt.png) | [PNG](../artifacts/screenshots/844x390-tiktak.png) |
| 932×430 | [PNG](../artifacts/screenshots/932x430-menu.png) | [PNG](../artifacts/screenshots/932x430-achievements.png) | [PNG](../artifacts/screenshots/932x430-stats.png) | [PNG](../artifacts/screenshots/932x430-dp.png) | [PNG](../artifacts/screenshots/932x430-cabin.png) | [PNG](../artifacts/screenshots/932x430-hunt.png) | [PNG](../artifacts/screenshots/932x430-tiktak.png) |
| 1366×768 | [PNG](../artifacts/screenshots/1366x768-menu.png) | [PNG](../artifacts/screenshots/1366x768-achievements.png) | [PNG](../artifacts/screenshots/1366x768-stats.png) | [PNG](../artifacts/screenshots/1366x768-dp.png) | [PNG](../artifacts/screenshots/1366x768-cabin.png) | [PNG](../artifacts/screenshots/1366x768-hunt.png) | [PNG](../artifacts/screenshots/1366x768-tiktak.png) |
| 1920×1080 | [PNG](../artifacts/screenshots/1920x1080-menu.png) | [PNG](../artifacts/screenshots/1920x1080-achievements.png) | [PNG](../artifacts/screenshots/1920x1080-stats.png) | [PNG](../artifacts/screenshots/1920x1080-dp.png) | [PNG](../artifacts/screenshots/1920x1080-cabin.png) | [PNG](../artifacts/screenshots/1920x1080-hunt.png) | [PNG](../artifacts/screenshots/1920x1080-tiktak.png) |

Ek kanıtlar: [telefonu çevir uyarısı](../artifacts/screenshots/390x844-rotate.png), [gerçek DP kaydı sonrası istatistik](../artifacts/screenshots/saved-real-stats.png). HTML test raporu yerelde `playwright-report/index.html` olarak üretilir; `npx playwright show-report` ile açılır.

## Sınırlar

Testler Chromium masaüstü ve dokunmatik emülasyonda çalıştırılmıştır. Fiziksel iPhone/Android, Safari/WebKit, gerçek hoparlörden ses kalitesi ve cihaz FPS/batarya ölçümleri yapılmamıştır. Tüm başarı koşullarının ve TikTak yolculuğunun baştan sona oynanması bu test paketinin kapsamına dahil değildir. GitHub Pages'e gerçek yayın yapılmamıştır; yayın workflow'u ve yönergeleri hazırdır.
