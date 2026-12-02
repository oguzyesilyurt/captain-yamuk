# Görev 14 — Çözünürlük ve mobil yerleşim denetimi

`tests/layout.spec.ts` SPEC §16'daki beş boyutta bütün ekranları gezer: 390×844, 844×390, 932×430, 1366×768 ve 1920×1080. Telefonlarda iPhone çentiği ve ev çubuğu simüle edilir. Dikeyde üst 47 px, alt 34 px; yatayda yanlar 47/59 px, alt 21 px kullanılır. Masaüstünde güvenli alan yoktur.

Gezilen ekranlar şunlardır:

- Menü, Ayarlar, Başarılar ve İstatistikler.
- Dikey döndürme uyarısı.
- Kabin: görev listesi açık ve kapalı, konuşma balonu, duraklatma.
- Köprüüstü, yemek salonu ve güverte etkileşimleri ile seyir defteri, çay/kahve ve ekipman panelleri.
- Koridorda NPC konuşması ve hizalama mini oyunu.
- DP: brifing, normal HUD, üç alarm, üç aile mesajı, uyarı, başarı afişi ve rapor.
- TikTak: brifing, sürüş, aile mesajları, sinematik ve rapor.

Bunlar yatayda 23, dikeyde 5 ekran eder. Toplam 97 ölçüm yapılır.

Her ekranda gerçek DOM ölçülür. Testin aradığı sorunlar:

- Ekran dışına taşma.
- Çentiğe veya ev çubuğuna giren HUD ve düğmeler.
- Üst üste binen HUD blokları. Joystick ve dümen de buna dahildir.
- `elementFromPoint` ile başka bir öğenin örttüğü düğmeler.
- Dokunmatikte 44 px'ten, masaüstünde 32 px'ten küçük hedefler.
- Kesilen metinler.
- Kaydırmalı panelde ilk bakışta görünmeyen ana eylem.

## Bulunan ve düzeltilen sorunlar

| Sorun | Nerede | Düzeltme |
|---|---|---|
| DP alarm ikonu dev kırmızı hap gibi görünüyordu; alarm eylem düğmesi 54 px'e sıkışıyordu | Av sahnesi bir kez açıldıktan sonraki tüm DP oturumları (DP artık köprüüstünden açıldığı için her zaman) | Hizalama oyununun `.al-head` / `.al-btn` kuralları `.al-card` altına alındı |
| Görev paneli hizalama kartının üstüne biniyor ve **Vazgeç** düğmesini engelliyordu | 932×430, 1366×768 | Hizalama sırasında panel gizlenir |
| DP'de görev listesi alarmların altına giriyor ve gemiyi örtüyordu | 844×390, 932×430 | DP'de yalnızca radarın altında salt okunur **Vardiya x/5** çipi gösterilir. Tam liste kabin ve Av sahnelerinde kalır |
| Görev paneli ölçeklenmediği için radarla çakışıyordu | 1366×768, 1920×1080 | Panel HUD ile aynı oranda büyür (1.25 / 1.3) |
| Günlük ödül bildirimi DP raporundaki **Köprüüstüne dön** düğmesini örtüyordu | 844×390 | Panel açıkken bildirim üstte gösterilir |
| Seyir defteri ve ekipman panellerinde **Kontrolü tamamla** düğmesi kesiliyordu; TikTak raporunda düğmeler kaydırma alanının dışında kalıyordu | Telefonlar | Kaydırmalı panellerde ana eylem alta yapışık kalır |
| NPC ve kaptanın konuşma balonu sol üstteki oda kartıyla çakışıyordu | Koridor, tüm boyutlar | Kart en fazla 300 px (telefonda 210 px) genişlikte; balon aradaki boşluğa sığar |
| Küçük dokunma hedefleri: geri düğmesi 42 px, anahtarlar 34 px, ses kaydırıcıları 16 px, görev paneli düğmesi 32 px | Ayarlar ve tüm oyun sahneleri | Hepsi en az 44 px. Görünür boyutlar korunur, dokunma alanı büyütülür |

## Doğrulama

3 Aralık 2026'daki sonuçlar:

- `npx tsc --noEmit` ve `npm run build` başarılı.
- `tests/layout.spec.ts`: 5/5 geçti. 97 ekran ölçümünde hiç sorun kalmadı.
- Tam `npm run test:e2e` paketi (build dahil): **31/31 geçti**, 16,2 dakika.

`tests/daily.spec.ts` dosyasındaki mobil DP senaryosu yeni çipe göre güncellendi. Senaryo artık DP'de düğme olmadığını ve köprüüstüne dönünce listenin geri geldiğini doğrular.

Görüntüler ve ekran başına `report.json` dosyaları `artifacts/layout/<boyut>/` altında yer alır. `artifacts/` dizini artık git'e eklenmez, çünkü her test çalıştırmasında yeniden üretilir. Browser checks iş akışı bu dizini CI artifact'ı olarak yükler.

## Eksik ve sınırlar

- Güvenli alan değerleri CSS değişkenleriyle simüle edilir. Gerçek iOS Safari'de ayrıca denenmedi.
- Kaydırmalı panellerde yapışık eylem düğmesinin altında kalan içerik, kaydırınca görünür hâle gelir.
