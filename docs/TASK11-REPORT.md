# Görev 11 — Bağlantılı gemi içi

Kabin ve Yamukluk Avı, aynı `HuntScene` harita ve etkileşim sistemini kullanır. Ayrı oda menülerine dönmeden bütün gemi gezilir.

```text
Kaptan Kabini ↔ Koridor ↔ Yemek Salonu
                  ├────↔ Dinlenme Alanı
                  └────↔ Merdiven Holü ↔ Köprüüstü
                                     └↔ Açık Güverte
```

- Her iki giriş kabinde başlar. Kabin kapısından koridora çıkılır.
- Merdiven basamaklarında karakterin yüksekliği ve kamera odağı yükselir; üst sahanlıkta köprüüstü ve güverte kapıları bulunur.
- E / dokunmatik etkileşim kapıyı açar. Yaklaşık 0,85 saniyelik açılma/geçişin son 0,25 saniyesinde fade uygulanır. Geçiş sırasında hareket ve ikinci kapı tetiklemesi kilitlidir. Sayaç oyun zamanıyla ilerler; duraklatılınca durur, sahne kapanınca iptal edilir.
- Oda dış sınırları, mobilya çarpışmaları ve merdiven yan blokları fiziksel olarak korunur. Kesitte gizlenen duvarların çarpışması devam eder. Güverte kenarından denize yürünemez.
- Sol üstte aktif oda, yamuk sayısı ve komşu alanların isimleri görünür.
- Yamuklar mevcut odalara, merdivendeki duvar tablosuna ve güvertedeki sandalye/çay tepsisine dağıtılır. Radar ve hizalama bütün alanlarda çalışır.
- Kabindeki kupalar ve vardiya bilgisayarı korunur. Kabin tablosunun düzeltmesi hem Av hem tablo istatistiğine işlenir.
- Nesne durumları alanlar arasında korunur. XP ve toplam istatistikler kalıcıdır; oda/tekil açı durumu oturum içindedir.

## Doğrulama

3 Aralık 2026: `npm run test:e2e` başarılı; TypeScript ve production build geçti, **21/21 Playwright testi 7,5 dakikada geçti**. Sekiz iç mekân senaryosu 80 görüntü, bağlantılı güzergâh testi 8 görüntü üretti. Yeni alanların masaüstü/mobil görüntüleri görsel olarak da incelendi. Tarayıcı kontrollerinde hata raporlanmadı.

`tests/ship-map.spec.ts`, gerçek E etkileşimiyle bütün bağlantıları iki yönde dolaşır. Kapı kanadının geçişten önce döndüğünü, WASD ile merdiven çıkışını, koşarken güverte sınırında durmayı, oda/büyük mobilya çarpışmasını ve kabine dönünce düz nesnenin düz kalmasını kontrol eder. Kapıya yaklaşma konumları DEV kancasıyla hazırlanır; etkileşim ve geçişler gerçek oyun kodunu kullanır.

`tests/interiors.spec.ts` merdiven ve güverte dahil sekiz senaryoda kamera sürükleyerek 360° tarama ve düşük kalite mobil kadraj üretir. Beş çözünürlüklü genel testler; kaptan görünüm/animasyon, kayıt, ses, çevrimdışı sahne ve bozuk kayıt kontrolleri de tam pakete dahildir.

Güzergâh görüntüleri: [merdiven üstü](../artifacts/ship-map/stairs-top.png), [açık güverte](../artifacts/ship-map/deck.png), [koridor](../artifacts/ship-map/corridor.png). 360° görüntüler `artifacts/interiors/` dizinindedir.
