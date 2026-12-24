import { useEffect } from 'react';
import { dismissSplash } from '@/lib/splash';
import { platform } from '@/platform';

/** Shown to visitors who are not signed in. Deliberately says nothing about the app or sign-in. */
export function NotFoundPage() {
  useEffect(() => {
    platform.dom.setDocumentTitle('Page not found');
    dismissSplash();
  }, []);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-canvas px-6 text-center text-text">
      <p className="font-display text-5xl font-extrabold">404</p>
      <h1 className="mt-3 text-lg font-semibold">Page not found</h1>
      <p className="mt-1 text-sm text-text-muted">There is nothing at this address.</p>
    </main>
  );
}
