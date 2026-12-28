import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '../../context/ThemeContext';
import { Button } from './Button';

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  light: 'dark',
  dark: 'system',
  system: 'light',
};

const LABELS: Record<ThemePreference, string> = {
  light: 'Light theme (click for Dark)',
  dark: 'Dark theme (click for System)',
  system: 'System theme (click for Light)',
};

export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const Icon = preference === 'light' ? Sun : preference === 'dark' ? Moon : Monitor;

  return (
    <Button
      variant="icon"
      size="sm"
      onClick={() => setPreference(NEXT_THEME[preference])}
      title={LABELS[preference]}
      aria-label={LABELS[preference]}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}
