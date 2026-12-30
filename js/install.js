// KUSH — Shared PWA Install / Add-to-Home-Screen Helper
import { escapeHTML } from './constants.js';
import { ICONS } from './icons.js';
import { tr } from './i18n.js';

export function isAppStandalone() {
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
}

/**
 * Registers the current route's isolated Service Worker (e.g. /home/sw.js, /chanda/sw.js, /admin/sw.js)
 * and unregisters any legacy root '/' Service Worker so routes do not collide.
 */
export async function registerScopedServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const scopeUrl = new URL('./', window.location.href);
    const swUrl = new URL('./sw.js', scopeUrl).href;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((r) => {
          try {
            return new URL(r.scope).pathname === '/';
          } catch {
            return false;
          }
        })
        .map((r) => r.unregister())
    );
    await navigator.serviceWorker.register(swUrl, {
      scope: scopeUrl.pathname,
      updateViaCache: 'none'
    });
  } catch {
    // ignore SW registration errors in private/file contexts
  }
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

/**
 * Initialize PWA home-screen install handling for a route (/, /chanda, /admin).
 * Returns { renderBannerHTML, bindEvents, syncHeaderButton, refresh, triggerInstall }.
 */
export function createInstallController({
  storageKey = 'kush_install_dismissed',
  appRoot = './',
  headerBtnId = 'pub-install-header-btn',
  slotEl = null,
  titleKey = 'install_title_public',
  subtitleKey = 'install_sub_public',
  title = 'Install KUSH on Home Screen',
  subtitle = 'Get a 1-tap shortcut for live festival updates',
  onUpdate = null
} = {}) {
  let deferredPrompt = null;
  let dismissed = sessionStorage.getItem(storageKey) === '1';
  let hintType = '';

  const syncHeaderButton = () => {
    const btn = document.getElementById(headerBtnId);
    if (!btn) return;
    btn.classList.toggle('hidden', isAppStandalone());
    const lbl = btn.querySelector('.social-label');
    if (lbl) lbl.textContent = tr('install', 'Install');
  };

  const renderBannerHTML = () => {
    if (isAppStandalone() || dismissed) return '';
    const resolvedTitle = tr(titleKey, title);
    const resolvedSub = hintType === 'ios'
      ? tr('install_hint_ios', 'In Safari: tap the Share button at the bottom, then choose "Add to Home Screen".')
      : hintType === 'browser'
        ? tr('install_hint_browser', 'In browser menu (⋮), tap "Add to Home screen" → "Create shortcut". If "Install app" says App already exists, uninstall the old KUSH app once from Phone Settings → Apps.')
        : tr(subtitleKey, subtitle);
    return `
      <div class="install-banner-card" id="pub-install-banner">
        <div class="install-banner-main">
          <img src="${appRoot}assets/ganesha-icon.png?v=22" alt="KUSH" class="install-banner-icon" />
          <div class="install-banner-copy">
            <strong>${escapeHTML(resolvedTitle)}</strong>
            <span>${escapeHTML(resolvedSub)}</span>
          </div>
        </div>
        <div class="install-banner-actions">
          <button type="button" class="btn btn-primary btn-sm" id="pub-install-btn">
            <span class="icon">${ICONS.download || ''}</span> ${escapeHTML(tr('install_app', 'Install App'))}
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
          hintType = '';
          refresh();
          return;
        }
      } catch {
        // fall through to manual guide
      }
    }
    dismissed = false;
    hintType = isIosSafari() ? 'ios' : 'browser';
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
    hintType = '';
    refresh();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    dismissed = true;
    hintType = '';
    refresh();
  });

  syncHeaderButton();
  if (slotEl) refresh();

  return {
    renderBannerHTML,
    bindEvents,
    syncHeaderButton,
    refresh,
    triggerInstall
  };
}
