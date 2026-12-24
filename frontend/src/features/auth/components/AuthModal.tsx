import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AuthUser } from '@lead-finder/shared';
import { Button, Input, Modal, useToast } from '@/components/ui';
import { NormalizedApiError } from '@/lib/apiClient';
import { loginSession } from '../api/authApi';

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const session = await loginSession({ email, password });
      pushToast({
        variant: 'success',
        title: `Signed in as ${session.user.name}`,
      });
      onAuthenticated(session.user);
      void queryClient.invalidateQueries();
      onClose();
    } catch (err) {
      if (err instanceof NormalizedApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not reach the server. Check your internet and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sign in"
      description="Your session ended. Sign in again to continue."
      size="sm"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-status-rose-border bg-status-rose-bg p-3 text-xs text-status-rose-fg"
          >
            {errorMsg}
          </div>
        )}
        <Input
          label="Email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="username"
        />
        <Input
          label="Password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Your password"
          autoComplete="current-password"
        />
        <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Sign in
          </Button>
        </div>
      </form>
    </Modal>
  );
}
