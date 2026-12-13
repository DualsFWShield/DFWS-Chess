/**
 * dfws-bridge.js — DFWS-Core Integration Bridge for DFWChess
 */

const CDN_BASE = (typeof window !== 'undefined' && window.__DFWS_CDN_BASE__)
  ? String(window.__DFWS_CDN_BASE__).replace(/\/+$/, '')
  : 'https://ui.dualsfwshield.be/DFWS-Core';

const [{ DFWSEngine }, { DFWSShell }] = await Promise.all([
  import(`${CDN_BASE}/js/dfws-engine.js`),
  import(`${CDN_BASE}/js/dfws-shell.js`)
]);

function syncChessScheme(state) {
  if (!state) return;
  const isLight = state.scheme === 'light';
  document.body?.classList.toggle('light-theme', isLight);
  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    toggleBtn.innerHTML = isLight ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
  }
}

const initialState = DFWSEngine.init({
  appId: 'dfwchess',
  defaultStyle: 'standard',
  defaultPreset: 'forest',
  accentColor: '#10B981',
  syncHubUrl: `${CDN_BASE}/sync-hub.html`
});

syncChessScheme(initialState);

DFWSShell.init({
  appId: 'dfwchess',
  registryUrl: `${CDN_BASE}/apps-registry.json`
});

DFWSEngine.registerGlassTargets([
  { selector: '.app-header', kind: 'topbar', depth: 11, strength: 52, chromaticAberration: 3, blur: 2.5, saturate: 1.76, brightness: 1.05 },
  { selector: '.modal-overlay:not(.hidden) .modal-card', kind: 'modal', depth: 14, strength: 62, chromaticAberration: 3, blur: 3.5, saturate: 1.8, brightness: 1.05 }
]);

const timeSelector = document.querySelector('.time-selector');
if (timeSelector) {
  DFWSShell.attachSlidingPill(timeSelector, {
    itemSelector: '.time-btn',
    activeClass: 'active',
    pillClass: 'dfws-sliding-pill'
  });
}

const themeToggle = document.getElementById('theme-toggle');
if (themeToggle) {
  themeToggle.addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    const cur = DFWSEngine.getState();
    DFWSEngine.setPreset(cur.scheme === 'light' ? 'forest' : 'light');
  }, true);
}

DFWSEngine.onChange(syncChessScheme);

document.getElementById('btn-dfwchess-switcher')?.addEventListener('click', () => {
  DFWSShell.openAppSwitcher();
});

document.getElementById('btn-dfwchess-appearance')?.addEventListener('click', () => {
  const overlay = DFWSShell.openModal({
    title: 'Apparence & Thème DFWChess',
    content: '<div id="dfwchess-dfws-panel"></div>',
    footer: '<button type="button" class="dfws-btn dfws-btn--primary dfws-btn--sm" data-dfws-modal-close>Fermer</button>',
    size: 'lg'
  });
  const mount = overlay?.querySelector('#dfwchess-dfws-panel');
  if (mount) {
    DFWSEngine.renderSettingsPanel(mount, {
      onToast: (msg, type) => DFWSShell.toast(msg, { type })
    });
  }
});
