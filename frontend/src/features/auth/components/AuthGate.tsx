import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { Button, Input, Skeleton, useToast } from '@/components/ui';
import { useAppUi } from '@/hooks/useAppUi';
import { NormalizedApiError } from '@/lib/apiClient';
import { useAuth } from '../authContext';

export function AuthGate({ children }: { children: ReactNode }) {
  const { status, connectionError, signIn, retrySessionCheck } = useAuth();
  const { theme, toggleTheme } = useAppUi();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    <div className="relative flex min-h-[100dvh] flex-col justify-between bg-canvas px-4 py-6 text-text pt-safe pb-safe sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <div>
            <span className="block text-sm font-semibold tracking-tight text-text">FreeFinder</span>
            <span className="block text-[11px] text-text-muted">Outreach Operations Console</span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-text-muted transition-colors duration-fast hover:bg-surface-subtle hover:text-text"
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto my-8 grid w-full max-w-5xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Human-reviewed outreach pipeline
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            Find local businesses missing websites and pitch with verified clarity.
          </h1>
          <p className="max-w-lg text-sm leading-relaxed text-text-muted">
            Discover businesses with Google Places, verify URLs and directory redirects, generate
            English, Hindi, or Gujarati proposals via Gemini AI, and send strictly after consent and
            manual approval.
          </p>

          <dl className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface px-3.5 py-3">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Verification
              </dt>
              <dd className="mt-1 text-sm font-semibold text-text">4-state HTTP audit</dd>
            </div>
            <div className="rounded-lg border border-border bg-surface px-3.5 py-3">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Studio AI
              </dt>
              <dd className="mt-1 text-sm font-semibold text-text">EN / HI / GU drafts</dd>
            </div>
            <div className="rounded-lg border border-border bg-surface px-3.5 py-3">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Compliance
              </dt>
              <dd className="mt-1 text-sm font-semibold text-text">Consent + STOP log</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-card sm:p-7">
            <div className="mb-5">
              <h2 className="text-lg font-semibold tracking-tight text-text">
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

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between border-t border-border pt-4 text-xs text-text-muted">
        <span>FreeFinder Workspace</span>
        <span>Official WhatsApp Cloud API • Zero automatic unsolicited sends</span>
      </footer>
    </div>
  );
}
