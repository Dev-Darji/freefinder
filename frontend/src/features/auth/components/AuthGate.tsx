import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  Coffee,
  Eye,
  EyeOff,
  Lock,
  Moon,
  RefreshCw,
  Scissors,
  Stethoscope,
  Sun,
  UtensilsCrossed,
  WifiOff,
} from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { NotFoundPage } from '@/components/shared/NotFoundPage';
import { Button, Input, Skeleton, useToast } from '@/components/ui';
import { useAppUi } from '@/hooks/useAppUi';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { dismissSplash } from '@/lib/splash';
import { platform } from '@/platform';
import { useAuth } from '../authContext';
import { LOGIN_PATH, hasStoredSession, isLoginBlockedOnThisBrowser } from '../loginAccess';
import './authScene.css';

/** Rising pins. Negative delays put them mid-flight on first paint instead of all at the bottom. */
const PINS = [
  { left: '6%', size: 18, dur: 19, delay: -3, sway: '24px', tilt: '12deg', alpha: 0.45 },
  { left: '18%', size: 12, dur: 24, delay: -14, sway: '-18px', tilt: '-10deg', alpha: 0.35 },
  {
    left: '31%',
    size: 22,
    dur: 21,
    delay: -8,
    sway: '30px',
    tilt: '8deg',
    alpha: 0.3,
    accent: true,
  },
  { left: '47%', size: 14, dur: 26, delay: -19, sway: '-26px', tilt: '-14deg', alpha: 0.4 },
  { left: '62%', size: 20, dur: 20, delay: -1, sway: '20px', tilt: '10deg', alpha: 0.35 },
  {
    left: '74%',
    size: 12,
    dur: 23,
    delay: -11,
    sway: '-22px',
    tilt: '-8deg',
    alpha: 0.45,
    accent: true,
  },
  { left: '86%', size: 24, dur: 25, delay: -6, sway: '18px', tilt: '14deg', alpha: 0.28 },
  { left: '94%', size: 14, dur: 18, delay: -16, sway: '-16px', tilt: '-12deg', alpha: 0.4 },
] as const;

const CATEGORIES = [
  { icon: UtensilsCrossed, label: 'Restaurants' },
  { icon: Scissors, label: 'Salons' },
  { icon: Stethoscope, label: 'Clinics' },
  { icon: Coffee, label: 'Cafés' },
] as const;

function PinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.3 6.2 11.6 6.8 12.2a1 1 0 0 0 1.4 0c.6-.6 6.8-6.9 6.8-12.2A7.5 7.5 0 0 0 12 2Zm0 10.2a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" />
    </svg>
  );
}

function AuthBackground() {
  return (
    <div className="auth-scene" aria-hidden="true">
      <div className="auth-blob auth-blob--1" />
      <div className="auth-blob auth-blob--2" />
      <div className="auth-blob auth-blob--3" />
      <div className="auth-grid" />
      {PINS.map((pin) => {
        const vars: Record<`--${string}`, string | number> = {
          '--left': pin.left,
          '--size': `${pin.size}px`,
          '--dur': `${pin.dur}s`,
          '--delay': `${pin.delay}s`,
          '--sway': pin.sway,
          '--tilt': pin.tilt,
          '--alpha': pin.alpha,
        };
        const style: CSSProperties = vars;
        return (
          <span
            key={pin.left}
            className={cn('auth-pin', 'accent' in pin && 'auth-pin--accent')}
            style={style}
          >
            <PinIcon className="h-full w-full" />
          </span>
        );
      })}
    </div>
  );
}

/** Highlights one business type at a time; nothing reflows because only colours change. */
function CategoryTicker() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setActive((i) => (i + 1) % CATEGORIES.length), 1800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-1.5" aria-label="Business types">
      {CATEGORIES.map(({ icon: Icon, label }, index) => (
        <li
          key={label}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-slow',
            index === active
              ? 'border-status-indigo-border bg-primary-soft text-primary'
              : 'border-border/70 bg-surface/60 text-text-muted',
          )}
        >
          <Icon className="h-3 w-3" aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** Shared frame so the loading state and the form look the same and nothing jumps. */
function AuthFrame({
  children,
  topRight,
  animated = false,
}: {
  children: ReactNode;
  topRight?: ReactNode;
  animated?: boolean;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-canvas px-5 text-text pt-safe pb-safe">
      <AuthBackground />
      <div className="relative flex h-16 items-center justify-end">{topRight}</div>
      <main className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-12">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className={cn('auth-logo', animated && 'animate-rise-in')}>
            <span className="auth-logo__glow" />
            <span className="auth-logo__ring" />
            <span className="auth-logo__ring auth-logo__ring--late" />
            <BrandMark className="auth-logo__mark" />
          </div>
          <h1
            className={cn(
              'mt-4 font-display text-[28px] font-extrabold leading-9 tracking-tight',
              animated && 'animate-rise-in [animation-delay:80ms]',
            )}
          >
            Free<span className="auth-title-shine">Finder</span>
          </h1>
          <p
            className={cn(
              'mt-1 text-sm text-text-muted',
              animated && 'animate-rise-in [animation-delay:140ms]',
            )}
          >
            Find local businesses that need a website.
          </p>
          <div className={cn(animated && 'animate-rise-in [animation-delay:200ms]')}>
            <CategoryTicker />
          </div>
        </div>
        <div
          className={cn(
            'gradient-ring rounded-3xl bg-surface/85 p-5 shadow-popover backdrop-blur-xl sm:p-6',
            animated && 'animate-rise-in [animation-delay:260ms]',
          )}
        >
          {children}
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-text-muted">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Private workspace · sends only from your WhatsApp
        </p>
      </main>
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { status, connectionError, signIn, retrySessionCheck } = useAuth();
  const { theme, toggleTheme } = useAppUi();
  const { pushToast } = useToast();

  const { pathname } = useLocation();
  // The phone app has no address bar, so there the form shows on any screen.
  const showsLogin = pathname === LOGIN_PATH || platform.config.getRouterMode() === 'hash';
  // Someone whose session ended is sent to the form; a stranger only sees a missing page.
  const [wasSignedIn, setWasSignedIn] = useState(hasStoredSession);
  const [blocked, setBlocked] = useState(isLoginBlockedOnThisBrowser);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // The startup splash covers the first session check; drop it once that check is done.
  useEffect(() => {
    if (status !== 'checking') dismissSplash();
  }, [status]);

  if (status === 'authenticated') {
    return pathname === LOGIN_PATH ? <Navigate to="/" replace /> : <>{children}</>;
  }

  if (!showsLogin && !wasSignedIn) return <NotFoundPage />;

  if (status === 'checking') {
    return (
      <AuthFrame>
        <div className="space-y-4" aria-busy="true" aria-label="Checking your session">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </AuthFrame>
    );
  }

  if (!showsLogin) return <Navigate to={LOGIN_PATH} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const signedInUser = await signIn({ email, password });
      setWasSignedIn(true);
      pushToast({ variant: 'success', title: `Welcome back, ${signedInUser.name}` });
    } catch (err) {
      setBlocked(isLoginBlockedOnThisBrowser());
      setErrorMsg(
        err instanceof NormalizedApiError
          ? err.message
          : 'Could not reach the server. Check your internet and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (blocked) {
    return (
      <AuthFrame>
        <p role="alert" className="text-center text-sm">
          <span className="block font-semibold">Sign-in is blocked on this device</span>
          <span className="mt-1 block text-text-muted">
            Too many wrong attempts. Try again after 24 hours.
          </span>
        </p>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      animated
      topRight={
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border/70 bg-surface/70 text-text-muted backdrop-blur transition-colors duration-fast hover:text-text"
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      }
    >
      {connectionError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-status-amber-border bg-status-amber-bg px-3 py-2.5 text-xs text-status-amber-fg"
        >
          <span className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            Server is waking up or unreachable.
          </span>
          <button
            type="button"
            onClick={() => void retrySessionCheck()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold hover:bg-surface/50"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-status-rose-border bg-status-rose-bg px-3 py-2.5 text-xs text-status-rose-fg"
        >
          {errorMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Input
          label="Email"
          type="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="username"
        />
        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Your password"
          autoComplete="current-password"
          rightSlot={
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
              className="rounded p-1 text-text-muted hover:text-text"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
          Sign in
        </Button>
      </form>
    </AuthFrame>
  );
}
