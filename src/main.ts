import './ui/styles.css';
import { Engine } from './core/engine';
import { resolveQuality } from './core/quality';
import { Save } from './core/save';
import { installInputGuards } from './platform/inputGuards';
import { setupPwa } from './platform/pwa';
import { UI } from './ui/ui';

installInputGuards();

const canvas = document.getElementById('game') as HTMLCanvasElement;
const engine = new Engine(canvas, resolveQuality(Save.settings.quality));
const ui = new UI(engine);

// İstatistik: oturum sayısı ve gerçek (duraklatılmamış) oyun süresi.
Save.incStat('sessions');
let countedTime = 0;
const commitPlayTime = () => {
  const whole = Math.floor(engine.activeTime - countedTime);
  if (whole > 0) {
    countedTime += whole;
    Save.incStat('playTimeSec', whole);
  }
};
engine.onSecond(() => {
  if (engine.activeTime - countedTime >= 10) commitPlayTime();
});

// Arka plana geçince duraklat + kaydet; dönüşte duraklatma menüsü ile devam.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    engine.pause('background');
    ui.showPause();
    commitPlayTime();
    Save.flush();
  } else {
    engine.resume('background');
  }
});
window.addEventListener('pagehide', () => {
  commitPlayTime();
  Save.flush();
});
// Masaüstünde pencere odağı kaybı
window.addEventListener('blur', () => {
  if (document.visibilityState === 'visible' && !engine.isPaused) ui.showPause();
});

engine.scenes.onChange((s) => ui.setScene(s));

const loadMenu = () => engine.scenes.load(() => import('./scenes/MenuScene').then((m) => new m.MenuScene(ui)));
ui.nav = {
  menu: () => void ui.transition(loadMenu),
  shift: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/DPScene').then((m) => new m.DPScene(ui)))),
  cabin: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/CabinScene').then((m) => new m.CabinScene(ui)))),
  hunt: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/HuntScene').then((m) => new m.HuntScene(ui)))),
};

setupPwa({
  onUpdateReady: (apply) => ui.toast('Yeni sürüm hazır.', { label: 'Güncelle', run: apply }),
  onInstallAvailable: (install) =>
    ui.toast('Captain Yamuk’u cihazına yükle.', { label: 'Yükle', run: () => void install() }, true, 12000),
});

async function boot(): Promise<void> {
  await loadMenu();
  engine.start();
  const splash = document.getElementById('splash');
  splash?.classList.add('hidden');
  setTimeout(() => splash?.remove(), 500);
  ui.maybeShowIosInstallHint();
}

boot().catch((err) => {
  console.error(err);
  const sub = document.querySelector('#splash .splash-sub');
  if (sub) sub.textContent = 'Yükleme başarısız. WebGL destekleniyor mu? Sayfayı yenileyin.';
});
