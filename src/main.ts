import './ui/styles.css';
import { Engine } from './core/engine';
import { resolveQuality } from './core/quality';
import { Save } from './core/save';
import { isRoomId } from './world/roomIds';
import { installLandscapeLock } from './platform/device';
import { installInputGuards } from './platform/inputGuards';
import { setupPwa } from './platform/pwa';
import { UI } from './ui/ui';

import { Audio } from './game/audio';

installInputGuards();
installLandscapeLock();
Audio.install();

const canvas = document.getElementById('game') as HTMLCanvasElement;
const engine = new Engine(canvas, resolveQuality(Save.settings.quality));
const ui = new UI(engine);
if (import.meta.env.DEV) {
  Object.assign(window, { __engine: engine, __save: Save });
  void Promise.all([import('./game/cousins/cousins'), import('./game/cousins/media')]).then(([c, m]) => Object.assign(window, { __cousins: { ...c, ...m } }));
}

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

/** Gemi içindeyse konum/oda/nesneler hemen yazılır (uygulama kapanabilir). */
const saveSession = () => {
  const cur = engine.scenes.current as { saveSession?: () => void } | null;
  cur?.saveSession?.();
};

// Arka plana geçince duraklat + kaydet; dönüşte duraklatma menüsü ile devam.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    engine.pause('background');
    ui.showPause();
    commitPlayTime();
    saveSession();
    Save.flush();
  } else {
    engine.resume('background');
  }
});
window.addEventListener('pagehide', () => {
  commitPlayTime();
  saveSession();
  Save.flush();
});
// Masaüstünde pencere odağı kaybı
window.addEventListener('blur', () => {
  if (document.visibilityState === 'visible' && !engine.isPaused) ui.showPause();
});

engine.scenes.onChange((s) => { ui.setScene(s); Audio.setScene(s.id); });
engine.onPauseChange((paused) => Audio.setPaused(paused));

const loadMenu = () => engine.scenes.load(() => import('./scenes/MenuScene').then((m) => new m.MenuScene(ui)));
let interiorProgress: import('./scenes/HuntScene').InteriorProgress | null = null;
ui.nav = {
  menu: () => void ui.transition(loadMenu),
  continue: () => {
    const s = Save.get().session;
    if (!s || !isRoomId(s.room)) return ui.nav?.cabin();
    const room = s.room;
    void ui.transition(() => engine.scenes.load(() => import('./scenes/HuntScene').then((m) => {
      const scene = new m.HuntScene(ui, room, s.scene);
      scene.resumeSession(s);
      return scene;
    })));
  },
  shift: () => {
    const current = engine.scenes.current;
    if (current && 'captureProgress' in current) interiorProgress = (current as import('./scenes/HuntScene').HuntScene).captureProgress();
    const drift = interiorProgress?.drift;
    void ui.transition(() => engine.scenes.load(() => import('./scenes/DPScene').then((m) => new m.DPScene(ui, drift))));
  },
  transit: () => {
    const current = engine.scenes.current;
    if (current && 'captureProgress' in current) interiorProgress = (current as import('./scenes/HuntScene').HuntScene).captureProgress();
    // Gemi sürülerek konuma gidildi: ihmal kaynaklı sürüklenme yok.
    if (interiorProgress) interiorProgress = { ...interiorProgress, drift: undefined };
    void ui.transition(() => engine.scenes.load(() => import('./scenes/TransitScene').then((m) => new m.TransitScene(ui))));
  },
  bridge: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/HuntScene').then((m) => {
    const scene = new m.HuntScene(ui, 'bridge', interiorProgress?.sceneId ?? 'hunt');
    if (interiorProgress) scene.restoreProgress(interiorProgress);
    return scene;
  }))),
  cabin: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/CabinScene').then((m) => new m.CabinScene(ui)))),
  hunt: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/HuntScene').then((m) => new m.HuntScene(ui)))),
  tiktak: () => void ui.transition(() => engine.scenes.load(() => import('./scenes/TikTakScene').then((m) => new m.TikTakScene(ui)))),
};

setupPwa({
  onUpdateReady: (apply) => ui.toast('Yeni sürüm hazır.', { label: 'Güncelle', run: apply }),
  onInstallAvailable: (install) =>
    ui.toast('Captain Yamuk’u cihazına yükle.', { label: 'Yükle', run: () => void install() }, true, 12000),
});

async function boot(): Promise<void> {
  await loadMenu();
  engine.start();
  // İlk gerçek 3B kare çizilmeden açılış perdesini kaldırma.
  await new Promise<void>((resolve) => {
    const check = () => canvas.dataset.scene ? resolve() : requestAnimationFrame(check);
    requestAnimationFrame(check);
  });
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
