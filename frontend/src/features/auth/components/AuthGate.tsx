import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Globe2,
  Languages,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { BrandLogo, BrandMark } from '@/components/shared/BrandMark';
import { Button, Input, Skeleton, useToast } from '@/components/ui';
import { useAppUi } from '@/hooks/useAppUi';
import { NormalizedApiError } from '@/lib/apiClient';
import { dismissSplash } from '@/lib/splash';
import { useAuth } from '../authContext';

const HIGHLIGHTS = [
  { icon: Globe2, label: 'Verification', value: '4-state website check' },
  { icon: Languages, label: 'Studio AI', value: 'EN / HI / GU drafts' },
  { icon: ShieldCheck, label: 'Compliance', value: 'Consent + STOP log' },
] as const;

export function AuthGate({ children }: { children: ReactNode }) {
  const { status, connectionError, signIn, retrySessionCheck } = useAuth();
  const { theme, toggleTheme } = useAppUi();
  const { pushToast } = useToast();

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
    return <>{children}</>;
  }

  if (status === 'checking') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-surface p-6 shadow-card">
          <div className="flex items-center gap-3">
            <BrandMark />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-40" />
            </div>
          </div>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const signedInUser = await signIn({ email, password });
      pushToast({
        variant: 'success',
        title: `Welcome back, ${signedInUser.name}`,
      });
    } catch (err) {
      if (err instanceof NormalizedApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          'Could not reach the backend server. Ensure npm run dev:backend and MongoDB are running.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col justify-between overflow-hidden bg-canvas px-4 py-6 text-text pt-safe pb-safe sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-dot-grid [mask-image:radial-gradient(60rem_30rem_at_30%_20%,black,transparent_75%)]"
      />
      <div className="relative mx-auto flex w-full max-w-5xl items-center justify-between">
        <BrandLogo tagline="Business discovery for freelancers" markClassName="h-9 w-9" />

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-text-muted shadow-card transition-all duration-fast hover:-translate-y-px hover:text-text"
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>

      <div className="relative mx-auto my-10 grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="space-y-6 animate-rise-in lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-status-indigo-border bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Human-reviewed outreach pipeline
          </div>
          <h1 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-text sm:text-[40px]">
            Find local businesses <span className="text-gradient">missing a website</span> and pitch
            them with confidence.
          </h1>
          <p className="max-w-lg text-[15px] leading-relaxed text-text-muted">
            Discover businesses by city and category, verify whether they really have a website,
            draft English, Hindi or Gujarati proposals with Gemini AI, and send only after your own
            review.
          </p>

          <dl className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            {HIGHLIGHTS.map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="rounded-xl border border-border bg-surface/80 px-3.5 py-3 shadow-card backdrop-blur"
              >
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                  <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {label}
                </dt>
                <dd className="mt-1 text-sm font-semibold text-text">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="animate-rise-in [animation-delay:90ms] lg:col-span-6">
          <div className="gradient-ring mx-auto w-full max-w-md rounded-2xl bg-surface p-6 shadow-popover sm:p-8">
            <div className="mb-6">
              <BrandMark className="mb-4 h-10 w-10" />
              <h2 className="text-xl font-bold tracking-tight text-text">
                Sign in to your workspace
              </h2>
              <p className="mt-1 text-xs text-text-muted">
                Use the credentials configured under{' '}
                <code className="rounded bg-surface-subtle px-1 py-0.5 text-[11px] text-text">
                  WORKSPACE_ADMIN_EMAIL
                </code>{' '}
                in your root{' '}
                <code className="rounded bg-surface-subtle px-1 py-0.5 text-[11px] text-text">
                  .env
                </code>
                .
              </p>
            </div>

            {connectionError && (
              <div
                role="alert"
                className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-status-amber-border bg-status-amber-bg p-3 text-xs text-status-amber-fg"
              >
                <div className="flex items-start gap-2">
                  <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Backend server unreachable</p>
                    <p className="mt-0.5 opacity-90">{connectionError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void retrySessionCheck()}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 font-medium hover:bg-surface/40"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-status-rose-border bg-status-rose-bg p-3 text-xs text-status-rose-fg"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <Input
                label="Workspace email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
                autoComplete="username"
              />
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter workspace password"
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
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                loading={submitting}
                leftIcon={<Lock className="h-4 w-4" />}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Sign in to Workspace
              </Button>
            </form>

            <div className="mt-5 border-t border-border pt-4 text-[11px] text-text-muted">
              Need API setup instructions? See{' '}
              <code className="rounded bg-surface-subtle px-1 py-0.5 text-text">
                docs/API_KEYS_SETUP_GUIDE.md
              </code>{' '}
              for Gemini, Places, WhatsApp, and MongoDB steps.
            </div>
          </div>
        </div>
      </div>

      <footer className="relative mx-auto flex w-full max-w-5xl flex-col gap-1 border-t border-border pt-4 text-xs text-text-muted sm:flex-row sm:items-center sm:justify-between">
        <span>FreeFinder Workspace</span>
        <span>Official WhatsApp Cloud API • Zero automatic unsolicited sends</span>
      </footer>
    </div>
  );
}
