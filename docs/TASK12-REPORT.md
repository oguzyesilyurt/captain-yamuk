# Görev 12 — Detaylı köprüüstü ve DP akışı

- Üç ön cam büyütüldü; deniz/ufuk manzarası ve mevcut hafif yalpa animasyonu korundu.
- Konsolda kasalı iki DP ve iki radar monitörü, joystick ve kontrol kolları bulunur. Radar ekranlarının parlaklık animasyonu sürer.
- VHF 16 ekranı, düğmeleri, mikrofonu, spiral kablosu ve anteni olan telsiz eklendi.
- Harita, cetvel ve kalem içeren ayrı harita masası eklendi. Masanın çarpışması var; giriş ve konsola yaklaşma yolu açık bırakıldı. Kaptan koltuğu korundu.
- Konsolun yanına gelince **DP Operasyonu** etkileşimi görünür. E veya dokunmatik düğme mevcut DP brifingini açar.
- Başarılı ve başarısız operasyon raporlarında **Köprüüstüne dön** düğmesi vardır. Rapor kapatıldıktan sonra karakter konsol yakınında köprüüstüne döner. **Yeni vardiya** tekrar oynatır.
- DP'ye girerken gemi içindeki nesne durumları ve ziyaret edilen alanlar bellekte saklanır; dönüşte geri yüklenir. Dönüş ek bir Av başlangıcı veya kabin ziyareti sayılmaz.
- Ana menüdeki **Vardiyaya Başla** artık kabini açar. Kabin bilgisayarı DP'yi uzaktan başlatmak yerine oyuncuya güzergâhı söyler.
- Bütün yeni geometri ve görseller kodla üretilir; dış model/ses kullanılmadı. Malzemeler ve dokular sahne kapanırken mevcut dispose akışıyla temizlenir.

## Doğrulama

3 Aralık 2026: TypeScript kontrolü ve production build başarılı. Bu görevde dokuz genel regresyon senaryosu ve dört hedef senaryo doğrulandı: **13 farklı senaryo geçti**. Genel kontroller tek çalıştırmada 9/9 geçti; son konsol/etkileşim düzeninden sonra başarılı DP, başarısız DP ve 360° köprüüstü tekrar geçti. Son gemi güzergâhı tekrarı 1/1 geçti (34,3 saniye). Görev 11'deki tam paketin tamamı bu görevde yeniden çalıştırılmadı.

Harita testinin sabit zaman beklemeleri kaldırıldı: doğru kapı etiketiyle birlikte düğmenin görünür ve etkin olması beklenir. Karakter animasyonu sürerken etkileşim düğmesi devre dışıdır. Telsiz ile kontrol kollarının iç içe geçmesi giderildi. Köprüüstü için dört yatay kadraj ve on 360°/mobil görüntü üretildi; masaüstü ve mobil örnekleri görsel olarak incelendi. Hedef kontrollerde tarayıcı hatası görülmedi.

`tests/bridge.spec.ts` başarılı/başarısız DP bitişinde dönüşü, önceki düz nesnenin korunmasını, monitör/harita/telsiz varlığını ve dört yatay ekran boyutunu denetler. Operasyon sonuna hızla ulaşmak için yalnızca DEV simülasyon durumu hazırlanır; rapor, kayıt ve sahne geçişleri gerçek oyun kodundan geçer.

Beş çözünürlüklü genel testler yeni kabin başlangıcını kontrol eder; DEV konum hazırlığından sonra konsolun gerçek etkileşim düğmesiyle DP'ye girer. Production preview üzerinde Pages, service worker ve çevrimdışı menüden kabin/Av/TikTak açılışı ayrıca kontrol edilir. Köprüüstü 360° testi 45° aralıklarla dokuz masaüstü ve bir mobil görüntü üretir.

Görüntüler: [masaüstü köprüüstü](../artifacts/bridge/1366x768.png), [mobil yatay](../artifacts/bridge/844x390.png). 360° serisi: `artifacts/interiors/bridge-*.png`.
