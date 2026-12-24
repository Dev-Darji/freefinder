export type UnsubscribeFn = () => void;

export interface SafeAreaInsets {
  top: string;
  right: string;
  bottom: string;
  left: string;
}

export interface PlatformAdapter {
  storage: {
    get(key: string): string | null;
    set(key: string, value: string): void;
    remove(key: string): void;
  };
  clipboard: {
    copyText(text: string): Promise<boolean>;
  };
  share: {
    share(data: { title?: string; text?: string; url?: string }): Promise<boolean>;
  };
  links: {
    openExternalUrl(url: string): void;
    /** Opens a WhatsApp chat with the text typed in; false when the phone is unusable. */
    openWhatsAppLink(phone: string, text?: string): boolean;
  };
  files: {
    downloadTextFile(filename: string, content: string, mimeType?: string): void;
  };
  network: {
    isOnline(): boolean;
    subscribeOnlineStatus(callback: (online: boolean) => void): UnsubscribeFn;
  };
  notifications: {
    isSupported(): boolean;
    requestPermission(): Promise<'granted' | 'denied' | 'default'>;
    notify(title: string, body?: string): void;
  };
  backButton: {
    subscribe(handler: () => boolean): UnsubscribeFn;
  };
  safeArea: {
    getInsets(): SafeAreaInsets;
  };
  dom: {
    applyTheme(theme: 'light' | 'dark'): void;
    prefersDarkColorScheme(): boolean;
    getCssVar(name: string): string;
    /** Reference-counted: nested overlays each lock, and the body unlocks after the last one releases. */
    setBodyScrollLock(locked: boolean): void;
    setDocumentTitle(title: string): void;
    scrollToTop(): void;
    /** Run low-priority work when the main thread is idle (falls back to a timeout). */
    runWhenIdle(callback: () => void): UnsubscribeFn;
    registerBeforeUnload(isDirty: () => boolean): UnsubscribeFn;
    getViewportWidth(): number;
    subscribeResize(callback: (width: number) => void): UnsubscribeFn;
    subscribeKeydown(handler: (e: KeyboardEvent) => void): UnsubscribeFn;
    subscribePointerDown(handler: (target: EventTarget | null) => void): UnsubscribeFn;
    focusElement(el: HTMLElement | null): void;
    getActiveElement(): Element | null;
  };
  config: {
    getApiBaseUrl(): string;
    getRouterMode(): 'browser' | 'hash';
    /** Address customers can open, or null on a developer machine or inside an app shell. */
    getPublicSiteUrl(): string | null;
    isNativeWebView(): boolean;
  };
}
