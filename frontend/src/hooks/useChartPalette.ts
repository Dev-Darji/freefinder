import { useMemo } from 'react';
import { getCssRgbColor } from '@/lib/formatters';
import { useAppUi } from './useAppUi';

export function useChartPalette() {
  const { theme } = useAppUi();

  return useMemo(
    () => ({
      primary: getCssRgbColor('--color-primary'),
      success: getCssRgbColor('--color-success'),
      warning: getCssRgbColor('--color-warning'),
      danger: getCssRgbColor('--color-danger'),
      info: getCssRgbColor('--color-info'),
      text: getCssRgbColor('--color-text'),
      textMuted: getCssRgbColor('--color-text-muted'),
      border: getCssRgbColor('--color-border'),
      surface: getCssRgbColor('--color-surface'),
      getVar: (cssVar: string) => getCssRgbColor(cssVar),
      themeKey: theme,
    }),
    [theme],
  );
}
