# Görev 10 — Kaptanın görünümü

Ortak `Captain` modeli kel, sakallı ve şapkasız hale getirildi. Ceket, kollar ve pantolon beyaz; apoletler lacivert/altın; ayakkabılar siyah. Kabindeki yedek ceket de beyaz, mevcut şapka portmantoda duruyor.

Kabin ve Yamukluk Avı mevcut `RoomScene` üzerinden, menüdeki yeni animasyonlu 3B portre ise `CaptainPortrait` üzerinden aynı `Captain` sınıfını ve `DEFAULT_LOOK` görünümünü kullanıyor. Menü portresi mevcut renderer ile ayrı bir ön plan geçişinde çiziliyor; menü düğmelerini ve bilgi panellerini kapatmıyor. Yeni bir renderer veya dış varlık eklenmedi.

Eklem hiyerarşisi ve animasyon hesapları korundu. Saç/şapka görünümü ayrı seçenekler; varsayılan `hairStyle: 'bald'`, `hat: false`. Şapka görünümü koddan değiştirilebilir; yeni bir oyun içi ayar düğmesi eklenmedi.

## Doğrulama

- TypeScript ve production build başarılı.
- Son Playwright çalıştırması: **12 passed (3.7m)** — üç kaptan/animasyon testi ve dokuz mevcut oyun regresyonu. Tarayıcı hata listeleri boş.
- Menü, kabin ve Av'da beyaz kıyafet, siyah ayakkabı, lacivert apolet, saçsız kafa ve sakal doğrulandı.
- Yürüme/koşma eklem salınımı; etkileşim, şaşırma, sinirlenme, radar ve sevinme eylemlerinin başlaması, sonlu poz üretmesi ve tamamlanması test edildi.
- Görünüm değişikliği sırasında hareket eklemlerinin kimliğinin korunması ve isteğe bağlı şapkanın açılıp kapanması doğrulandı.
- 13 ekran görüntüsü alındı ve görsel olarak incelendi.

## Görüntüler

| Menü boyutu | Görüntü |
| --- | --- |
| 390×844 | [PNG](../artifacts/captain/menu-390x844.png) |
| 844×390 | [PNG](../artifacts/captain/menu-844x390.png) |
| 932×430 | [PNG](../artifacts/captain/menu-932x430.png) |
| 1366×768 | [PNG](../artifacts/captain/menu-1366x768.png) |
| 1920×1080 | [PNG](../artifacts/captain/menu-1920x1080.png) |

| Sahne | Ön | Yan | Arka | Şaşırma |
| --- | --- | --- | --- | --- |
| Kabin | [PNG](../artifacts/captain/cabin-front.png) | [PNG](../artifacts/captain/cabin-side.png) | [PNG](../artifacts/captain/cabin-back.png) | [PNG](../artifacts/captain/cabin-surprised.png) |
| Yamukluk Avı | [PNG](../artifacts/captain/hunt-front.png) | [PNG](../artifacts/captain/hunt-side.png) | [PNG](../artifacts/captain/hunt-back.png) | [PNG](../artifacts/captain/hunt-surprised.png) |

Tekrar: `npm run build`, ardından `npx playwright test tests/captain.spec.ts tests/game.spec.ts`. Animasyon testleri mevcut DEV kancalarını kullanır; production bundle'a bu kancalar eklenmez. Tarayıcı kontrolleri Chromium'da yapıldı.
