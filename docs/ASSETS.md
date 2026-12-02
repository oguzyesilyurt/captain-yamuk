# Varlık ve ses kaynakları

Bu projedeki 3B sahneler, çizimler, dokular ve ikonlar kodla üretilir. Dışarıdan alınan oyun modeli, ses kaydı veya müzik eseri bulunmaz.

Görev 13 mürettebatı `src/world/crew.ts` içinde ortak prosedürel `Captain` modeliyle, farklı kıyafet/saç/sakal ayarlarıyla oluşturulur. Seyir defteri, yangın dolabı, can simidi ve halatlar `src/world/hunt.ts` içinde geometrilerle üretilir. Mürettebat replikleri proje içinde yazılmıştır; harici seslendirme veya karakter modeli kullanılmaz.

## Prosedürel sesler

- `src/game/audio.ts`: rastgele gürültü tamponuyla deniz atmosferi; sinüs osilatörleriyle gemi motoru; özgün sekiz notalı menü motifi; alarm, bildirim, başarı dizisi ve aşağı kayan mizahi efekt.
- `src/game/tiktak/audio.ts`: osilatör ve filtrelerle devir/vitesli motor; üretilen gürültüyle yol, lastik ve çarpma; gişe, korna, köprü akoru ve bitiş fanfarı.

Tüm sesler çalışma anında Web Audio API ile üretilir. Örneklenmiş kayıt, üçüncü taraf melodi, CDN veya dış ses lisansı gerektiren dosya kullanılmaz. Herhangi bir ticari oyunun sesleri kopyalanmamıştır.

## Yazılım bağımlılıkları

Three.js (MIT), Vite (MIT), TypeScript (Apache-2.0), Playwright (Apache-2.0, yalnızca geliştirme/test) paketlerinin kendi lisansları geçerlidir. Projenin genel lisans seçimi depo sahibine aittir; bu not projeye ayrıca bir lisans atamaz.
