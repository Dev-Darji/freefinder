import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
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
        description: 'Session saved securely via token + httpOnly cookie.',
      });
      onAuthenticated(session.user);
      void queryClient.invalidateQueries();
      onClose();
    } catch (err) {
      if (err instanceof NormalizedApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to reach backend authentication service.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sign in to Workspace API"
      description="Authenticate with your backend workspace credentials (WORKSPACE_ADMIN_EMAIL / WORKSPACE_ADMIN_PASSWORD in .env)."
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
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter workspace password"
          autoComplete="current-password"
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            leftIcon={<Lock className="h-4 w-4" />}
          >
            Sign in
          </Button>
        </div>
      </form>
    </Modal>
  );
}
