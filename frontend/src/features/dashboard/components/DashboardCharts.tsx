import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSummary } from '@lead-finder/shared';
import { useChartPalette } from '@/hooks/useChartPalette';
import { LEAD_STATUS_MAP } from '@/lib/statusMap';

/**
 * Recharts is large; this module is lazy-loaded so the dashboard's numbers
 * render before the chart library finishes downloading.
 */

function useTooltipStyle() {
  const palette = useChartPalette();
  return {
    palette,
    contentStyle: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: '10px',
      color: palette.text,
      fontSize: '12px',
    },
  };
}

export function LeadFunnelChart({ data }: { data: DashboardSummary['funnel'] }) {
  const { palette, contentStyle } = useTooltipStyle();
  return (
    <div
      className="h-64 w-full"
      role="img"
      aria-label={`Lead funnel: ${data.map((d) => `${d.stage} ${d.count}`).join(', ')}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={palette.border} vertical={false} />
          <XAxis
            dataKey="stage"
            tick={{ fill: palette.textMuted, fontSize: 12 }}
            interval={0}
            tickLine={false}
          />
          <YAxis allowDecimals={false} tick={{ fill: palette.textMuted, fontSize: 12 }} />
          <RechartsTooltip contentStyle={contentStyle} cursor={{ fill: palette.border, opacity: 0.4 }} />
          <Bar
            dataKey="count"
            name="Leads"
            fill={palette.primary}
            radius={[6, 6, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LeadStatusDonut({ data }: { data: DashboardSummary['statusSummary'] }) {
  const { palette, contentStyle } = useTooltipStyle();
  return (
    <div className="h-56 w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="count"
            nameKey="status"
            innerRadius={52}
            outerRadius={82}
            paddingAngle={2}
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell key={entry.status} fill={palette.getVar(LEAD_STATUS_MAP[entry.status].chartCssVar)} />
            ))}
          </Pie>
          <RechartsTooltip contentStyle={contentStyle} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
