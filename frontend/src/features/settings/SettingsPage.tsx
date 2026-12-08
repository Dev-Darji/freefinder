import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Circle,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { MessageLanguageEnum, MessageToneEnum } from '@lead-finder/shared';
import type { AppSettings, IntegrationConfigItem } from '@lead-finder/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  Select,
  Skeleton,
  StatusPill,
  Switch,
  Tabs,
  useToast,
} from '@/components/ui';
import { AuthModal } from '@/features/auth/components/AuthModal';
import { PageHeader } from '@/components/shared/PageHeader';
import { NormalizedApiError } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/formatters';
import { useAppUi } from '@/hooks/useAppUi';
import { useStudioDataset } from '@/features/studio/api/studioApi';
import { platform } from '@/platform';
import { useAppSettings, useSettingsMutations } from './api/settingsApi';

export function SettingsPage() {
  const { pushToast } = useToast();
  const { viewState, setViewState } = useAppUi();
  const { data, isLoading, isError, error: queryError, refetch } = useAppSettings();
  const studioQuery = useStudioDataset();
  const { updateSettings: saveSettingsMutation, testConnection } = useSettingsMutations();

  const [activeTab, setActiveTab] = useState('integrations');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  // Write-only API key inputs (never populated with saved secret values)
  const [secretDrafts, setSecretDrafts] = useState<Record<string, string>>({
    gemini: '',
    places: '',
    whatsapp: '',
    whatsappAppSecret: '',
    whatsappVerifyToken: '',
  });
  const [revealedFields, setRevealedFields] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<
    Record<string, { status: string; message: string }>
  >({});

  const toggleReveal = (key: string) => {
    setRevealedFields((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (data) {
      setSettings(data);
    }
  }, [data]);

  useEffect(() => {
    return platform.dom.registerBeforeUnload(() => dirty);
  }, [dirty]);

  const updateLocalSettings = (updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  };

  const handleTestConnection = async (item: IntegrationConfigItem) => {
    setTestingProvider(item.provider);
    try {
      const result = await testConnection.mutateAsync(item.provider);
      setTestResults((prev) => ({
        ...prev,
        [item.provider]: { status: result.status, message: result.message },
      }));
      pushToast({
        variant: result.status === 'connected' ? 'success' : 'error',
        title: `${item.label} check`,
        description: result.message,
      });
    } catch (err) {
      if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') {
        setAuthOpen(true);
      }
      const message = err instanceof Error ? err.message : 'Unable to check provider status.';
      setTestResults((prev) => ({
        ...prev,
        [item.provider]: { status: 'error', message },
      }));
      pushToast({
        variant: 'error',
        title: `Test failed for ${item.label}`,
        description: message,
      });
    } finally {
      setTestingProvider(null);
    }
  };

  const handleSaveAll = async () => {
    if (!settings) return;
    try {
      const updated = await saveSettingsMutation.mutateAsync({
        messaging: settings.messaging,
        campaignPreferences: settings.campaignPreferences,
        account: settings.account,
        whatsappConfig: {
          phoneNumberId: settings.whatsappChecklist.phoneNumberId,
          businessAccountId: settings.whatsappChecklist.businessAccountId,
          webhookUrl: settings.whatsappChecklist.webhookUrl,
        },
        secrets: {
          geminiApiKey: secretDrafts.gemini?.trim() || undefined,
          placesApiKey: secretDrafts.places?.trim() || undefined,
          whatsappAccessToken: secretDrafts.whatsapp?.trim() || undefined,
          whatsappAppSecret: secretDrafts.whatsappAppSecret?.trim() || undefined,
          whatsappVerifyToken: secretDrafts.whatsappVerifyToken?.trim() || undefined,
        },
      });
      setSettings(updated);
      setDirty(false);
      setSecretDrafts({
        gemini: '',
        places: '',
        whatsapp: '',
        whatsappAppSecret: '',
        whatsappVerifyToken: '',
      });
      setRevealedFields({});
      pushToast({
        variant: 'success',
        title: 'Settings saved securely',
        description: 'Credentials are encrypted with AES-256-GCM and never returned in full.',
      });
    } catch (err) {
      if (err instanceof NormalizedApiError && err.code === 'UNAUTHORIZED') {
        setAuthOpen(true);
      }
      pushToast({
        variant: 'error',
        title: 'Could not save settings',
        description: err instanceof Error ? err.message : 'Unexpected server error.',
      });
    }
  };

  const loading = viewState === 'loading' || isLoading;
  const isAuthError =
    queryError instanceof NormalizedApiError &&
    (queryError.code === 'UNAUTHORIZED' || queryError.code === 'SESSION_EXPIRED');
  const error = viewState === 'error' || isError;
  const empty = viewState === 'empty';
  const templates = studioQuery.data?.templates ?? [];

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="Settings"
        description="Configure encrypted integrations, official WhatsApp Cloud setup, messaging defaults, and account details."
        actions={
          isAuthError ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Lock className="h-3.5 w-3.5" />}
              onClick={() => setAuthOpen(true)}
            >
              Sign in
            </Button>
          ) : undefined
        }
      />

      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'integrations', label: 'Integrations' },
          { id: 'messaging', label: 'Messaging' },
          { id: 'templates', label: 'Templates', count: templates.length },
          { id: 'campaigns', label: 'Campaign preferences' },
          { id: 'account', label: 'Account' },
        ]}
      />

      {error ? (
        <ErrorState
          title={isAuthError ? 'Sign in to manage settings' : 'Could not load settings'}
          message={
            isAuthError
              ? 'Authenticate with your workspace credentials to manage API integrations.'
              : 'Unable to read workspace configuration.'
          }
          technicalDetail={
            queryError instanceof Error ? queryError.message : 'GET /api/settings failed'
          }
          onRetry={() => {
            setViewState('normal');
            if (isAuthError) setAuthOpen(true);
            else void refetch();
          }}
        />
      ) : loading || !settings ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : empty ? (
        <EmptyState
          title="Workspace not configured yet"
          description="Connect your Google Places, Gemini, and WhatsApp Cloud credentials to begin."
          actionLabel="Load workspace settings"
          onAction={() => setViewState('normal')}
        />
      ) : (
        <>
          {activeTab === 'integrations' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {settings.integrations.map((item) => {
                  const pct = Math.min(100, Math.round((item.quotaUsed / item.quotaLimit) * 100));
                  const liveCheck = testResults[item.provider];
                  const isRevealed = Boolean(revealedFields[item.provider]);
                  return (
                    <Card
                      key={item.provider}
                      className="flex flex-col justify-between p-5 space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-semibold text-text">{item.label}</h3>
                            <p className="mt-0.5 text-xs text-text-muted">{item.description}</p>
                          </div>
                          <StatusPill kind="integration" status={item.status} />
                        </div>

                        {liveCheck ? (
                          <p
                            className={cn(
                              'rounded-lg border p-2.5 text-xs',
                              liveCheck.status === 'connected'
                                ? 'border-status-emerald-border bg-status-emerald-bg text-status-emerald-fg'
                                : 'border-status-rose-border bg-status-rose-bg text-status-rose-fg',
                            )}
                          >
                            {liveCheck.message}
                          </p>
                        ) : (
                          item.errorMessage && (
                            <p className="rounded-lg border border-status-amber-border bg-status-amber-bg p-2.5 text-xs text-status-amber-fg">
                              {item.errorMessage}
                            </p>
                          )
                        )}

                        <Input
                          type={isRevealed ? 'text' : 'password'}
                          label="Write-only API credential"
                          leftIcon={<KeyRound className="h-4 w-4" />}
                          rightSlot={
                            <button
                              type="button"
                              aria-label={isRevealed ? 'Hide key input' : 'Show key input'}
                              onClick={() => toggleReveal(item.provider)}
                              className="rounded p-1 text-text-muted hover:text-text"
                            >
                              {isRevealed ? (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          }
                          value={secretDrafts[item.provider] ?? ''}
                          onChange={(e) => {
                            setSecretDrafts((prev) => ({
                              ...prev,
                              [item.provider]: e.target.value,
                            }));
                            setDirty(true);
                          }}
                          placeholder={
                            item.maskedKeyLast4
                              ? `Saved key ending •••• ${item.maskedKeyLast4}`
                              : 'Paste new key to update'
                          }
                          helperText={
                            item.provider === 'gemini'
                              ? 'Get key from Google AI Studio (aistudio.google.com/apikey) — see docs/API_KEYS_SETUP_GUIDE.md'
                              : 'Keys are write-only, encrypted at rest, and never returned in full.'
                          }
                        />

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs text-text-muted tabular-nums">
                            <span>Monthly API usage</span>
                            <span>
                              {item.quotaUsed} / {item.quotaLimit} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                        <span className="text-[11px] text-text-muted">
                          {item.lastTestedAt
                            ? `Updated ${formatRelativeTime(item.lastTestedAt)}`
                            : 'Not configured'}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={testingProvider === item.provider}
                          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                          onClick={() => void handleTestConnection(item)}
                        >
                          Test connection
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-success" aria-hidden="true" />
                      Official WhatsApp Cloud API Setup Checklist
                    </CardTitle>
                    <CardDescription>
                      Complete every step before enabling live business-initiated outreach.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <ul className="space-y-3 text-sm">
                    {[
                      {
                        label: 'WhatsApp Business Account linked',
                        done: settings.whatsappChecklist.businessAccountConnected,
                      },
                      {
                        label: 'Phone Number ID configured',
                        done: settings.whatsappChecklist.phoneNumberIdConfigured,
                      },
                      {
                        label: 'System user access token valid',
                        done: settings.whatsappChecklist.accessTokenValid,
                      },
                      {
                        label: 'Webhook URL & verify token confirmed',
                        done: settings.whatsappChecklist.webhookVerified,
                      },
                      {
                        label: 'Approved Meta message templates synced',
                        done: settings.whatsappChecklist.approvedTemplatesSynced,
                      },
                    ].map((step) => (
                      <li key={step.label} className="flex items-center gap-2.5">
                        {step.done ? (
                          <CheckCircle2
                            className="h-4 w-4 text-success shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Circle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />
                        )}
                        <span
                          className={step.done ? 'text-text' : 'font-medium text-status-amber-fg'}
                        >
                          {step.label}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-3 rounded-xl border border-border bg-canvas p-4">
                    <Input
                      label="Webhook Callback URL"
                      readOnly
                      value={settings.whatsappChecklist.webhookUrl}
                      rightSlot={
                        <button
                          type="button"
                          aria-label="Copy webhook URL"
                          onClick={() => {
                            void platform.clipboard
                              .copyText(settings.whatsappChecklist.webhookUrl)
                              .then((copied) => {
                                pushToast({
                                  variant: copied ? 'success' : 'error',
                                  title: copied
                                    ? 'Webhook URL copied'
                                    : 'Unable to copy automatically',
                                });
                              });
                          }}
                          className="rounded p-1.5 text-text-muted hover:text-text"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      }
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Phone Number ID"
                        inputMode="numeric"
                        value={settings.whatsappChecklist.phoneNumberId}
                        onChange={(e) =>
                          updateLocalSettings((prev) => ({
                            ...prev,
                            whatsappChecklist: {
                              ...prev.whatsappChecklist,
                              phoneNumberId: e.target.value,
                            },
                          }))
                        }
                      />
                      <Input
                        label="Business Account ID"
                        inputMode="numeric"
                        value={settings.whatsappChecklist.businessAccountId}
                        onChange={(e) =>
                          updateLocalSettings((prev) => ({
                            ...prev,
                            whatsappChecklist: {
                              ...prev.whatsappChecklist,
                              businessAccountId: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Webhook Verify Token"
                        type={revealedFields.whatsappVerifyToken ? 'text' : 'password'}
                        value={secretDrafts.whatsappVerifyToken ?? ''}
                        onChange={(e) => {
                          setSecretDrafts((prev) => ({
                            ...prev,
                            whatsappVerifyToken: e.target.value,
                          }));
                          setDirty(true);
                        }}
                        rightSlot={
                          <button
                            type="button"
                            aria-label="Toggle verify token visibility"
                            onClick={() => toggleReveal('whatsappVerifyToken')}
                            className="rounded p-1 text-text-muted hover:text-text"
                          >
                            {revealedFields.whatsappVerifyToken ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        }
                        placeholder={
                          settings.whatsappChecklist.verifyTokenLast4
                            ? `Saved •••• ${settings.whatsappChecklist.verifyTokenLast4}`
                            : 'Enter random verify secret'
                        }
                      />
                      <Input
                        label="Meta App Secret (HMAC)"
                        type={revealedFields.whatsappAppSecret ? 'text' : 'password'}
                        value={secretDrafts.whatsappAppSecret ?? ''}
                        onChange={(e) => {
                          setSecretDrafts((prev) => ({
                            ...prev,
                            whatsappAppSecret: e.target.value,
                          }));
                          setDirty(true);
                        }}
                        rightSlot={
                          <button
                            type="button"
                            aria-label="Toggle app secret visibility"
                            onClick={() => toggleReveal('whatsappAppSecret')}
                            className="rounded p-1 text-text-muted hover:text-text"
                          >
                            {revealedFields.whatsappAppSecret ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        }
                        placeholder="Paste Meta App Secret"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === 'messaging' && (
            <Card className="max-w-2xl p-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Default language"
                  value={settings.messaging.defaultLanguage}
                  onChange={(e) => {
                    const parsed = MessageLanguageEnum.safeParse(e.target.value);
                    if (parsed.success) {
                      updateLocalSettings((prev) => ({
                        ...prev,
                        messaging: { ...prev.messaging, defaultLanguage: parsed.data },
                      }));
                    }
                  }}
                  options={[
                    { value: 'English', label: 'English' },
                    { value: 'Hindi', label: 'Hindi' },
                    { value: 'Gujarati', label: 'Gujarati' },
                  ]}
                />
                <Select
                  label="Default tone"
                  value={settings.messaging.defaultTone}
                  onChange={(e) => {
                    const parsed = MessageToneEnum.safeParse(e.target.value);
                    if (parsed.success) {
                      updateLocalSettings((prev) => ({
                        ...prev,
                        messaging: { ...prev.messaging, defaultTone: parsed.data },
                      }));
                    }
                  }}
                  options={[
                    { value: 'Friendly', label: 'Friendly' },
                    { value: 'Professional', label: 'Professional' },
                  ]}
                />
                <Input
                  label="Daily send cap"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500}
                  value={settings.messaging.dailySendCap}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      messaging: {
                        ...prev.messaging,
                        dailySendCap: Math.max(1, Number(e.target.value)),
                      },
                    }))
                  }
                />
                <Select
                  label="Timezone"
                  value={settings.messaging.timezone}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      messaging: { ...prev.messaging, timezone: e.target.value },
                    }))
                  }
                  options={[
                    { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' },
                    { value: 'UTC', label: 'UTC' },
                  ]}
                />
                <Input
                  label="Sending window start"
                  type="time"
                  value={settings.messaging.sendingWindowStart}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      messaging: { ...prev.messaging, sendingWindowStart: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Sending window end"
                  type="time"
                  value={settings.messaging.sendingWindowEnd}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      messaging: { ...prev.messaging, sendingWindowEnd: e.target.value },
                    }))
                  }
                />
              </div>
            </Card>
          )}

          {activeTab === 'templates' && (
            <Card className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-text">Saved Templates</h3>
                  <p className="text-xs text-text-muted">
                    Create, edit, or sync WhatsApp templates inside Message Studio.
                  </p>
                </div>
                <Link to="/studio">
                  <Button variant="primary" size="sm">
                    Manage in Message Studio
                  </Button>
                </Link>
              </div>
              {templates.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">
                  No custom templates saved yet. Create one in Message Studio.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-text">{tpl.name}</p>
                        <p className="text-xs text-text-muted">
                          {tpl.category} • {tpl.language} • {tpl.tone}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {tpl.isDefault && <Badge tone="indigo">Default</Badge>}
                        {tpl.whatsappTemplateApproved ? (
                          <Badge tone="emerald">Synced with Meta</Badge>
                        ) : (
                          <Badge tone="amber">Local only</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {activeTab === 'campaigns' && (
            <Card className="max-w-2xl p-6 space-y-5">
              <Switch
                checked={settings.campaignPreferences.requireManualApproval}
                onChange={(checked) =>
                  updateLocalSettings((prev) => ({
                    ...prev,
                    campaignPreferences: {
                      ...prev.campaignPreferences,
                      requireManualApproval: checked,
                    },
                  }))
                }
                label="Require manual approval for every message"
                description="Prevent any campaign from sending unapproved drafts."
              />
              <Switch
                checked={settings.campaignPreferences.pauseOnHighFailureRate}
                onChange={(checked) =>
                  updateLocalSettings((prev) => ({
                    ...prev,
                    campaignPreferences: {
                      ...prev.campaignPreferences,
                      pauseOnHighFailureRate: checked,
                    },
                  }))
                }
                label="Auto-pause campaign on high delivery failures"
                description="Protects your WhatsApp Business sender reputation."
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Failure pause threshold (%)"
                  type="number"
                  inputMode="numeric"
                  min={5}
                  max={50}
                  value={settings.campaignPreferences.failureThresholdPercent}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      campaignPreferences: {
                        ...prev.campaignPreferences,
                        failureThresholdPercent: Number(e.target.value),
                      },
                    }))
                  }
                />
                <Input
                  label="Exclude recently contacted (days)"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={settings.campaignPreferences.excludePreviouslyContactedDays}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      campaignPreferences: {
                        ...prev.campaignPreferences,
                        excludePreviouslyContactedDays: Number(e.target.value),
                      },
                    }))
                  }
                />
              </div>
            </Card>
          )}

          {activeTab === 'account' && (
            <Card className="max-w-2xl p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Full name"
                  value={settings.account.fullName}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      account: { ...prev.account, fullName: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Email"
                  type="email"
                  inputMode="email"
                  value={settings.account.email}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      account: { ...prev.account, email: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Agency / Brand name"
                  value={settings.account.businessBrandName}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      account: { ...prev.account, businessBrandName: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Workspace name"
                  value={settings.account.workspaceName}
                  onChange={(e) =>
                    updateLocalSettings((prev) => ({
                      ...prev,
                      account: { ...prev.account, workspaceName: e.target.value },
                    }))
                  }
                />
                <div className="sm:col-span-2">
                  <Input
                    label="Portfolio URL"
                    type="url"
                    inputMode="url"
                    value={settings.account.portfolioUrl}
                    onChange={(e) =>
                      updateLocalSettings((prev) => ({
                        ...prev,
                        account: { ...prev.account, portfolioUrl: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </Card>
          )}
        </>
      )}

      {dirty && (
        <div className="fixed bottom-16 md:bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface px-4 py-3 shadow-popover">
          <span className="text-sm font-medium text-text">You have unsaved changes</span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (data) setSettings(data);
                setSecretDrafts({
                  gemini: '',
                  places: '',
                  whatsapp: '',
                  whatsappAppSecret: '',
                  whatsappVerifyToken: '',
                });
                setDirty(false);
              }}
            >
              Discard
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={saveSettingsMutation.isPending}
              leftIcon={<Save className="h-4 w-4" />}
              onClick={() => void handleSaveAll()}
            >
              Save
            </Button>
          </div>
        </div>
      )}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={() => void refetch()}
      />
    </div>
  );
}
