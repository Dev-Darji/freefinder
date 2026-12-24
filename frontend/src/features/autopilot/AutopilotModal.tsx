import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2, MapPin, Rocket } from 'lucide-react';
import { BUSINESS_CATEGORIES, MessageLanguageEnum, MessageToneEnum } from '@lead-finder/shared';
import type { AutopilotRequest, AutopilotResponse } from '@lead-finder/shared';
import { Button, Input, Modal, Select, Switch, useToast } from '@/components/ui';
import { useStudioDataset } from '@/features/studio/api/studioApi';
import { SUGGESTED_CITIES } from '@/lib/cities';
import { DailyRunCard } from './DailyRunCard';
import type { AutopilotRun } from './autopilotApi';

const FORM_ID = 'autopilot-form';
const CITY_LIST_ID = 'autopilot-cities';

function describeResult(result: AutopilotResponse): string {
  const skipped = [
    result.alreadyInLeads > 0 && `${result.alreadyInLeads} were already in your leads`,
    result.noPhone > 0 && `${result.noPhone} had no phone number`,
  ].filter(Boolean);
  const where = result.locations.length > 0 ? ` in ${result.locations.join(', ')}` : '';
  const base = `Checked ${result.found} businesses${where}; ${result.withoutWebsite} have no website detected.`;
  return skipped.length > 0 ? `${base} Skipped: ${skipped.join(', ')}.` : base;
}

export function AutopilotModal({
  open,
  onClose,
  run,
}: {
  open: boolean;
  onClose: () => void;
  run: AutopilotRun;
}) {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const { data: studio } = useStudioDataset();
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('All');
  const [target, setTarget] = useState('25');
  const [otherCities, setOtherCities] = useState(true);
  // Until picked here, follow the saved common message so a run does not replace it.
  const [pickedLanguage, setPickedLanguage] = useState<string | null>(null);
  const [pickedTone, setPickedTone] = useState<string | null>(null);
  const language = pickedLanguage ?? studio?.commonMessage?.language ?? 'English';
  const tone = pickedTone ?? studio?.commonMessage?.tone ?? 'Friendly';

  const settings: AutopilotRequest | null = city.trim()
    ? {
        city: city.trim(),
        category,
        target: Number(target),
        language: MessageLanguageEnum.parse(language),
        tone: MessageToneEnum.parse(tone),
        otherCities,
      }
    : null;

  const start = (e: FormEvent) => {
    e.preventDefault();
    if (!settings || run.isPending) return;
    void run
      .mutateAsync(settings)
      .then((result) =>
        pushToast({
          variant: result.messagesReady > 0 ? 'success' : 'info',
          title:
            result.messagesReady > 0
              ? `${result.messagesReady} messages are ready in Studio`
              : 'No new businesses to message',
        }),
      )
      .catch((err: unknown) =>
        pushToast({
          variant: 'error',
          title: 'Autopilot stopped',
          description: err instanceof Error ? err.message : 'Unexpected server error.',
        }),
      );
  };

  const result = run.data;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Autopilot"
      description="Finds businesses without a website, saves them as leads and prepares a message for each."
      footer={
        run.isPending ? (
          <Button variant="secondary" onClick={onClose}>
            Hide, keep running
          </Button>
        ) : result ? (
          <>
            <Button variant="secondary" onClick={() => run.reset()}>
              Run again
            </Button>
            <Button
              onClick={() => {
                onClose();
                run.reset();
                void navigate('/studio');
              }}
            >
              Open Studio
            </Button>
          </>
        ) : (
          <Button
            type="submit"
            form={FORM_ID}
            leftIcon={<Rocket className="h-4 w-4" />}
            disabled={!city.trim()}
            disabledReason="Enter a location first"
          >
            Start
          </Button>
        )
      }
    >
      {run.isPending ? (
        <div role="status" className="flex flex-col items-center gap-3 py-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm font-semibold text-text">Finding businesses in {city.trim()}...</p>
          <p className="max-w-sm text-xs text-text-muted">
            This can take a minute or two. You can close this window or the site; the messages will
            be waiting in Studio.
          </p>
        </div>
      ) : result ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2 className="h-9 w-9 text-primary" aria-hidden="true" />
          <p className="text-base font-bold text-text">
            {result.messagesReady > 0
              ? `${result.messagesReady} messages ready to send`
              : 'No new businesses this time'}
          </p>
          <p className="max-w-sm text-sm text-text-muted">{describeResult(result)}</p>
          {result.messagesReady === 0 && (
            <p className="max-w-sm text-xs text-text-muted">
              {result.exhausted
                ? 'Everything here was already searched. Try another location, or switch on other cities.'
                : 'Run again to continue from where this search stopped.'}
            </p>
          )}
        </div>
      ) : (
        <form id={FORM_ID} onSubmit={start} className="space-y-4">
          <Input
            label="Location"
            required
            autoFocus
            maxLength={120}
            list={CITY_LIST_ID}
            leftIcon={<MapPin className="h-4 w-4" />}
            placeholder="City or area, e.g. Adajan, Surat"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            helperText="Only this is required."
          />
          <datalist id={CITY_LIST_ID}>
            {SUGGESTED_CITIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Business type"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: 'All', label: 'All types' },
                ...BUSINESS_CATEGORIES.map((c) => ({ value: c.label, label: c.label })),
              ]}
            />
            <Select
              label="How many"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              options={['10', '25', '50'].map((n) => ({ value: n, label: `Up to ${n}` }))}
            />
            <Select
              label="Message language"
              value={language}
              onChange={(e) => setPickedLanguage(e.target.value)}
              options={MessageLanguageEnum.options.map((v) => ({ value: v, label: v }))}
            />
            <Select
              label="Tone"
              value={tone}
              onChange={(e) => setPickedTone(e.target.value)}
              options={MessageToneEnum.options.map((v) => ({ value: v, label: v }))}
            />
          </div>
          <Switch
            checked={otherCities}
            onChange={setOtherCities}
            label="Continue in other big cities"
            description="Only after this location has nothing new left."
          />
          <DailyRunCard settings={settings} />
          <p className="text-xs text-text-muted">
            Nothing is sent on its own. You press send for each business in Studio.
          </p>
        </form>
      )}
    </Modal>
  );
}
