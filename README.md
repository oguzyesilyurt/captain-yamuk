# CAPTAIN YAMUK

Mobil öncelikli, Three.js + TypeScript + Vite ile hazırlanmış kaptanlık oyunu. DP operasyonu, Yamukluk Avı, kaptanın kabini ve TikTak Macerası içerir. Backend ve CDN gerektirmez.

## Kurulum ve çalıştırma

Node.js **22.12+** ve npm gerekir.

```sh
npm ci
npm run dev
```

Terminaldeki `/captain-yamuk/` adresini açın. PowerShell yürütme ilkesi `npm.ps1` çalıştırılmasını engelliyorsa komutları `npm.cmd` / `npx.cmd` ile kullanın.

Masaüstü: WASD/oklar ile hareket; DP'de Q/E dümen, M oto/manuel geçişi; odalarda E etkileşim, R tepki; Av'da Q radar. Sahneye özel kontroller brifinglerde gösterilir. Mobilde joystick ve dokunma kontrolleri vardır; oyun yatay, ana menü her iki yönde çalışır. Esc veya sağ üstteki düğme oyunu duraklatır.

## Kontrol ve production build

```sh
npm run typecheck
npm run build
npm run preview
```

Çıktı `dist/` dizinindedir. Preview varsayılan adresi `http://localhost:4173/captain-yamuk/` olur. `dist/index.html` dosyasını doğrudan `file://` ile açmayın; HTTP sunucusu kullanın.

## Playwright testleri

```sh
npx playwright install chromium
npm run test:e2e
npx playwright show-report
```

Test komutu önce build alır, ardından production preview ve ayrı geliştirme sunucusunu otomatik açar. 4173 ve 5173 portları test için kullanılabilir olmalıdır. Geliştirme sunucusu mevcut Vite oturumuna dokunmadan `--bypass-lock` ile çalışır.

390×844, 844×390, 932×430, 1366×768 ve 1920×1080 boyutları; menü, başarılar, istatistikler, dört sahne, dokunmatik çift kontrol, klavye, ses, kayıt, manifest, service worker ve çevrimdışı geçişler doğrulanır. Dikey telefonda oyun yön uyarısı kaydedilir, oyun kontrolleri yatay konuma çevrilerek sınanır.

Ekran görüntüleri `artifacts/screenshots/`, HTML rapor `playwright-report/`, başarısız test izleri `test-results/` altındadır. Beş çözünürlüklü DP testleri DEV sunucusunda konsola yaklaşma konumunu hazırlar; DP operasyonu gerçek etkileşim düğmesinden başlatılır. Sonuç testinde vardiya süresi kısaltılır; sonuç, başarı, XP ve kayıt gerçek oyun koduyla üretilir. Bu kancalar production build'e dahil edilmez. Pages, PWA ve çevrimdışı açılış kontrolleri production preview üzerinde çalışır.

## GitHub Pages yayını

1. Projeyi GitHub deposuna gönderin; kilit dosyası `package-lock.json` dahil olmalıdır.
2. Depoda **Settings → Pages → Build and deployment → Source: GitHub Actions** seçin.
3. `main` dalına push yapın veya **Actions → Deploy to GitHub Pages → Run workflow** çalıştırın.
4. Mevcut [workflow](.github/workflows/deploy.yml), `npm ci` ve production build sonrası `dist/` çıktısını Pages'e yükler. Yayın adresi deploy işinin çıktısında görünür.

Workflow `BASE_PATH=/<gerçek-depo-adı>/` verir; büyük/küçük harf korunur. Yerel varsayılan `/captain-yamuk/` yoludur. Özel alan adı veya `kullanıcı.github.io` kök deposu için build ortamında `BASE_PATH=/` kullanın. Örneğin PowerShell:

```powershell
$env:BASE_PATH = '/'
npm.cmd run build
```

Bu değer GitHub Actions build adımında da aynı şekilde değiştirilmelidir. Kök yola göre build aldıktan sonra `test:e2e` için varsayılan build'e dönün; test adresleri `/captain-yamuk/` kullanır.

## Kayıt, ses ve PWA

İlerleme, başarı tarihleri, istatistikler ve ayarlar `captain-yamuk:save` anahtarıyla localStorage'a yazılır. Kayıtlar 500 ms içinde toplu yazılır; arka plana geçiş ve sayfa kapanışında hemen saklanır. Site verilerini silmek ilerlemeyi siler. Storage engelliyse oyun bellekte devam eder ve Ayarlar ekranında bilgi gösterir.

Ses ilk gerçek dokunuş veya tuş basımında açılır. Müzik ve efekt düzeyleri Ayarlar'dan ayrı değiştirilir ve kaydedilir. Deniz, gemi/araç motorları, yol/lastik, alarm, bildirim, başarı ve mizahi efektler Web Audio ile sentezlenir. Harici ses dosyası veya telifli müzik yoktur; ayrıntılar [varlık notlarında](docs/ASSETS.md).

Production build tüm uygulama dosyalarını service worker önbelleğine alır. İlk çevrimiçi yükleme ve önbelleğin tamamlanmasından sonra temel sahneler çevrimdışı açılır. PWA kurulumu için HTTPS gerekir (localhost geliştirme istisnasıdır). iOS'ta Safari Paylaş → Ana Ekrana Ekle kullanılabilir. Güncelleme hazır olduğunda uygulama bildirim gösterir.

Test kapsamı, sonuçlar ve bilinen sınırlar: [Görev 8 teslim raporu](docs/TASK8-REPORT.md).

## İç mekân render kontrolü

`npx playwright test tests/interiors.spec.ts` komutu beş odayı (koridor, kabin, köprüüstü, yemek salonu, dinlenme alanı) ve ayrı kaptan kabini modunu gerçek fare sürüklemeleriyle 360° döndürür. Önce `npm run build` çalıştırın. Her senaryoda 45° aralıklarla dokuz masaüstü görüntüsü ve bir 844×390 gölgesiz kadraj alınır. Duvar kalınlığı, dekor parent ilişkisi, kamera tarafındaki duvar/dekor görünürlüğü ve geometri değerleri de kontrol edilir.

60 görüntü ve açı denetimleri `artifacts/interiors/` dizinine yazılır. Bu testler `npm run test:e2e` komutuna ve Browser checks workflow'una dahildir. Düzeltmeler ve görüntü bağlantıları: [Görev 9 raporu](docs/TASK9-REPORT.md).

Kaptanın ortak görünümü `src/world/captain.ts` içindeki `DEFAULT_LOOK` ile tanımlanır. Kabin, Av ve menü aynı `Captain` sınıfını kullanır. Görünüm/animasyon kontrolü için build sonrasında `npx playwright test tests/captain.spec.ts` çalıştırılabilir. Görüntüler ve değişiklikler: [Görev 10 raporu](docs/TASK10-REPORT.md).

## Bağlantılı gemi içi

Kaptanın Kabini ve Yamukluk Avı aynı gemi haritasını kabinden başlatır. Kabin kapısından koridora çıkın; koridordan yemek salonuna, dinlenme alanına veya merdiven holüne geçin. Merdiveni yürüyerek çıkınca köprüüstü ve açık güverte kapılarına ulaşırsınız. Kapıya yaklaşarak **E** veya ekrandaki etkileşim düğmesini kullanın. Kapı açılır, kısa fade ile diğer alana geçilir. Sol üstte oda adı ve komşu alanlar gösterilir. **Q / Radar**, bulunduğunuz alandaki yamukları gösterir.

Odalar arasında dolaşırken düzeltme durumları korunur. Toplam düzeltme/XP istatistikleri mevcut kalıcı kayda yazılır; tek tek nesnelerin açıları ve bulunulan oda, o gemi oturumu boyunca tutulur. Menüden yeniden başlamak yeni bir Av düzeni oluşturur.

`npx playwright test tests/ship-map.spec.ts` tüm kapıları iki yönde, kapı animasyonunu, merdiven yüksekliğini, duvar/mobilya sınırlarını ve nesne durumunun korunmasını denetler. `tests/interiors.spec.ts` merdiven ve açık güverteyi de 360° döndürür. Ayrıntılar: [Görev 11 raporu](docs/TASK11-REPORT.md).

Ana menüde **Vardiyaya Başla** kabini açar. Koridor → merdiven → köprüüstü güzergâhını izleyin. Kabindeki bilgisayar bu güzergâhı hatırlatır. Köprüüstünde kaptan koltuğunun sağından DP konsoluna yaklaşın ve **DP Operasyonu** etkileşimini kullanın. Brifingden operasyonu başlatın; başarılı veya başarısız bitiş raporunda **Köprüüstüne dön** seçeneği bulunur. Dönüşte Av nesnelerinin durumları ve ziyaret edilen alanlar korunur. **Yeni vardiya** aynı rapordan tekrar operasyon başlatır.

Köprüüstünde geniş deniz manzaralı ön camlar, iki DP ekranı, iki radar, joystick, kaptan koltuğu, harita masası ve VHF telsiz bulunur. `npx playwright test tests/bridge.spec.ts` iki bitiş türünü, dönüşü ve harita durumunu kontrol eder; görüntüler `artifacts/bridge/` dizinine yazılır. Ayrıntılar: [Görev 12 raporu](docs/TASK12-REPORT.md).

## Günlük vardiya ve mürettebat

Kabin/Av ekranlarında sağdaki küçük **Vardiya** listesi beş günlük görevi gösterir. × ile kapatın; aynı düğmeden yeniden açın. DP operasyonunda alarmlar ve gemi açık kalsın diye radarın altında yalnızca **Vardiya x/5** ilerleme çipi görünür. Bu tercih ve günlük ilerleme kaydedilir. Görevler **Europe/Istanbul saatine göre 00:00'da** yenilenir; oyun açıkken de yenilenme kontrol edilir.

- Köprüüstünde DP nöbetini başarıyla bitirin: **60 XP**.
- Köprüüstü harita masasındaki seyir defterine yaklaşın; iki kontrolü işaretleyip kaydı imzalayın: **20 XP**.
- Yemek salonunun servis tezgâhından çay veya kahve alın: **10 XP**.
- Av hizalama etkileşimleriyle **üç farklı** yamuk nesneyi düzeltin: **35 XP**. Aynı nesneyi tekrar düzeltmek bu sayacı artırmaz.
- Güvertedeki yangın dolabı/can simidi/halat noktasında üç kontrolü onaylayın: **25 XP**.

Günlük ödüller toplam **150 XP** ve görev başına günde bir kezdir; normal DP/Av ödülleri ayrıca devam eder. Kayıtlar cihazda tutulur; hesap/sunucu gerekmez. Oyun takvimi cihaz saatinden hesaplanır.

Cem koridorda, Ece köprüüstünde, Nuri yemek salonunda ve Derya güvertede devriye gezer. Yaklaşıp **Konuş** etkileşimini kullanın. Mürettebat kaptan yaklaşınca durup ona döner; kısa sohbetten sonra devriyeye devam eder. Sohbet XP vermez.

`npx playwright test tests/daily.spec.ts` günlük XP tekrar korumasını, üç farklı nesneyi, yeniden yüklemeyi, İstanbul gece yarısını ve dört mürettebatın hareket/konuşma/temizliğini sınar. Ayrıntılar: [Görev 13 raporu](docs/TASK13-REPORT.md).

## Ekran yerleşimi denetimi

`npx playwright test tests/layout.spec.ts`, SPEC §16'daki beş çözünürlükte (390×844, 844×390, 932×430, 1366×768, 1920×1080) menüyü, ayar/başarı/istatistik panellerini, kabin ve odaları, günlük görev panellerini, hizalama oyununu, DP brifing/alarm/rapor ve TikTak brifing/sürüş/sinematik/rapor ekranlarını gezer. Telefon boyutlarında iPhone çentiği ve ev çubuğu güvenli alanı simüle edilir. Her ekranda ekran dışına taşma, güvenli alana giren HUD, üst üste binen paneller (joystick dahil), başka öğenin örttüğü düğme, 44 px altı dokunma hedefi, kesilen metin ve kaydırmalı panelde görünmeyen ana eylem ölçülür. Görüntüler ve `report.json` `artifacts/layout/<boyut>/` altına yazılır. Ayrıntılar: [Görev 14 raporu](docs/TASK14-REPORT.md).
