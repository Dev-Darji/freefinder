import { Input, Select } from '@/components/ui';
import { DATE_PRESETS, isDayValue, todayValue } from '@/lib/dateFilter';
import type { DateFilterValue } from '@/lib/dateFilter';

/** Preset ranges plus a single day, for "when was this lead found". */
export function DateFilter({
  value,
  onChange,
  label,
}: {
  value: DateFilterValue;
  onChange: (value: DateFilterValue) => void;
  label?: string;
}) {
  const pickedDay = isDayValue(value);
  return (
    <div className="space-y-2">
      <Select
        label={label}
        aria-label="Date found"
        value={pickedDay ? 'day' : value}
        onChange={(e) => onChange(e.target.value === 'day' ? todayValue() : e.target.value)}
        options={[...DATE_PRESETS, { value: 'day', label: 'Pick a date' }]}
      />
      {pickedDay && (
        <Input
          type="date"
          aria-label="Date"
          max={todayValue()}
          value={value}
          onChange={(e) => {
            if (isDayValue(e.target.value)) onChange(e.target.value);
          }}
        />
      )}
    </div>
  );
}
