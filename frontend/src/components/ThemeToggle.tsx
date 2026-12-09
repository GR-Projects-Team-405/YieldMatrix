import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/theme';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { dark, toggleTheme } = useTheme();
  return <button className={`ym-theme-toggle ${className}`} type="button" aria-label="Dark mode" aria-pressed={dark}
    title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>
    {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
  </button>;
}
