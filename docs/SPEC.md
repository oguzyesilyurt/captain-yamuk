# CAPTAIN YAMUK — Her Şey Kontrol Altında

## 1. Proje tanımı

Gerçek bir DP gemisinde görev yapan kaptanın mesleğinden ve yaşadığı komik olaylardan esinlenen, kişiselleştirilmiş, mizahi bir 3D yaşam ve kaptanlık simülasyonu geliştireceğiz.

Oyunun temel esprisi, kaptanın gemiyi sabit ve doğru yönde tutmakla görevli olması ancak ailesinin sürekli geminin yamuk olduğunu söyleyerek kendisiyle şakalaşmasıdır. Yamuk fotoğraflar, masa örtüleri, tablolar ve diğer nesneler de bu mizahın parçasıdır.

Ayrıca kaptanın havalimanından TikTak aracı kiralayıp köprüden geçerek geri dönmesi üzerine ayrı bir komedi oyun modu bulunacaktır.

**Oyun adı:** CAPTAIN YAMUK

**Slogan:** Gemiyi sabit tutmak kolay. Hayatı sabit tutmak zor.

**Açılış mesajı:** Bu oyun gerçek olaylardan esinlenmiştir. Yapım sırasında hiçbir masa örtüsü düz kalmamıştır.

## 2. Teknik mimari

Proje mevcut VS Code çalışma dizininde geliştirilecektir.

Önerilen teknoloji:

- Three.js
- TypeScript
- Vite
- WebGL
- PWA
- Service Worker
- LocalStorage veya IndexedDB
- Gerektiğinde hafif bir fizik motoru

Teknoloji seçimlerini performans ve geliştirme süresi açısından değerlendir. Daha verimli bir alternatif varsa kullanabilirsin.

Zorunlu gereksinimler:

- GitHub Pages üzerinde çalışmalı.
- Backend veya ücretli sunucu gerektirmemeli.
- iOS ve Android cihazlara PWA olarak yüklenebilmeli.
- Bilgisayarda tarayıcı üzerinden oynanabilmeli.
- İlk yükleme sonrasında temel oyun özellikleri çevrimdışı çalışmalı.
- İlerleme, ayarlar, başarılar ve istatistikler yerel olarak saklanmalı.
- GitHub Pages repository alt dizinleriyle uyumlu olmalı.
- GitHub Actions deployment workflow hazırlanmalı.
- Harici CDN bağımlılıkları mümkün olduğunca kullanılmamalı.

Mobil cihazlar birincil hedef platformdur. Masaüstü desteği ikincil önceliktir.

## 3. Görsel kalite — Kritik gereksinim

Oyunun sanat tarzı kaliteli, yumuşak hatlara sahip Stylized 3D olacaktır.

Görsel referanslar:

- The Sims
- Overcooked
- Art of Rally
- Animal Crossing
- LEGO Diorama tarzı minyatür dünyalar

Bu oyunların varlıklarını kopyalama. Yalnızca görsel kalite, atmosfer, kamera ve sanat yönünden ilham al.

Kesinlikle istemediğim görseller:

- Küp şeklinde karakterler.
- Dikdörtgen bloklardan oluşan araçlar.
- Basit geometrik kutulardan oluşan gemiler.
- Üçgenlerden oluşan ağaçlar.
- Keskin ve aşırı köşeli modeller.
- Renksiz, boş ve detaylandırılmamış ortamlar.
- Teknik demo görünümünde sahneler.
- Düz mavi bir yüzeyden ibaret deniz.
- Animasyonsuz karakterler.
- Birbirinin içine giren modeller.

İstenen görsel özellikler:

- Yuvarlatılmış ve yumuşak model geometrileri.
- Bevel uygulanmış yüzeyler.
- Smooth normals.
- Karakteristik ve orantılı modeller.
- Yumuşak gölgeler.
- Kaliteli materyaller.
- Ambient occlusion benzeri derinlik hissi.
- Dengeli renk paleti.
- Sinematik fakat performans dostu aydınlatma.
- Hareketli deniz yüzeyi.
- Dalga, köpük ve gemi izi efektleri.
- Doğal çevre detayları.
- Akıcı karakter animasyonları.
- Oyuncak maket kalitesinde minyatür sahneler.

Modelleri oluştururken yalnızca basit primitive geometrileri yan yana koymakla yetinme. Procedural modelleme, eğrisel geometriler, extrude, lathe, bevel ve uygun mesh tekniklerini kullan.

Lisansı uygun, hafif ve kaliteli hazır modeller kullanılabilir. Kullanılan varlıkların lisanslarını belgele.

Grafik kalitesi ile mobil performans arasında denge kur. Düşük, orta ve yüksek grafik seçenekleri oluştur.

## 4. Ana menü

Modern bir oyun ana menüsü oluştur.

Arka planda gün batımında denizde duran büyük bir DP gemisi bulunsun. Deniz, gemi ve kamera hafifçe hareket etsin.

Menü öğeleri:

- Vardiyaya Başla
- TikTak Macerası
- Yamukluk Avı
- Kaptanın Kabini
- Başarılar
- İstatistikler
- Ayarlar

Ana menü klasik bir web sitesi veya yönetim paneli gibi görünmemeli. Gerçek bir mobil oyunun açılış ekranı hissini vermeli.

Modern glass efektleri, kaliteli tipografi, animasyonlu geçişler ve özgün ikonlar kullanılmalı.

## 5. Karakter tasarımı

Oyuncu, stylized ve hafif karikatürize bir kaptanı kontrol edecektir.

Karakter özellikleri:

- Hafif büyük kafa.
- Doğal yüz hatları.
- Sakal desteği.
- Kaptan üniforması.
- Omuz apoletleri.
- Ayakkabı ve kıyafet detayları.
- Ayrı hareket edebilen kol ve bacaklar.
- Yürüme, koşma, bekleme ve etkileşim animasyonları.
- Komik şaşırma ve sinirlenme animasyonları.

Karakterin vücut parçaları birbirinden kopuk veya geometrik robot görünümünde olmamalı.

İleride gerçek kişinin fotoğrafına göre karakterin görünümünü değiştirebilmek için modüler karakter mimarisi oluştur.

## 6. Kamera sistemi

Her oyun modu kendi amacına uygun kamera sistemine sahip olmalıdır.

### Gemi içi ve kabin

- Üçüncü şahıs çapraz kamera.
- Yaklaşık 35–45 derece yukarıdan bakış.
- The Sims ve Overcooked arasında bir perspektif.
- Yumuşak karakter takibi.
- Kamera yakınlaştırma ve uzaklaştırma.
- Görüşü kapatan duvarların şeffaflaşması.
- Karakterin sahnede rahatça görülebilmesi.

### DP operasyonu

- Geminin tamamını gösteren çapraz dış kamera.
- Geminin yönünü ve konumunu rahatça görebilme.
- Yakınlaştırma ve uzaklaştırma.
- İsteğe bağlı köprüüstü görünümü.

### TikTak macerası

- Art of Rally benzeri çapraz araç takip kamerası.
- Aracın önündeki yol rahatça görülebilmeli.
- Kamera hareketleri yumuşak olmalı.
- Virajlarda kamera aniden yön değiştirmemeli.

## 7. Ana oyun modu — DP Operasyonu

Oyuncu büyük bir offshore DP gemisinde vardiyaya başlayacaktır.

Gemi gerçek bir offshore destek gemisinden esinlenmeli ve şu detaylara sahip olmalıdır:

- Büyük ve yuvarlatılmış gemi gövdesi.
- Köprüüstü.
- Çok katlı yaşam alanları.
- Geniş arka operasyon güvertesi.
- Korkuluklar.
- Vinç.
- Antenler.
- Radarlar.
- Navigasyon ışıkları.
- Can kurtarma ekipmanları.
- Pencereler.
- Denizle etkileşen gövde.

Geminin ana görevi belirlenen konumu ve yönü korumaktır.

Bu bölüm gerçek DP eğitimi değil, meslekten esinlenen basitleştirilmiş bir arcade simülasyonu olacaktır.

### Oyun mekanikleri

- Hedef konum.
- Hedef heading.
- Mevcut konum.
- Mevcut heading.
- Konum sapması.
- Rüzgâr.
- Akıntı.
- Dalga şiddeti.
- Basitleştirilmiş itici kontrolü.
- Otomatik DP modu.
- Manuel kontrol modu.

Normal şartlarda otomatik sistem gemiyi sabit tutar.

Rastgele olaylar:

- DP sistemi arızası.
- Sensör hatası.
- Ani rüzgâr değişimi.
- Akıntı değişimi.
- İtici performansının azalması.
- Sistem yeniden başlatma ihtiyacı.
- Şiddetli hava koşulları.

Bu olaylar gerçekleştiğinde oyuncu manuel kontrole geçerek gemiyi hedef konumda tutmaya çalışır.

Mobilde iki ayrı kontrol kullanılabilir:

- Sol joystick: Konumsal hareket.
- Sağ kontrol: Geminin yönünü değiştirme.

Geminin altında veya çevresinde hedef konum alanı, hedef yön çizgisi ve mevcut yön göstergesi bulunmalıdır.

### Yamukluk seviyesi

Oyunun en önemli mizah mekanizmasıdır.

Geminin hedef yönünden sapmasına bağlı olarak Yamukluk Seviyesi yükselir.

- %0: Kusursuz kaptan.
- %25: Hafif şüpheli.
- %50: Aile grubunda konuşuluyor.
- %75: Ekran görüntüsü alındı.
- %100: Uluslararası yamukluk krizi.

Belirli eşiklerde ekrana komik aile bildirimleri gelir.

Örnek mesajlar:

- Kaptan, gemi yine yamuk.
- O kadar sistem var, bir gemiyi düz tutamadın.
- Ufuk çizgisi senden şikâyetçi.
- Masa örtüsünü de sen mi serdin?
- Gemiyi düzeltmeden fotoğraf atma.
- Kaptanım, dünya mı dönüyor yoksa gemi mi yamuk?
- Köprüden geçip geri dönsen daha az zarar verirdin.

Bildirimler oyun kontrollerini engellememelidir.

Başarılı vardiya sonunda performans puanı, XP ve komik değerlendirme gösterilmelidir.

## 8. Yamukluk Avı

Oyuncu geminin içindeki farklı alanlarda dolaşarak yamuk nesneleri tespit eder ve düzeltir.

İlk aşamada oluşturulacak alanlar:

- Kaptan kabini.
- Köprüüstü.
- Yemek salonu.
- Küçük dinlenme alanı.
- Koridor.

Ortamlar detaylı ve yaşanmışlık hissine sahip olmalıdır.

Etkileşimli nesneler:

- Yamuk tablolar.
- Yamuk masa örtüleri.
- Eğri sandalyeler.
- Yamuk televizyonlar.
- Düzgün yerleştirilmemiş kitaplar.
- Yamuk fotoğraf çerçeveleri.
- Eğri halılar.
- Masadaki yanlış hizalanmış bardaklar.

Oyuncu nesnenin yanına geldiğinde etkileşim butonu görünür.

Nesneyi düzeltmek için küçük bir hizalama mini oyunu açılabilir. Oyuncu nesneyi doğru açıya getirdiğinde XP kazanır.

### Yamukluk radarı

Özel bir yetenek oluştur.

Aktif edildiğinde:

- Etraftaki yamuk nesneler belirginleşir.
- Komik bir tarama animasyonu oynar.
- Nesnelerin yamukluk dereceleri gösterilir.
- Belirli bir bekleme süresinden sonra tekrar kullanılabilir.

Bazı nesneler düzeltildikten bir süre sonra tekrar yamulabilir.

Oyuncu bu durum karşısında komik bir tepki animasyonu oynatabilir.

## 9. TikTak Macerası

Bu bölüm gerçek bir olaydan esinlenen bağımsız bir sürüş mini oyunudur.

Oyuncu havalimanından kiralık araç alır, otoyola çıkar, büyük bir köprüden geçer ve geri döner.

Oyunun temel esprisi, hiçbir anlamlı yere ulaşmadan kiralama ve köprü masrafı oluşturmasıdır.

### Harita

Küçük fakat detaylı bir stylized 3D harita oluştur:

- Havalimanı terminali.
- Araç kiralama otoparkı.
- Otoyol.
- Yol tabelaları.
- Gişeler.
- Büyük asma köprü.
- Deniz.
- Sahil.
- Dönüş güzergâhı.
- Hareketli trafik.
- Yol kenarında ağaçlar ve yapılar.

Köprü gerçek bir köprüden esinlenebilir ancak birebir coğrafi model zorunlu değildir.

### Araç

- Yuvarlatılmış modern hatchback veya kompakt SUV.
- Detaylı farlar.
- Camlar.
- Tekerlekler.
- Stop lambaları.
- Süspansiyon hissi.
- Akıcı direksiyon kontrolü.
- Motor sesi.
- Fren ve hızlanma animasyonları.

### Oyun arayüzü

Sürüş boyunca aşağıdaki sayaçlar canlı olarak artmalıdır:

- Kiralama ücreti.
- Köprü geçiş ücreti.
- Geçen süre.
- Kat edilen mesafe.
- Gereksiz harcama miktarı.
- Ailenin dalga geçme seviyesi.

Bu ücretler gerçek TikTak tarifesi değil, mizahi oyun içi değerlerdir.

Köprüye girerken dramatik bir kamera geçişi veya müzik efekti kullanılabilir.

Oyuncu geri döndüğünde görev tamamlanır.

Başarı:

**Asrın Ulaşım Planlamacısı**

Açıklama: Hiçbir yere varmadan yolculuğunu başarıyla tamamladın.

Görev sonunda gidilen mesafe, harcanan para ve elde edilen sıfır fayda mizahi şekilde gösterilmelidir.

## 10. Kaptanın kabini

Kaptanın kabini oyuncunun kişisel merkezi olacaktır.

İçerisinde:

- Yatak.
- Çalışma masası.
- Bilgisayar.
- Kaptan üniforması.
- Dolap.
- Pencere ve deniz manzarası.
- Kupa rafı.
- Sertifikalar.
- Fotoğraf çerçeveleri.
- Özellikle yamuk asılmış bir tablo.

Oyuncu kazandığı başarıları fiziksel kupalar olarak kabininde görebilmelidir.

Duvardaki yamuk tablo düzeltildikten birkaç saniye sonra tekrar yamulmalıdır.

## 11. Kariyer ve ilerleme sistemi

Tüm oyun modlarından kazanılan XP ortak kariyer seviyesine eklenir.

Rütbeler:

- Seviye 1: Yamukluk Stajyeri
- Seviye 5: Masa Örtüsü Zabiti
- Seviye 10: TikTak Navigasyon Uzmanı
- Seviye 15: Yamukluk Başmühendisi
- Seviye 20: DP Efsanesi
- Seviye 30: Uluslararası Düzlük Bakanı
- Seviye 50: Yamukların Efendisi

Örnek başarılar:

- İlk Yamukluk
- Masa Örtüsü Operasyonu
- Gemiyi Sonunda Düz Tuttun
- Köprüden Geçtim Geldim
- Asrın Ulaşım Planlamacısı
- DP Sistemi Bile Pes Etti
- Aile Grubunun Gururu
- Ufuk Çizgisiyle Barıştık
- Yamukluk Doktorası
- Dünyanın En Düz Kaptanı

Başarılar gerçek oyun olaylarıyla açılmalıdır.

## 12. Mobil kontrol ve PWA deneyimi

Bu bölüm kritik önceliktedir.

Oyun öncelikle iPhone ve Android telefonlarda oynanacaktır.

Yatay ekran ana oyun yönü olacaktır. Ana menü dikey ekranda da düzgün görüntülenebilir.

Mobil gereksinimler:

- Sanal joystick.
- Dokunmatik etkileşim butonları.
- Büyük ve rahat basılabilir kontroller.
- Çoklu dokunma desteği.
- iOS safe-area uyumluluğu.
- Ekran çentiğiyle çakışmayan arayüz.
- Tarayıcı kaydırmasının oyun sırasında engellenmesi.
- İstenmeyen yakınlaştırmanın engellenmesi.
- Tam ekran desteği olan cihazlarda tam ekran.
- Ekran döndürme uyarısı.
- PWA kurulum yönlendirmesi.
- Uygulama ikonları.
- Splash screen.
- Arka plana geçildiğinde oyunun duraklatılması.
- Uygulamaya dönüldüğünde düzgün devam edilmesi.

iOS tarafından desteklenmeyen ekran kilitleme veya titreşim gibi özellikler için güvenli fallback oluştur.

Masaüstünde WASD, yön tuşları, fare ve klavye desteği sağla.

## 13. Ses ve atmosfer

Performans dostu ses sistemi oluştur.

- Deniz ve dalga sesleri.
- Gemi motoru.
- Köprüüstü alarmı.
- Araç motoru.
- Lastik ve yol sesleri.
- Başarı efektleri.
- Komik bildirim sesleri.
- Menü müziği.
- Kritik anlarda mizahi ses efektleri.

Telifli ses veya müzik kullanma.

Sesler ilk kullanıcı etkileşiminden sonra başlatılmalı. Mobil tarayıcıların autoplay kısıtlamalarına dikkat et.

## 14. Performans ve kalite

Hedef, orta segment mobil cihazlarda akıcı bir oyun deneyimidir.

- Dinamik çözünürlük.
- Optimize edilmiş mesh geometrileri.
- InstancedMesh kullanımı.
- Texture ve materyal paylaşımı.
- Gereksiz draw call azaltımı.
- Kontrollü gölge çözünürlüğü.
- Frustum culling.
- Sahne bazlı lazy loading.
- Kullanılmayan kaynakların dispose edilmesi.
- Mobilde pahalı post-processing efektlerinin sınırlandırılması.
- FPS ölçümü.
- Grafik kalitesi ayarları.

Yüksek grafik kalitesi uğruna mobil cihazları kullanılamaz hale getirme.

Sahneler arasında geçiş yapıldığında önceki sahnenin kaynakları doğru şekilde temizlenmelidir.

## 15. Geliştirme stratejisi

İlk geliştirme oturumu yaklaşık 1–2 saatlik bir MVP hedeflemektedir.

Öncelik sırası:

1. Proje mimarisi ve PWA altyapısı.
2. Görsel açıdan kaliteli ana menü.
3. Detaylı DP gemisi ve deniz sahnesi.
4. Çalışan otomatik ve manuel DP mekanikleri.
5. Mobil kontroller.
6. Yamukluk seviyesi ve komik bildirimler.
7. Kaptan karakteri ve kabin.
8. Yamukluk Avı mini oyunu.
9. TikTak sürüş mini oyunu.
10. XP, başarılar ve yerel kayıt sistemi.
11. Testler ve GitHub Pages deployment.

Geliştirme süresi sınırlıysa sahnelerin sayısını azalt ancak grafik kalitesini düşürme.

Üç kötü ve yarım çalışan sahne yerine, öncelikle kaliteli ve gerçekten oynanabilir bir DP operasyonu oluştur. Ardından diğer modları tamamla.

Tamamlanmamış özellikleri çalışıyormuş gibi gösterme. Sahte butonlar, sahte istatistikler veya işlevsiz ekranlar oluşturma.

## 16. Test ve teslim

Sadece kod üretip işlemi bitirme.

- Projeyi gerçekten çalıştır.
- TypeScript kontrollerini gerçekleştir.
- Production build al.
- Playwright veya uygun bir tarayıcı otomasyon aracıyla test et.
- Masaüstü ve mobil ekran görüntüleri al.
- Görsel hataları incele ve düzelt.
- Mobil kontrolleri doğrula.
- Sahne geçişlerini test et.
- Kayıt sistemini test et.
- PWA manifest ve service worker yapılandırmasını doğrula.
- GitHub Pages alt dizin uyumluluğunu kontrol et.

Özellikle şu ekran boyutlarını test et:

- 390 × 844
- 844 × 390
- 932 × 430
- 1366 × 768
- 1920 × 1080

Proje sonunda README içerisinde kurulum, çalıştırma, build ve GitHub Pages yayınlama talimatlarını yaz.

Tamamlanan özellikleri, eksikleri, test sonuçlarını ve alınan ekran görüntülerini raporla.

## 17. Claude çalışma talimatı

Gereksiz uzun açıklamalarla token tüketme. Doğrudan proje dosyalarını oluştur ve geliştirmeye başla.

Her küçük işlem için onay isteme. Teknik kararları performans, görsel kalite ve sürdürülebilirlik açısından kendin ver.

Büyük ve gereksiz bağımlılıklar ekleme. Aynı dosyaları sebepsiz yere tekrar tekrar oluşturma.

En önemli üç öncelik:

1. Kaliteli, yuvarlak hatlı, profesyonel Stylized 3D grafikler.
2. Mobil cihazlarda gerçekten oynanabilir bir deneyim.
3. Eğlenceli ve kişiselleştirilmiş oyun mekanikleri.

Bu proje sıradan bir Three.js demosu değil, bağımsız bir mobil oyun görünümünde olmalıdır.

Şimdi çalışma dizinini incele, gerekli mimariyi kur ve geliştirmeye başla.