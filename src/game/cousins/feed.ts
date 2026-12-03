/**
 * Telefondaki uydurma sosyal akış ("Lodos"). Gerçek marka/kişi yok: hesaplar uydurma,
 * görseller prosedürel (media.ts). Beğeniler cihazda kaydedilir.
 */
export interface FeedPost {
  id: string;
  user: string;
  handle: string;
  color: string;
  text: string;
  media?: string;
  likes: number;
  ago: string;
}

export const FEED_APP = 'Lodos';

export const FEED: FeedPost[] = [
  { id: 'f1', user: 'Liman Kedisi', handle: '@liman.kedisi', color: '#d88a1f', text: 'Bugün de babaya yattım. Babanın kendisi yamuk.', media: 'img:gemi', likes: 412, ago: '12 dk' },
  { id: 'f2', user: 'Berke', handle: '@berke.kuzen', color: '#2f7fd8', text: 'Kaptanın park ettiği yerden canlı yayın. #yamuk', media: 'img:park', likes: 38, ago: '25 dk' },
  { id: 'f3', user: 'Usta Dümenci', handle: '@usta.dumenci', color: '#6b7b2c', text: 'Dümen düz tutulur, kafa dik tutulur, çay ince belli bardakta içilir.', media: 'img:cay', likes: 1207, ago: '1 sa' },
  { id: 'f4', user: 'Martı Muhabir', handle: '@marti.muhabir', color: '#7c8ea0', text: 'SON DAKİKA: Ufuk çizgisi bugün yine eğik görüldü. Uzmanlar bir kaptanı işaret ediyor.', likes: 3301, ago: '2 sa' },
  { id: 'f5', user: 'Almira', handle: '@almira.cizer', color: '#c94fb7', text: 'yeni sticker paketi: “Kaptan ve Yamuklar”', media: 'st:yamuk-gemi', likes: 96, ago: '3 sa' },
  { id: 'f6', user: 'Düz Duvar Derneği', handle: '@duz.duvar', color: '#1f9d8a', text: 'Haftanın en yamuk tablosu seçildi. Tebrikler(!) kaptan.', media: 'img:tablo', likes: 845, ago: '4 sa' },
  { id: 'f7', user: 'Belemir', handle: '@belemir.liste', color: '#1f9d8a', text: 'Bu raftaki her şeyden birer tane, kaptan biliyor.', media: 'img:raf', likes: 21, ago: '5 sa' },
  { id: 'f8', user: 'Gürcan', handle: '@gurcan.bedelli', color: '#6b7b2c', text: 'Bedelli komando anıları #15: Sabah içtimasında herkes düz durdu. Ben en düzdüm.', likes: 64, ago: '6 sa' },
  { id: 'f9', user: 'Köprü Haberleri', handle: '@kopru.gundem', color: '#e2472f', text: 'Köprünün ortasında U dönüşü yapmaya çalışan araç görüntülendi. Sürücü “Sadece bakıyordum” dedi.', media: 'img:kopru', likes: 5120, ago: '8 sa' },
  { id: 'f10', user: 'Aslı', handle: '@asli.k', color: '#8a5cd6', text: 'Doğum günü pastamız biraz eğik ama sevgiyle yapıldı 💛', media: 'img:pasta', likes: 77, ago: 'dün' },
  { id: 'f11', user: 'Gün Batımı Avcısı', handle: '@gunbatimi.avcisi', color: '#f2b84b', text: 'Filtre yok. Ufuk gerçekten böyle. (Değil.)', media: 'img:ufuk', likes: 2290, ago: 'dün' },
  { id: 'f12', user: 'Oğuz', handle: '@oguz.kuzen', color: '#e2472f', text: 'Kaptana su terazisi hediye ettik, gemide yamuk durduğu için kullanamıyormuş.', media: 'st:su-terazisi', likes: 51, ago: '2 gün' },
];

/** Galeri: kaptanın telefonundaki yamuk fotoğraflar ve altyazıları. */
export const GALLERY: { media: string; caption: string }[] = [
  { media: 'img:ufuk', caption: 'Gün batımı. Ufuk değil, telefon yamuk. Sanırım.' },
  { media: 'img:tablo', caption: 'Kamaradaki tablo. Düzelttim, sonra yine böyle oldu.' },
  { media: 'img:park', caption: 'Park ettim. Çizgiler yanlış çizilmiş.' },
  { media: 'img:gemi', caption: 'Bizim gemi, limandan. Rıhtım eğik.' },
  { media: 'img:kopru', caption: 'Köprü. Bir kez geçtim. İki kez aslında.' },
  { media: 'img:cay', caption: 'Çay. Bardak eğik ama çay düz.' },
  { media: 'img:pasta', caption: 'Doğum günü pastası. Kesen ben değilim.' },
  { media: 'img:raf', caption: 'Belemir’in listesi için market rafı.' },
];
