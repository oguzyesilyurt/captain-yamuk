/** Service worker kaydı, güncelleme bildirimi ve kurulum yönlendirmesi. */

export interface PwaHooks {
  onUpdateReady: (apply: () => void) => void;
  onInstallAvailable: (install: () => Promise<boolean>) => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function setupPwa(hooks: PwaHooks): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    const ev = e as BeforeInstallPromptEvent;
    hooks.onInstallAvailable(async () => {
      await ev.prompt();
      return (await ev.userChoice).outcome === 'accepted';
    });
  });

  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
      });
      let reloading = false;
      const notify = (worker: ServiceWorker) =>
        hooks.onUpdateReady(() => {
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (reloading) return;
            reloading = true;
            location.reload();
          });
          worker.postMessage({ type: 'SKIP_WAITING' });
        });

      // İlk kurulumda (controller yok) bildirim gösterme.
      if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) notify(w);
        });
      });
      // Uygulamaya dönüldüğünde güncelleme kontrolü
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    } catch {
      /* SW desteklenmiyor / dosya protokolü */
    }
  });
}
