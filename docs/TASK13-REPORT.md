# Görev 13 — Günlük vardiya görevleri ve mürettebat

Beş görev gerçek oyun olaylarına bağlandı. Günlük ek ödüller: başarılı DP nöbeti 60 XP, imzalanan seyir defteri 20 XP, çay/kahve 10 XP, üç farklı yamuk nesne 35 XP, tamamlanan güverte ekipman kontrolü 25 XP. Toplam 150 XP/gün; normal oyun ödülleri ayrıca devam eder.

Küçük görev paneli kabin, Av ve DP sahnelerinde görünür. Kapatma/açma düğmesi vardır; tercih kayıtlıdır. Günlük ilerleme, düzeltilen nesne kimlikleri ve alınan ödüller localStorage kaydında saklanır. Eski kayıtlarda yeni alanlar güvenli varsayılanlarla oluşturulur; bozuk günlük alanlar temizlenir. Her görevin ödülü bir kez verilir. Aynı nesneyi yeniden düzeltmek günlük üç nesne sayacını artırmaz.

Takvim **Europe/Istanbul** saat dilimidir. 00:00'da günlük sayaçlar yenilenir, toplam XP korunur. Oyun açıkken saniyelik kontrol; etkileşimlerde de tarih kontrolü yapılır. Takvim cihaz saatine dayanır; sunucuya ihtiyaç yoktur.

Seyir defteri köprüüstü harita masasında iki onay ve imzalama adımı içerir. Yemek salonunda çay/kahve seçimi vardır. Güvertedeki yeni ekipman noktasında halat, can simidi ve yangın dolabı kontrol edilir; üç onay tamamlanmadan görev bitirilemez. İptal edilen etkileşim ödül vermez.

Dört prosedürel mürettebat: koridorda Cem, köprüüstünde Ece, yemek salonunda Nuri, güvertede Derya. Farklı görünüm ve replikleri vardır. Engellerden uzak devriye rotalarını yürür, kaptan yaklaşınca durup ona dönerler. Konuşunca komik replik söyler, kısa moladan sonra yürümeye devam ederler. NPC çarpışmaları vardır; kaynaklar oda değişiminde temizlenir. Sohbetten XP kazanılmaz.

## Doğrulama

3 Aralık 2026: `npx tsc --noEmit` ve `npm run build` başarılı. Bu görevde **15 farklı Playwright senaryosu geçti**:

- Genel kayıt/ses/PWA ve beş çözünürlük, iki DP dönüşü, gemi güzergâhı: **12/12**, 4,7 dakika.
- Günlük beş görev, tekrar ödülü, kayıt ve İstanbul gece yarısı: başarılı, 2,3 dakika.
- Dört NPC'nin hareketi, konuşması ve temizliği: başarılı, 50,8 saniye.
- Gerçek dokunmatik bağlamında DP paneli/kontrollerinin çakışmaması ve oda kadrajları: başarılı, 44,1 saniye. Son panel yerleşimiyle 844×390 genel kontrolü ayrıca tekrar geçti.

Tam test paketinin tamamı bu görevde yeniden çalıştırılmadı. Yedi yeni görüntü üretildi; tamamlanmış liste, mobil liste, mobil DP ve dört NPC odası görsel olarak incelendi. Panelin oda adıyla üst üste gelmesi ve DP pusulasını örtmesi düzeltildi. DP'de alarm/kontrol katmanı görev panelinin üzerinde kalır.

`tests/daily.spec.ts` görevleri gerçek etkileşim düğmeleri ve mini panellerle tamamlar. Konumlar ve hizalama başlangıç açısı DEV kancasıyla hazırlanır; hizalama başarıları, XP, sonuç raporu ve kayıt gerçek oyun kodundan gelir. DP süresi test için kısaltılır. Tarih, Playwright Clock ile İstanbul gece yarısının iki tarafına taşınır. Test kapatma tercihinin ve ilerlemenin yeniden yüklenmesini, tek ödülü, aynı nesnenin tekrar sayılmamasını ve ertesi gün yeniden ödülü kapsar.

NPC testi dört kişinin gerçek karelerde hareketini ve konuşmasını, rota sınırlarını/engelleri ve oda değişiminde grupların temizlenmesini kontrol eder. Ayrıca her rota 30 saniyelik oyun zamanı boyunca ilerletilir.

Görüntüler `artifacts/daily/` dizinindedir: [tamamlanmış liste](../artifacts/daily/completed-desktop.png), [mobil görev listesi](../artifacts/daily/mobile.png), [mobil DP](../artifacts/daily/dp-mobile.png), [güverte ve Derya](../artifacts/daily/deck.png), [koridor ve Cem](../artifacts/daily/corridor.png), [yemek salonu ve Nuri](../artifacts/daily/mess.png), [köprüüstü ve Ece](../artifacts/daily/bridge.png).
