import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Info,
  Mail,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CampaignStatusValues,
  EligibilityValues,
  LeadStatusValues,
  WebsiteStatusValues,
} from '@lead-finder/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Drawer,
  Dropdown,
  EmptyState,
  ErrorState,
  FilterBar,
  Input,
  Modal,
  MultiSelect,
  Pagination,
  Select,
  Skeleton,
  Slider,
  StatCard,
  StatusPill,
  Stepper,
  Switch,
  Tabs,
  Textarea,
  Tooltip,
  WhatsAppPreview,
  useToast,
} from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { PageHeader } from '@/components/shared/PageHeader';

interface PreviewRow {
  id: string;
  name: string;
  city: string;
  status: 'New' | 'Verified' | 'Interested';
}

const PREVIEW_ROWS: readonly PreviewRow[] = [
  { id: '1', name: 'Royal Spice Restaurant', city: 'Surat', status: 'Interested' },
  { id: '2', name: 'Pulse Fit Studio', city: 'Surat', status: 'Verified' },
  { id: '3', name: 'KalaVastu Interior Studio', city: 'Ahmedabad', status: 'New' },
];

export function ComponentsPreviewPage() {
  const { pushToast } = useToast();
  const [inputValue, setInputValue] = useState('');
  const [selectValue, setSelectValue] = useState('English');
  const [multiValue, setMultiValue] = useState<string[]>(['restaurants', 'cafes']);
  const [radiusKm, setRadiusKm] = useState(10);
  const [checked, setChecked] = useState(true);
  const [switched, setSwitched] = useState(true);
  const [notes, setNotes] = useState('Sample proposal note with *bold* emphasis.');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [stepIdx, setStepIdx] = useState(2);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(() => new Set(['1']));
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState([
    { id: 'city', label: 'City', value: 'Surat' },
    { id: 'site', label: 'Website', value: 'No website detected' },
  ]);

  const columns: Array<DataTableColumn<PreviewRow>> = [
    {
      id: 'name',
      header: 'Business',
      accessor: (r) => r.name,
      sortable: true,
      cell: (r) => <span className="font-medium text-text">{r.name}</span>,
    },
    {
      id: 'city',
      header: 'City',
      accessor: (r) => r.city,
      sortable: true,
      cell: (r) => r.city,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <StatusPill kind="lead" status={r.status} />,
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Reusable Component Library"
        description="Design-system primitives built on semantic tokens for consistent web and mobile views."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Component Preview' }]}
        actions={
          <Link to="/">
            <Button variant="secondary" size="sm" leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}>
              Back to Workspace
            </Button>
          </Link>
        }
      />

      {/* Buttons */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Buttons</CardTitle>
            <CardDescription>
              Primary, secondary, ghost, danger, sizes, loading and disabled tooltip.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />}>
            Primary Action
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" />}>
            Danger
          </Button>
          <Button variant="primary" size="sm">
            Small
          </Button>
          <Button variant="primary" size="lg">
            Large
          </Button>
          <Button variant="primary" loading>
            Saving...
          </Button>
          <Button
            variant="secondary"
            disabled
            disabledReason="Connect WhatsApp API in Settings first"
          >
            Disabled with reason
          </Button>
        </CardContent>
      </Card>

      {/* Form Controls */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Form Controls</CardTitle>
            <CardDescription>
              40px default control height, accessible labels, and validation states.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Input
            label="City Search"
            placeholder="Type a city like Surat..."
            leftIcon={<Search className="h-4 w-4" />}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            helperText="Autocomplete matches Indian cities."
          />
          <Input
            label="Error State Input"
            defaultValue="invalid-email"
            leftIcon={<Mail className="h-4 w-4" />}
            error="Please enter a valid email address."
          />
          <Select
            label="Default Message Language"
            value={selectValue}
            onChange={(e) => setSelectValue(e.target.value)}
            options={[
              { value: 'English', label: 'English' },
              { value: 'Hindi', label: 'Hindi' },
              { value: 'Gujarati', label: 'Gujarati' },
            ]}
          />
          <MultiSelect
            label="Business Categories"
            value={multiValue}
            onChange={setMultiValue}
            options={[
              { value: 'restaurants', label: 'Restaurants' },
              { value: 'cafes', label: 'Cafes' },
              { value: 'gyms', label: 'Gyms' },
              { value: 'salons', label: 'Salons and spas' },
            ]}
          />
          <Slider
            label="Search Radius"
            min={1}
            max={25}
            unit="km"
            value={radiusKm}
            onChange={setRadiusKm}
          />
          <div className="space-y-4">
            <Checkbox
              checked={checked}
              onChange={setChecked}
              label="I confirm these contacts have valid opt-in consent"
              description="Required before launching any WhatsApp outreach."
            />
            <Switch
              checked={switched}
              onChange={setSwitched}
              label="Require manual approval"
              description="Messages never send automatically."
            />
          </div>
          <div className="md:col-span-2">
            <Textarea
              label="Proposal Text"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              showCharCount
              maxLength={400}
            />
          </div>
        </CardContent>
      </Card>

      {/* StatCard & Skeletons */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Businesses Discovered"
          value={486}
          trend={{ value: '+14%', positive: true }}
          helperText="vs last 30 days"
          icon={<Compass className="h-5 w-5" />}
        />
        <StatCard
          label="Interested Leads"
          value={19}
          trend={{ value: '+4', positive: true }}
          helperText="awaiting proposal call"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Loading Stat Placeholder"
          value={null}
          loading
          icon={<Sparkles className="h-5 w-5" />}
        />
      </div>

      {/* Status Pills */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Shared Status Mapping (Section 3.5)</CardTitle>
            <CardDescription>
              Consistent status badges with icons and descriptive tooltips.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
              Lead Status
            </p>
            <div className="flex flex-wrap gap-2">
              {LeadStatusValues.map((status) => (
                <StatusPill key={status} kind="lead" status={status} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
              Website Status (hover for tooltip)
            </p>
            <div className="flex flex-wrap gap-2">
              {WebsiteStatusValues.map((status) => (
                <StatusPill key={status} kind="website" status={status} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
              Outreach Eligibility
            </p>
            <div className="flex flex-wrap gap-2">
              {EligibilityValues.map((status) => (
                <StatusPill key={status} kind="eligibility" status={status} />
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
              Campaign Status
            </p>
            <div className="flex flex-wrap gap-2">
              {CampaignStatusValues.map((status) => (
                <StatusPill key={status} kind="campaign" status={status} />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Overlays, Toast, Tabs, Dropdown, Tooltip */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Overlays, Navigation & Notifications</CardTitle>
            <CardDescription>
              Modal, ConfirmDialog, Drawer, Toast, Tabs, Dropdown, Tooltip, and Stepper.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={() => setModalOpen(true)}>
              Open Modal
            </Button>
            <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
              Open Lead Drawer
            </Button>
            <Button variant="danger" onClick={() => setConfirmOpen(true)}>
              Open ConfirmDialog
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                pushToast({
                  variant: 'success',
                  title: 'Lead saved',
                  description: 'Added Royal Spice Restaurant to your leads.',
                  actionLabel: 'Undo',
                  onAction: () => {
                    pushToast({ variant: 'info', title: 'Action undone' });
                  },
                })
              }
            >
              Trigger Success Toast
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                pushToast({
                  variant: 'error',
                  title: 'Gemini quota reached',
                  description: 'Switched automatically to approved templates.',
                })
              }
            >
              Trigger Error Toast
            </Button>
            <Dropdown
              trigger={<Button variant="secondary">Row Menu</Button>}
              items={[
                {
                  id: 'view',
                  label: 'Inspect evidence',
                  icon: <Info className="h-4 w-4" />,
                  onSelect: () => setDrawerOpen(true),
                },
                {
                  id: 'optout',
                  label: 'Mark opted out',
                  danger: true,
                  onSelect: () => setConfirmOpen(true),
                },
              ]}
            />
            <Tooltip content="Hover or focus to read policy details.">
              <span className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs text-text-muted">
                <Info className="h-3.5 w-3.5" /> Hover Tooltip
              </span>
            </Tooltip>
          </div>

          <Tabs
            activeId={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Overview', count: 12 },
              { id: 'evidence', label: 'Verification Evidence' },
              { id: 'history', label: 'Status History', count: 4 },
            ]}
          />

          <Stepper
            currentStepIndex={stepIdx}
            onStepClick={setStepIdx}
            steps={[
              { id: 'basics', title: 'Basics', description: 'Name & goal' },
              { id: 'leads', title: 'Select leads', description: 'Eligible filter' },
              { id: 'messages', title: 'Messages', description: 'Approve drafts' },
              { id: 'schedule', title: 'Schedule', description: 'Window & cap' },
              { id: 'confirm', title: 'Confirm', description: 'Consent check' },
            ]}
          />
        </CardContent>
      </Card>

      {/* FilterBar, DataTable, Pagination, WhatsAppPreview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <FilterBar
            filters={filters.map((f) => ({
              ...f,
              onRemove: () => setFilters((prev) => prev.filter((item) => item.id !== f.id)),
            }))}
            onClearAll={() => setFilters([])}
          />
          <DataTable
            rows={PREVIEW_ROWS}
            columns={columns}
            getRowId={(r) => r.id}
            selectable
            selectedIds={selectedRows}
            onSelectionChange={setSelectedRows}
          />
          <Pagination page={page} pageSize={10} totalItems={35} onPageChange={setPage} />
        </div>
        <div>
          <WhatsAppPreview
            businessName="Royal Spice Restaurant"
            message={`Hello *Royal Spice Restaurant*!\nWe build clean mobile websites with _digital menus_ and table enquiries.\n\nReply STOP to opt out.`}
          />
        </div>
      </div>

      {/* Empty, Error, Skeleton States */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <EmptyState
          title="No businesses found yet"
          description="Pick a city and business category to discover local businesses without an official website."
          actionLabel="Find businesses"
          onAction={() => pushToast({ variant: 'info', title: 'Opening Find Businesses...' })}
        />
        <ErrorState
          title="Could not load discovery results"
          message="The Google Places request timed out. No quota was billed for this failed call."
          technicalDetail="Error: ETIMEDOUT places.googleapis.com:443 after 5000ms"
          onRetry={() => pushToast({ variant: 'success', title: 'Retrying request...' })}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Skeleton Loaders</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Sample Modal Dialog"
        description="Press Esc or click outside to close."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => setModalOpen(false)}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-muted">
          Modals follow consistent spacing, accessible ARIA attributes, and keyboard escape
          dismissal.
        </p>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          pushToast({ variant: 'info', title: 'Confirmed destructive action' });
        }}
        title="Cancel campaign?"
        description="This stops all pending scheduled deliveries immediately. Type the campaign name to confirm."
        confirmLabel="Cancel campaign"
        requireConfirmText="Surat Restaurants Q4"
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Royal Spice Restaurant"
        subtitle="Restaurants • Surat, Gujarat"
      >
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            <StatusPill kind="website" status="NO_WEBSITE_DETECTED" />
            <StatusPill kind="eligibility" status="ELIGIBLE" />
          </div>
          <p className="text-text-muted">
            Evidence: Instagram profile detected on listing and excluded by official-website policy.
          </p>
        </div>
      </Drawer>
    </div>
  );
}
