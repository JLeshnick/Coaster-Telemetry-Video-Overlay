import { create } from 'zustand';

export type ThemeId = 'dark' | 'light';

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  preview: string;
}

export const THEMES: Theme[] = [
  {
    id: 'dark',
    name: 'Dark Mode',
    description: 'Deep midnight theme',
    preview: '#080810',
  },
  {
    id: 'light',
    name: 'Light Mode',
    description: 'Clean high contrast theme',
    preview: '#f8fafc',
  },
];

interface ThemeState {
  themeId: ThemeId;
  accentColor: string;
  setTheme: (id: ThemeId) => void;
  setAccentColor: (accent: string) => void;
}

function applyTheme(id: ThemeId, accent: string) {
  document.documentElement.setAttribute('data-theme', id);
  document.documentElement.classList.toggle('dark', id === 'dark');
  
  // Set CSS variables on the document element
  const root = document.documentElement;
  root.style.setProperty('--t-primary', accent);
  root.style.setProperty('--t-process-bar', accent);
  root.style.setProperty('--t-slider-thumb', accent);
  
  const rgb = hexToRgb(accent);
  if (rgb) {
    root.style.setProperty('--t-glow', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`);
    root.style.setProperty('--t-btn-bg', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.15)`);
    root.style.setProperty('--t-btn-hover', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25)`);
    root.style.setProperty('--t-slider-track', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.3)`);
  }

  try { 
    localStorage.setItem('coaster-theme-mode', id); 
    localStorage.setItem('coaster-theme-accent', accent); 
  } catch { /* ignore */ }
}

function hexToRgb(hex: string) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : null;
}

function loadSavedThemeMode(): ThemeId {
  try {
    const saved = localStorage.getItem('coaster-theme-mode') as ThemeId | null;
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* ignore */ }
  return 'dark';
}

function loadSavedAccent(mode: ThemeId): string {
  try {
    const saved = localStorage.getItem('coaster-theme-accent');
    if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) return saved;
  } catch { /* ignore */ }
  return mode === 'light' ? '#0284c7' : '#22d3ee';
}

const initialMode = loadSavedThemeMode();
const initialAccent = loadSavedAccent(initialMode);
applyTheme(initialMode, initialAccent);

export const useThemeStore = create<ThemeState>((set) => ({
  themeId: initialMode,
  accentColor: initialAccent,
  setTheme: (id) => {
    set(() => {
      const defaultAccent = id === 'light' ? '#0284c7' : '#22d3ee';
      const savedAccent = localStorage.getItem('coaster-theme-accent') || defaultAccent;
      applyTheme(id, savedAccent);
      return { themeId: id, accentColor: savedAccent };
    });
  },
  setAccentColor: (accent) => {
    set((state) => {
      applyTheme(state.themeId, accent);
      return { accentColor: accent };
    });
  },
}));
