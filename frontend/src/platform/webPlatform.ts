import { buildWhatsAppChatUrl, toWhatsAppNumber } from '@/lib/whatsapp';
import type { PlatformAdapter } from './types';

function resolveApiBaseUrl(): string {
  const configured: unknown = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  // Safe default for local Vite dev / Capacitor local tests when env var is omitted
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return 'http://localhost:4000';
  }
  return 'http://localhost:4000';
}

function resolveRouterMode(): 'browser' | 'hash' {
  const configured: unknown = import.meta.env.VITE_ROUTER_MODE;
  if (configured === 'hash') return 'hash';
  if (typeof window !== 'undefined') {
    if (window.location.protocol === 'file:' || window.location.protocol === 'capacitor:') {
      return 'hash';
    }
  }
  return 'browser';
}

function resolvePublicSiteUrl(): string | null {
  // Lets sample links use a different domain from the app itself.
  const configured: unknown = import.meta.env.VITE_SAMPLE_SITE_URL;
  if (typeof configured === 'string' && configured.startsWith('https://')) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (typeof window === 'undefined' || resolveRouterMode() === 'hash') return null;
  const { protocol, hostname, origin } = window.location;
  // Phones on other networks cannot open localhost or a plain IP address.
  const isLocal = hostname === 'localhost' || /^[\d.]+$/.test(hostname);
  return protocol === 'https:' && !isLocal ? origin : null;
}

let scrollLockCount = 0;

export const webPlatform: PlatformAdapter = {
  storage: {
    get(key: string): string | null {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Ignore quota or storage restriction errors
      }
    },
    remove(key: string): void {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore
      }
    },
  },

  clipboard: {
    async copyText(text: string): Promise<boolean> {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
  },

  share: {
    async share(data: { title?: string; text?: string; url?: string }): Promise<boolean> {
      try {
        if (typeof navigator.share === 'function') {
          await navigator.share(data);
          return true;
        }
        const fallbackText = [data.title, data.text, data.url].filter(Boolean).join('\n');
        await navigator.clipboard.writeText(fallbackText);
        return true;
      } catch {
        return false;
      }
    },
  },

  links: {
    openExternalUrl(url: string): void {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    openWhatsAppLink(phone: string, text?: string): boolean {
      const digits = toWhatsAppNumber(phone);
      if (!digits) return false;
      window.open(buildWhatsAppChatUrl(digits, text), '_blank', 'noopener,noreferrer');
      return true;
    },
  },

  files: {
    downloadTextFile(
      filename: string,
      content: string,
      mimeType = 'text/csv;charset=utf-8;',
    ): void {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      // Revoking synchronously can cancel the download in Safari/Firefox.
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  },

  network: {
    isOnline(): boolean {
      return typeof navigator !== 'undefined' ? navigator.onLine : true;
    },
    subscribeOnlineStatus(callback: (online: boolean) => void) {
      const onOnline = () => callback(true);
      const onOffline = () => callback(false);
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    },
  },

  notifications: {
    isSupported(): boolean {
      return typeof window !== 'undefined' && 'Notification' in window;
    },
    async requestPermission(): Promise<'granted' | 'denied' | 'default'> {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'denied';
      }
      return Notification.requestPermission();
    },
    notify(title: string, body?: string): void {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'granted') {
          new Notification(title, body ? { body } : undefined);
        }
      }
    },
  },

  backButton: {
    subscribe(_handler: () => boolean) {
      // Stub for web; Capacitor implementation will hook @capacitor/app backButton listener
      return () => undefined;
    },
  },

  safeArea: {
    getInsets() {
      return {
        top: 'env(safe-area-inset-top, 0px)',
        right: 'env(safe-area-inset-right, 0px)',
        bottom: 'env(safe-area-inset-bottom, 0px)',
        left: 'env(safe-area-inset-left, 0px)',
      };
    },
  },

  dom: {
    applyTheme(theme: 'light' | 'dark'): void {
      const root = document.documentElement;
      root.setAttribute('data-theme', theme);
      root.style.colorScheme = theme;
      // Keep the mobile browser chrome in sync with the app surface colour.
      const surface = getComputedStyle(root).getPropertyValue('--color-surface').trim();
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta && surface) meta.setAttribute('content', `rgb(${surface.split(/\s+/).join(',')})`);
    },
    prefersDarkColorScheme(): boolean {
      return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
      );
    },
    getCssVar(name: string): string {
      if (typeof window === 'undefined') return '';
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    },
    setBodyScrollLock(locked: boolean): void {
      scrollLockCount = Math.max(0, scrollLockCount + (locked ? 1 : -1));
      document.body.style.overflow = scrollLockCount > 0 ? 'hidden' : '';
    },
    setDocumentTitle(title: string): void {
      document.title = title;
    },
    scrollToTop(): void {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    },
    runWhenIdle(callback: () => void) {
      if (typeof window.requestIdleCallback === 'function') {
        const handle = window.requestIdleCallback(callback, { timeout: 4000 });
        return () => window.cancelIdleCallback(handle);
      }
      const handle = window.setTimeout(callback, 1500);
      return () => window.clearTimeout(handle);
    },
    registerBeforeUnload(isDirty: () => boolean) {
      const handler = (e: BeforeUnloadEvent) => {
        if (isDirty()) {
          e.preventDefault();
        }
      };
      window.addEventListener('beforeunload', handler);
      return () => window.removeEventListener('beforeunload', handler);
    },
    getViewportWidth(): number {
      return typeof window !== 'undefined' ? window.innerWidth : 1440;
    },
    subscribeResize(callback: (width: number) => void) {
      const handler = () => callback(window.innerWidth);
      window.addEventListener('resize', handler);
      return () => window.removeEventListener('resize', handler);
    },
    subscribeKeydown(handler: (e: KeyboardEvent) => void) {
      document.addEventListener('keydown', handler);
      return () => document.removeEventListener('keydown', handler);
    },
    subscribePointerDown(handler: (target: EventTarget | null) => void) {
      // pointerdown covers mouse, touch and pen without waiting for emulated mouse events.
      const listener = (e: PointerEvent) => handler(e.target);
      document.addEventListener('pointerdown', listener);
      return () => document.removeEventListener('pointerdown', listener);
    },
    focusElement(el: HTMLElement | null): void {
      el?.focus();
    },
    getActiveElement(): Element | null {
      return document.activeElement;
    },
  },

  config: {
    getApiBaseUrl: resolveApiBaseUrl,
    getRouterMode: resolveRouterMode,
    getPublicSiteUrl: resolvePublicSiteUrl,
    isNativeWebView(): boolean {
      return (
        typeof window !== 'undefined' &&
        (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:')
      );
    },
  },
};
