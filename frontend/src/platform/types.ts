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
    openWhatsAppLink(phone: string, text?: string): void;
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
    getCssVar(name: string): string;
    setBodyScrollLock(locked: boolean): void;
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
    isNativeWebView(): boolean;
  };
}
