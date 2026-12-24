// KUSH — Shared PWA Install / Add-to-Home-Screen Helper
import { escapeHTML } from './constants.js';
import { ICONS } from './icons.js';

export function isAppStandalone() {
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

/**
 * Initialize PWA home-screen install handling for a route (/, /chanda, /admin).
 * Returns { renderSlot, syncHeaderButton, triggerInstall }.
 */
export function createInstallController({
  storageKey = 'kush_install_dismissed',
  appRoot = './',
  headerBtnId = 'pub-install-header-btn',
  slotEl = null,
  title = 'Install KUSH on Home Screen',
  subtitle = 'Get a 1-tap shortcut for live festival updates',
  onUpdate = null
} = {}) {
  let deferredPrompt = null;
  let dismissed = sessionStorage.getItem(storageKey) === '1';
  let hint = '';

  const syncHeaderButton = () => {
    const btn = document.getElementById(headerBtnId);
    if (!btn) return;
    btn.classList.toggle('hidden', isAppStandalone());
  };

  const renderBannerHTML = () => {
    if (isAppStandalone() || dismissed) return '';
    return `
      <div class="install-banner-card" id="pub-install-banner">
        <div class="install-banner-main">
          <img src="${appRoot}assets/ganesha-icon.png?v=22" alt="KUSH" class="install-banner-icon" />
          <div class="install-banner-copy">
            <strong>${escapeHTML(title)}</strong>
            <span>${escapeHTML(hint || subtitle)}</span>
          </div>
        </div>
        <div class="install-banner-actions">
          <button type="button" class="btn btn-primary btn-sm" id="pub-install-btn">
            <span class="icon">${ICONS.download || ''}</span> Install App
          </button>
          <button type="button" class="install-banner-close" id="pub-install-dismiss" aria-label="Dismiss install prompt">✕</button>
        </div>
      </div>
    `;
  };

  const refresh = () => {
    syncHeaderButton();
    if (slotEl) {
      slotEl.innerHTML = renderBannerHTML();
      bindEvents(slotEl);
    }
    if (typeof onUpdate === 'function') onUpdate();
  };

  const triggerInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice?.outcome === 'accepted') {
          dismissed = true;
          hint = '';
          refresh();
          return;
        }
      } catch {
        // fall through to manual guide
      }
    }
    dismissed = false;
    hint = isIosSafari()
      ? 'In Safari: tap the Share button at the bottom, then choose "Add to Home Screen".'
      : 'In your browser menu (⋮), tap "Install app" or "Add to Home screen".';
    refresh();
  };

  const bindEvents = (container) => {
    container?.querySelector('#pub-install-btn')?.addEventListener('click', triggerInstall);
    container?.querySelector('#pub-install-dismiss')?.addEventListener('click', () => {
      dismissed = true;
      sessionStorage.setItem(storageKey, '1');
      refresh();
    });
  };

  document.getElementById(headerBtnId)?.addEventListener('click', triggerInstall);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    hint = '';
    refresh();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    dismissed = true;
    hint = '';
    refresh();
  });

  syncHeaderButton();
  if (slotEl) refresh();

  return {
    renderBannerHTML,
    bindEvents,
    syncHeaderButton,
    triggerInstall
  };
}
