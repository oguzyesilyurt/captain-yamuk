import { Save } from '../core/save';

/**
 * Mürettebat sohbetleri: çok satırlı açılış, 2-3 cevap seçeneği, bazı seçeneklerde ikinci adım.
 * Görülen sohbetler kayıtta tutulur; bir mürettebatın bütün sohbetleri bitmeden tekrar gelmez.
 */
export interface Choice {
  text: string;
  reply: string[];
  next?: Choice[];
  /** küçük XP ödülü (iyi kaptanlık) */
  xp?: number;
}
export interface Dialog {
  id: string;
  npc: string;
  lines: string[];
  choices: Choice[];
}

export const DIALOGS: Dialog[] = [
  // ---- Cem (koridor, devriye)
  {
    id: 'cem-hali', npc: 'Cem',
    lines: ['Kaptanım, bir şey soracağım ama gülmeyin.', 'Bu koridordaki halı… sizce de her gece biraz yer değiştirmiyor mu?'],
    choices: [
      { text: 'Halı değil, gemi yer değiştiriyor.', reply: ['Hmm. O zaman halı aslında sabit, biz kayıyoruz.', 'Bu düşünce beni daha çok korkuttu kaptanım.'] },
      { text: 'Halıyı yapıştıralım.', reply: ['Denedim kaptanım. Yapıştırıcı da kaydı.'], next: [
        { text: 'Çivi?', reply: ['Çiviyi Beybaba yasakladı. “Gemiye delik açılmaz” dedi.'] },
        { text: 'O zaman halıyla barış.', reply: ['Tamam kaptanım, bundan sonra ona “Halı Bey” diyeceğim.'], xp: 2 },
      ] },
      { text: 'Gülmedim. Devriyene devam.', reply: ['Emredersiniz! …Biraz güldünüz ama.'] },
    ],
  },
  {
    id: 'cem-nobet', npc: 'Cem',
    lines: ['Kaptanım, gece nöbetinde güverteden ışık gördüm.', 'Yaklaştım, bir baktım: Nuri usta gizli gizli çay demliyormuş.'],
    choices: [
      { text: 'Bana da bir bardak ayırsın.', reply: ['Söylerim kaptanım. İnce belli, ama düz durmaz, haberiniz olsun.'], xp: 2 },
      { text: 'Gece çay yasak!', reply: ['Yasak mı? O zaman benim içtiğim üç bardağı unutalım kaptanım.'] },
      { text: 'Beybaba biliyor mu?', reply: ['Beybaba’nın termosu da oradaydı kaptanım.', 'Bence bu bir komplo.'] },
    ],
  },
  {
    id: 'cem-kuzen', npc: 'Cem',
    lines: ['Kaptanım, telefonunuz sürekli titriyor.', 'Kuzenler grubu mu yine?'],
    choices: [
      { text: 'Evet, yine dalga geçiyorlar.', reply: ['Benim de kuzenler grubum var kaptanım.', 'Orada da ben yamuk park ediyorum diye dalga geçiyorlar.'] },
      { text: 'Hayır, iş mesajı.', reply: ['İş mesajında sticker mı olur kaptanım? Ekranda gemi gördüm, gözleri vardı.'] },
    ],
  },
  // ---- Ece (köprüüstü, vardiya zabiti)
  {
    id: 'ece-radar', npc: 'Ece',
    lines: ['Kaptanım, radarda bir hedef var.', 'Yavaş, kararlı… ve bize doğru geliyor.', 'Sanırım çaydanlık. Nuri usta tepsiyle köprüye çıkıyor.'],
    choices: [
      { text: 'Rotayı çaydanlığa çevir.', reply: ['Rota çaydanlık, sürat sakin. Emredersiniz kaptanım.'], xp: 2 },
      { text: 'Gerçek bir hedef var mı?', reply: ['Bir balıkçı teknesi var, iskele baştan uzak geçiyor.'], next: [
        { text: 'Gözünü ayırma.', reply: ['Ayırmam kaptanım. Bir gözüm teknede, bir gözüm çaydanlıkta.'] },
        { text: 'Telsizden selam ver.', reply: ['Verdim. “Geminiz biraz yamuk duruyor” dediler. Kapattım.'] },
      ] },
      { text: 'Radar şaka kaldırmaz Ece.', reply: ['Haklısınız kaptanım. Ama çaydanlık da gerçekten geliyor.'] },
    ],
  },
  {
    id: 'ece-dp', npc: 'Ece',
    lines: ['Kaptanım, DP konsolunda bir uyarı yanıp sönüyor.', '“Operatör nerede?” yazıyor.'],
    choices: [
      { text: 'Operatör burada, geldim.', reply: ['Harika. Konsol da rahatladı, ışığı yeşile döndü.'], xp: 3 },
      { text: 'Biraz bekleyebilir.', reply: ['Gemi bekler mi bilmem kaptanım. Rüzgâr beklemiyor.', 'Kuzenler grubu da beklemiyor bu arada.'] },
      { text: 'O yazıyı kim programladı?', reply: ['Bilmiyorum ama Beybaba’nın imzası var altında.'] },
    ],
  },
  {
    id: 'ece-hava', npc: 'Ece',
    lines: ['Hava raporu geldi kaptanım.', 'Önümüzdeki nöbette rüzgâr artacakmış. Lambalar yine sallanacak.'],
    choices: [
      { text: 'Herkes eşyalarını sabitlesin.', reply: ['Duyuru yapıyorum. Masa örtüsü için ayrıca bir duyuru gerekebilir.'], xp: 2 },
      { text: 'Biraz sallantı iyidir.', reply: ['Siz öyle diyorsunuz da Nuri usta çorbayı tavana yapıştırdı geçen sefer.'] },
    ],
  },
  // ---- Nuri (yemek salonu, aşçı)
  {
    id: 'nuri-menu', npc: 'Nuri',
    lines: ['Kaptanım hoş geldiniz! Bugünün menüsü:', 'Mercimek çorbası, pilav ve… düz bir masa örtüsü. Hâlâ deniyorum.'],
    choices: [
      { text: 'Çorba harika kokuyor.', reply: ['Sağ olun kaptanım. Gemi yalpalarken karıştırması kolay oluyor, kendi kendine.'], xp: 2 },
      { text: 'Örtüyü ben düzeltirim.', reply: ['Ah, tam sizin işiniz! Ama düzelttikten sonra bakmayın, yine kayar.'] },
      { text: 'Tatlı yok mu?', reply: ['Var kaptanım, revani. Biraz eğik kesildi ama tadı düz.'], next: [
        { text: 'Bir dilim lütfen.', reply: ['Buyurun. Tabak da eğik, kusura bakmayın.'] },
        { text: 'Sonra yerim.', reply: ['Sonra kalmaz kaptanım. Cem bütün tepsiyi devriyeye götürüyor.'] },
      ] },
    ],
  },
  {
    id: 'nuri-cay', npc: 'Nuri',
    lines: ['Kaptanım, size bir sır vereyim.', 'Çayın sırrı demlik değil, sabır.', 'Bir de bardağı düz tutmak. Ki bu gemide imkânsız.'],
    choices: [
      { text: 'Sabır bende bol.', reply: ['O zaman size en güzel demden. Yamukluk bonusuyla.'], xp: 2 },
      { text: 'Bardağı ben tutarım.', reply: ['Siz tutun, ben dökeyim. Takım işi kaptanım.'] },
      { text: 'Kahve yok mu?', reply: ['Var kaptanım ama telvesinde hep vardiya çıkıyor. Ben bakmıyorum artık.'] },
    ],
  },
  {
    id: 'nuri-kuzen', npc: 'Nuri',
    lines: ['Kaptanım, Belemir Hanım yine mi sipariş verdi?', 'Mutfağa da bir liste gelmiş: “Oradaki baharattan iki kavanoz”.'],
    choices: [
      { text: 'Gönder, kuzen ricası.', reply: ['Gönderirim kaptanım. Ama paketlerken kavanoz yamuk durursa ben karışmam.'] },
      { text: 'Liste bana gelsin.', reply: ['Size de geldi zaten kaptanım, ben kopyasıyım.'] },
    ],
  },
  // ---- Derya (güverte, lostromo)
  {
    id: 'derya-halat', npc: 'Derya',
    lines: ['Kaptanım, halatları kontrol ettim.', 'Hepsi sağlam. Sadece biri düğüm atmayı reddediyor.'],
    choices: [
      { text: 'Hangi düğümü?', reply: ['İzbarço. Atıyorum, açılıyor. Bu halat bana küs.'], next: [
        { text: 'Bir de ben deneyeyim.', reply: ['Buyurun kaptanım… Oldu! Gördünüz mü, size saygısı var.'], xp: 3 },
        { text: 'Halatı değiştir.', reply: ['Değiştirdim ama yenisi de aynı huyda. Gemiden olmalı.'] },
      ] },
      { text: 'Güzel iş, Derya.', reply: ['Sağ olun kaptanım. Can simidini de düzelttim, yine yamuldu.'], xp: 1 },
    ],
  },
  {
    id: 'derya-deniz', npc: 'Derya',
    lines: ['Kaptanım, bugün denizde yunus gördüm.', 'Gemiye baktı, kafasını yana eğdi ve gitti.'],
    choices: [
      { text: 'Bizi beğenmedi mi?', reply: ['Bence gemiyi düz sandı, eğik görünce şaşırdı.'] },
      { text: 'Gelecek sefere fotoğraf çek.', reply: ['Çekerim kaptanım, ama telefonum da yamuk çekiyor. Galerinize yakışır.'] },
      { text: 'Yunuslar uğur getirir.', reply: ['O zaman bu nöbet sakin geçer. Umarım Beybaba da yunus görmüştür.'], xp: 2 },
    ],
  },
  {
    id: 'derya-yangin', npc: 'Derya',
    lines: ['Kaptanım, yangın tatbikatı ne zaman?', 'Hortumları hazırladım, ekip hevesli.', 'Gürcan Bey de telsizden “ben bedellide yaptım” diye anlatıp duruyor.'],
    choices: [
      { text: 'Bu nöbetten sonra.', reply: ['Tamamdır kaptanım. Ekibe haber veriyorum.'], xp: 2 },
      { text: 'Gürcan’ı da çağıralım.', reply: ['Çağırdım kaptanım. Bedelli komando anılarının 16. bölümünü anlatacakmış.'] },
    ],
  },
];

/** Bu mürettebat için henüz görülmemiş bir sohbet seçer ve görüldü olarak işaretler. */
export function nextDialog(npc: string): Dialog | null {
  const all = DIALOGS.filter((d) => d.npc === npc);
  if (!all.length) return null;
  const seen = new Set(Save.get().meta.dialogsSeen);
  let fresh = all.filter((d) => !seen.has(d.id));
  const last = Save.get().meta.dialogsSeen.filter((id) => all.some((d) => d.id === id)).at(-1);
  if (!fresh.length) {
    // hepsi görüldü: bu kişinin listesini sıfırla (son görüleni hariç tut)
    Save.update((d) => { d.meta.dialogsSeen = d.meta.dialogsSeen.filter((id) => !all.some((x) => x.id === id)); });
    fresh = all.filter((d) => d.id !== last);
  }
  const pick = fresh[Math.floor(Math.random() * fresh.length)];
  Save.update((d) => { d.meta.dialogsSeen = [...d.meta.dialogsSeen.filter((id) => id !== pick.id), pick.id].slice(-60); });
  return pick;
}
