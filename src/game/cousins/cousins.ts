import { Save } from '../../core/save';

/**
 * Kuzenler grubu: 7 kuzen, konuya göre seçilen büyük mesaj havuzu.
 *
 * - Berke ve Oğuz kaptanla uğraşır; Almira kendi çizdiği sticker'ları atar;
 *   Belemir yurtdışından sipariş ister; Gürcan bedelli komando anılarını anlatır;
 *   Oktay ve Aslı ara sıra yorum yapar (daha düşük ağırlık).
 * - Son gösterilen mesajlar kayıtta tutulur (cihaz başına): oturumlar arası da tekrar etmez.
 * - Görsel mesajlar (`media`) prosedürel çizilir (media.ts); gerçek fotoğraf yok.
 */
export type CousinId = 'belemir' | 'berke' | 'oktay' | 'gurcan' | 'asli' | 'oguz' | 'almira';

export const COUSINS: Record<CousinId, { name: string; color: string; weight: number }> = {
  berke: { name: 'Berke', color: '#2f7fd8', weight: 1.1 },
  oguz: { name: 'Oğuz', color: '#e2472f', weight: 1.1 },
  almira: { name: 'Almira', color: '#c94fb7', weight: 0.9 },
  belemir: { name: 'Belemir', color: '#1f9d8a', weight: 0.8 },
  gurcan: { name: 'Gürcan', color: '#6b7b2c', weight: 0.8 },
  oktay: { name: 'Oktay', color: '#d88a1f', weight: 0.45 },
  asli: { name: 'Aslı', color: '#8a5cd6', weight: 0.45 },
};

export const GROUP_NAME = 'Kuzenler';

/**
 * Konular. dp1..dp4: DP yamukluk eşikleri (25/50/75/100). tk1..tk5: TikTuk dalga eşikleri.
 * any: her bağlamda kullanılabilir genel mesaj.
 */
export type Topic =
  | 'any'
  | 'dp1' | 'dp2' | 'dp3' | 'dp4' | 'dp-good' | 'drift'
  | 'tk1' | 'tk2' | 'tk3' | 'tk4' | 'tk5' | 'tk-cross' | 'tk-uturn' | 'tk-toll' | 'tk-toll2' | 'tk-bump' | 'tk-zone' | 'tk-end'
  | 'fix' | 'caught' | 'rest' | 'fire';

type Raw = [Topic[], string, string?];

const LINES: Record<CousinId, Raw[]> = {
  berke: [
    [['dp1'], 'Kaptan gemi yine yamuk, haberin olsun.'],
    [['dp1'], 'Radarda bir şey var: senin rotan. Çizgi değil, spiral.'],
    [['dp2'], 'Ufuk çizgisi senden şikâyetçi. Dilekçe verdi.'],
    [['dp2'], 'Joystick’i yastık sandın herhalde, öyle duruyor.'],
    [['dp3'], 'Ekran görüntüsü aldım. Düğünde slayt yapacağım.'],
    [['dp3'], 'O kadar sensör var, bir gemi düz durmadı.'],
    [['dp4'], 'Tebrikler kaptan, gemi artık resmen çapraz.'],
    [['dp4'], 'Pusula senden istifa etti, kuzenler grubuna yazdı.'],
    [['dp-good'], 'Bugün düz mü gitti? Biri hesabını mı ele geçirdi?'],
    [['drift'], 'Gemi kendi kendine gezmeye çıkmış, sen neredesin?'],
    [['tk1'], 'Kaptan TikTuk mu kiraladı? Nereye bu hevesle?'],
    [['tk2'], 'Konumuna baktım, köprüye gidiyorsun. Neden ki?'],
    [['tk3'], 'Kira sayacını izliyorum, dizi gibi.'],
    [['tk4'], 'Bu yolculuğu grubun açıklamasına yazdım.'],
    [['tk5'], 'Asrın ulaşım planı. Belgesel çekilecek.'],
    [['tk-cross'], 'Karşıya geçtin. Eee? Plan neydi?'],
    [['tk-uturn'], 'Dur tahmin edeyim: geri dönüyorsun.'],
    [['tk-toll2'], 'İkinci köprü parası. Hayırlı olsun kaptan.'],
    [['tk-bump'], 'Kaportaya da mı para vereceğiz?'],
    [['tk-zone'], 'Hizmet alanı dışı mı? Evin hizmet alanı dışı mı yani? 😂'],
    [['tk-zone'], 'Eve 300 metre kaldı, TikTuk “yok” dedi. Efsane.'],
    [['tk-end'], 'Havalimanından havalimanına başarılı yolculuk. Tebrikler.'],
    [['fix'], 'Tabloyu düzelttin diye alkış bekleme, gemi hâlâ yamuk.'],
    [['caught'], 'Beybaba yakalamış diyorlar, doğru mu? 😂'],
    [['rest'], 'Molada da telefona bakıyorsun, gemi kimde?'],
    [['fire'], 'Mayday mi dedin? Biz çay demledik, haber ver.'],
    [['any'], 'Kaptan bugün masa örtüsü düz mü?'],
    [['any'], 'Grubun adını “Yamuk Kaptan Destek Hattı” yapalım mı?'],
    [['any'], 'Su terazisi hediye edelim diyorum, oylamaya açtım.'],
    [['any'], 'Kaptan, gemi yan yatarsa ilk kim haber verecek? Ben.'],
    [['any'], 'Bayramda gemiyi de getir, düzeltiriz.'],
    [['tk-bump', 'any'], 'Senin park tarzın bu kaptan.', 'img:park'],
    [['tk-uturn', 'tk-cross'], 'Köprüden canlı yayın:', 'img:kopru'],
    [['dp2'], 'Kaptan, gemi değil sanki salıncak.'],
    [['dp3'], 'Kuzenler oylaması: “Gemi mi yamuk, kaptan mı?” Kaptan önde.'],
    [['tk2'], 'Haritada yeşil çizgiyi takip et kaptan, kırmızı olan sensin.'],
    [['any'], 'Kaptan, dünkü rotanı çizdim, tavşan çıktı.'],
    [['any'], 'Gemiye bir de yamukluk sigortası yaptıralım.'],
    [['any'], 'Kaptan, “düz” kelimesinin anlamını biliyor musun? Soruyorum sadece.'],
    [['drift'], 'Gemi kendi rotasını çizmeye başlamış, sanatçı ruhlu.'],
  ],
  oguz: [
    [['dp1'], 'Kaptanım, dünya mı dönüyor yoksa gemi mi yamuk?'],
    [['dp1'], 'Az önce bir martı geminizi düzeltmeye çalıştı.'],
    [['dp2'], 'Masa örtüsünü de sen mi serdin bu sabah?'],
    [['dp2'], 'GPS seni “kararsız nokta” olarak işaretlemiş.'],
    [['dp3'], 'Gemiyi düzeltmeden fotoğraf atma lütfen.'],
    [['dp3'], 'Kaptan bu açıyla mı demir atacaksın?'],
    [['dp4'], 'Köprüden geçip geri dönsen daha az zarar verirdin.'],
    [['dp4'], 'Şirket seni “dekoratif kaptan” pozisyonuna alacakmış.'],
    [['dp-good'], 'Gemi düz duruyor, ekran mı dondu acaba?'],
    [['drift'], 'Heading kaymış, gemi kuzeye selam veriyor.'],
    [['drift'], 'DP’yi kim izliyor? Ben buradan izliyorum, sen değil.'],
    [['tk1'], 'Konum attın, haritada otoyol görünüyor. Hayırdır?'],
    [['tk2'], 'Karşıya geçince ne yapacaksın, merak ettik açıkçası.'],
    [['tk3'], 'Bu yolculuğun bir amacı var, değil mi? Değil mi?'],
    [['tk4'], 'Köprü + kira = bir haftalık çay parası.'],
    [['tk5'], 'Gemiyi düz tutamadın, bari yolu düz tut dedik. O da dönüş oldu.'],
    [['tk-cross'], 'Köprüyü geçtin, aferin. Şimdi asıl macera: geri gelmek.'],
    [['tk-uturn'], 'U dönüşü mü? Klasik kaptan hamlesi.'],
    [['tk-toll'], 'HGS bakiyesi ağlıyor kaptan.'],
    [['tk-toll'], 'HGS’den para çekildi bildirimi bana geldi kaptan.'],
    [['tk-toll2'], 'İkinci köprü ücreti de geldi. Tebrikler kaptan.'],
    [['tk-bump'], 'Trafikte de mi yamuk kaptan?'],
    [['tk-zone'], 'TikTuk seni evine bırakmadı. Bu bir işaret.'],
    [['tk-zone'], '“Bu bölgede park edilemez” levhasını çerçeveleteceğim.'],
    [['tk-end'], 'Eve 300 metre kala geri döndün. Tarihe geçtin.'],
    [['fix'], 'Bir yamuk daha gitti, kalan 400 tane.'],
    [['caught'], 'Beybaba azarı canlı yayında olsaydı izlenme rekoru kırardı.'],
    [['rest'], 'Uyku vakti kaptan. Rüyanda da gemi yamuk olmasın.'],
    [['fire'], 'Yanan gemiye yardıma gidiyormuşsun. Bizim kaptan kahraman!'],
    [['any'], 'Kaptan, bugün kaç dereceyiz?'],
    [['any'], 'Rüyamda gemiyi düz gördüm, hayra yoralım.'],
    [['any'], 'Seni anlatırken “cetvelle kavgalı” diyorum.'],
    [['any'], 'Kaptan, gemi dümdüz olsun diye adak adadık.'],
    [['fix', 'any'], 'Kamarandan sızan fotoğraf:', 'img:tablo'],
    [['dp2', 'any'], 'Senin attığın gün batımı fotoğrafı 📐', 'img:ufuk'],
    [['dp1'], 'Kaptan çay bardağı devrilmeden düzelt bari.'],
    [['dp4'], 'Gemi değil artık, rampa.'],
    [['tk3'], 'Kaptan, sayaç taksimetreden hızlı dönüyor.'],
    [['tk-cross'], 'Karşı yakadan selam, değil mi? Sonra geri? Tamam.'],
    [['any'], 'Kaptan, bu hafta kaç yamuk düzelttin? Ben 3 tane gördüm, hepsi sendeydi.'],
    [['any'], 'Gemi fotoğrafını profil yaptım, eğik açı moda.'],
    [['caught'], 'Beybaba yine yakaladı mı? Saklambaçta hep ebeydin zaten.'],
  ],
  almira: [
    [['dp1'], '', 'st:yamuk-gemi'],
    [['dp2'], 'bunu senin için çizdim', 'st:dumen'],
    [['dp3'], '', 'st:gulen'],
    [['dp4'], 'kaptan bu sefer çok yamuk', 'st:su-terazisi'],
    [['dp-good'], 'aferin kaptan!', 'st:yildiz'],
    [['drift'], 'gemi kaçıyor!!', 'st:yamuk-gemi'],
    [['tk1'], 'nereye gidiyorsun', 'st:araba'],
    [['tk3'], '', 'st:gulen'],
    [['tk-uturn'], 'geri mi dönüyorsun 😮', 'st:donus'],
    [['tk-zone'], 'evin orda park yok mu?', 'st:araba'],
    [['tk-end'], 'en güzel yolculuk', 'st:kalp'],
    [['fix'], 'düzeldi!', 'st:yildiz'],
    [['rest'], 'iyi uykular kaptan', 'st:ay'],
    [['fire'], 'dikkat et!!', 'st:kalp'],
    [['any'], 'yeni sticker yaptım', 'st:kalp'],
    [['any'], '', 'st:dumen'],
    [['any'], 'bu sensin', 'st:su-terazisi'],
    [['any'], '', 'st:ay'],
    [['tk-cross'], 'köprü çok güzel', 'st:araba'],
    [['dp3'], 'ups', 'st:dumen'],
    [['caught'], '😬', 'st:gulen'],
    [['any'], 'bu yeni', 'st:yamuk-gemi'],
    [['any'], 'kaptan için', 'st:yildiz'],
  ],
  belemir: [
    [['dp1'], 'Kaptan dönüşte limandan çikolata alır mısın? Gemi düzelince tabii.'],
    [['dp2'], 'Yamukluk arttıkça benim sipariş listem de artıyor, haberin olsun.'],
    [['dp-good'], 'Bugün iyi gitmiş, o zaman şu krem listesini atıyorum.'],
    [['tk1'], 'Havalimanındaysan duty free’ye bir uğra, liste geliyor.'],
    [['tk-end'], 'Madem havalimanına döndün, şu parfümü alıver.'],
    [['tk-toll'], 'Köprü parasını ödemişken dönüşte bana da bir şey al.'],
    [['fix'], 'Düzeltmişken bir de bana kahve makinesi düzeltir misin? Yurtdışından getirirsin.'],
    [['rest'], 'Molada siparişlerime bakabilir misin? Link attım, yerli muadili olmuyor.'],
    [['any'], 'Bir sonraki limanda şu deniz tuzundan var mı? 2 kavanoz.'],
    [['any'], 'Kaptan, yurtdışında spor ayakkabı ucuzmuş, numaram 38.'],
    [['any'], 'Listemi sabitledim: çikolata, krem, peynir, bir de magnet.'],
    [['any'], 'Valize yer kalırsa bir lamba istiyorum, yamuk olmayan.'],
    [['any'], 'Gümrükte sorarlarsa “hediye” de, olur biter.'],
    [['any'], 'Oradaki marketlerin fotoğrafını at, seçeceğim.'],
    [['any'], 'Kaptan, o limandaki baharatçı hâlâ açık mı?'],
    [['any'], 'Şu raftakilerden 3 tane. Rafa bakma, yamuk.', 'img:raf'],
    [['dp3'], 'Gemi bu kadar yamuksa valizdeki çikolatalar ezilmesin, dikkat.'],
    [['tk-zone'], 'Evin oraya bırakmıyorsa siparişlerimi de mi getiremeyeceksin?'],
    [['any'], 'Kaptan, oradaki zeytinyağı daha mı ucuz? Bir teneke yeter.'],
    [['any'], 'Bu sefer unutma: el kremi, iki tane, aynı renk.'],
    [['any'], 'Döviz kuru ne oldu orada? Listeyi ona göre uzatacağım.'],
  ],
  gurcan: [
    [['dp1'], 'Bedelli komandodayken bir halatı 3 saniyede düzlemiştim. Sen de yaparsın.'],
    [['dp2'], 'Biz bedellide yamukluğu kafa duruşuyla düzeltirdik.'],
    [['dp3'], 'Komutan bize “gemi yamuksa siz düz durun” derdi. Dur kaptan, dur.'],
    [['dp4'], 'Bedellide 21 gün boyunca hiç yamuk durmadım. Senin için endişeliyim.'],
    [['drift'], 'Sürüklenme mi? Bedelli komando sürüklenmez, süründürür.'],
    [['tk2'], 'Bizim bedelli tabur köprüyü koşarak geçerdi, araba ne ki.'],
    [['tk-toll2'], 'İki köprü, bir kaptan. Bedellide buna “çifte nöbet” derdik.'],
    [['tk-bump'], 'Bedellide araç eğitiminde kimse çarpmazdı. Bir kişi hariç: ben.'],
    [['caught'], 'Yakalanmak mı? Ben bedellide nöbette hiç yakalanmadım. Hiç uyumadım çünkü.'],
    [['fix'], 'Düzeltme hareketin güzel. Bedelli komando onaylı. 🫡'],
    [['fire'], 'Yangın tatbikatında hortumu ilk ben kaptım. Bedelli ama ruhen komando.'],
    [['rest'], 'Bedellide 4 saat uyurduk, sen keyfine bak kaptan.'],
    [['any'], 'Bedelli komando anılarımın 14. bölümü: kamuflaj ve ben.'],
    [['any'], 'Bedellide sabah koşusunda yamuk bayrak görünce düzeltmeden geçmezdim.'],
    [['any'], 'Komutan bana “sen 21 günde 21 yıl yaşadın” dedi. Abartmıyorum.'],
    [['any'], 'Bedellide ranzamı cetvelle yapardım, sen de gemiyi yap.'],
    [['any'], 'Kaptan, disiplin her şeydir. Bedellide öğrendim, 3. günde.'],
    [['any'], 'Bedellide yağmur altında tüfek temizledim, sen ekranı silemiyor musun?'],
    [['dp3'], 'Bedellide ilk gün çadırımız yamuk kurulmuştu. İkinci gün komutan düzeltti. Beni değil, çadırı.'],
    [['tk1'], 'Ben bedellide cipe binmiştim bir kere. Öndeydim. Komutan arkadaydı. Gerisini anlatmayayım.'],
    [['any'], 'Bedellide gece nöbetinde yıldızlara bakarak yön buldum. Pusula vardı ama.'],
    [['any'], 'Bedelli komandoda öğrendiğim ilk şey: botun bağcığı düz bağlanır.'],
    [['any'], 'Bedellide hücum parkurunu 2. denemede bitirdim, ilkinde yolumu kaybettim.'],
  ],
  oktay: [
    [['dp2'], 'Grubu sessize almıştım, yamukluk bildirimiyle uyandım.'],
    [['dp4'], 'Bu kadarı fazla.'],
    [['tk3'], 'Sayaç dönüyor, kaptan dönüyor, herkes dönüyor.'],
    [['tk-zone'], 'Hizmet alanı haritasını kim çizmiş, merak ettim.'],
    [['fix'], '👍'],
    [['any'], 'Ben sadece okuyorum.'],
    [['any'], 'Bayramda anlatırsınız.'],
    [['any'], 'Haklısınız da kaptana da yüklenmeyin.'],
    [['any'], 'Pastayı kaptan kesmiş, belli.', 'img:pasta'],
    [['dp1'], 'Hımm.'],
    [['tk-end'], 'Güzel tur.'],
    [['any'], 'Kaptan dönünce bir çay içelim, anlatırsın.'],
  ],
  asli: [
    [['dp3'], 'Kaptana bir şey olmasın, gemi yamuk olsun önemli değil.'],
    [['dp-good'], 'Kaptanımız harika, darısı ufuk çizgisinin başına.'],
    [['tk-end'], 'En azından güzel manzara görmüşsündür.'],
    [['tk-zone'], 'Uygulamaya şikâyet yazalım mı? Ben yazarım.'],
    [['rest'], 'Dinlen biraz, gözlerin yoruldu.'],
    [['any'], 'Su içiyor musun kaptan?'],
    [['any'], 'Çocuklar kaptanla dalga geçmeyin 🙄'],
    [['any'], 'Fotoğraf atsana, nasıl bir yer orası?'],
    [['dp1'], 'Kaptan iyi misin? Gemi biraz eğik görünüyor da.'],
    [['caught'], 'Beybaba’ya kızma, işini yapıyor.'],
    [['any'], 'Kaptan ceketini al, akşam serin olur denizde.'],
    [['any'], 'Grubu biraz sakin tutalım mı? Kaptan çalışıyor.'],
  ],
};

export interface CousinLine {
  id: string;
  cousin: CousinId;
  from: string;
  text: string;
  media?: string;
}

const ALL: (CousinLine & { topics: Topic[] })[] = (Object.keys(LINES) as CousinId[]).flatMap((c) =>
  LINES[c].map(([topics, text, media], i) => ({ id: `${c}:${i}`, cousin: c, from: COUSINS[c].name, text, media, topics })),
);
/** Havuzdaki mesaj sayısı (test/rapor için). */
export const POOL_SIZE = ALL.length;
/** Havuzun salt-okunur kopyası (test için). */
export const poolLines = (): readonly (CousinLine & { topics: Topic[] })[] => ALL.map((l) => ({ ...l }));
/** Son gösterilenlerden kaçı tekrar seçilmez. */
const RECENT = 60;
let lastCousin: CousinId | null = null;

export const cousinOf = (name: string): CousinId | undefined =>
  (Object.keys(COUSINS) as CousinId[]).find((c) => COUSINS[c].name === name);

/**
 * Konuya uygun, son gösterilmemiş bir mesaj seçer ve sohbet geçmişine yazar.
 * Konuya özel mesaj varsa çoğunlukla (%70) onu, yoksa genel mesajı seçer.
 */
export function cousinMessage(topic: Topic, opts: { record?: boolean; rand?: () => number } = {}): CousinLine {
  const rand = opts.rand ?? Math.random;
  const recent = new Set(Save.get().meta.chatRecent);
  const specific = ALL.filter((l) => l.topics.includes(topic));
  const general = ALL.filter((l) => l.topics.includes('any'));
  const fresh = (list: typeof ALL) => list.filter((l) => !recent.has(l.id) && l.cousin !== lastCousin);
  let cand = topic !== 'any' && rand() < 0.7 ? fresh(specific) : [];
  if (!cand.length) cand = fresh(topic === 'any' ? general : [...specific, ...general]);
  if (!cand.length) {
    // hepsi yakın zamanda gösterildi: en eski gösterilenden başla
    const order = Save.get().meta.chatRecent;
    const pool = (specific.length ? specific : general).filter((l) => l.cousin !== lastCousin);
    pool.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    cand = pool.slice(0, 1);
  }
  let total = 0;
  for (const l of cand) total += COUSINS[l.cousin].weight;
  let r = rand() * total;
  let pick = cand[cand.length - 1];
  for (const l of cand) {
    r -= COUSINS[l.cousin].weight;
    if (r <= 0) { pick = l; break; }
  }
  lastCousin = pick.cousin;
  Save.update((d) => {
    const list = d.meta.chatRecent.filter((id) => id !== pick.id);
    list.push(pick.id);
    d.meta.chatRecent = list.slice(-RECENT);
  });
  const line: CousinLine = { id: pick.id, cousin: pick.cousin, from: pick.from, text: pick.text, media: pick.media };
  if (opts.record !== false) Save.pushChat({ at: Date.now(), from: line.from, text: line.text, ...(line.media ? { media: line.media } : {}) });
  return line;
}
