import { create } from 'zustand';

export type ThemeId = 'cyber' | 'neon' | 'racing' | 'ice' | 'void' | 'amber' | 'light' | 'synthwave' | 'dracula' | 'forest' | 'midnight';

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  preview: string; // hex for swatch
}

export const THEMES: Theme[] = [
  {
    id: 'cyber',
    name: 'Cyber',
    description: 'Cyan & purple on deep black',
    preview: '#22d3ee',
  },
  {
    id: 'neon',
    name: 'Neon',
    description: 'Lime green racing style',
    preview: '#a3e635',
  },
  {
    id: 'racing',
    name: 'Racing',
    description: 'Orange & red sports theme',
    preview: '#f97316',
  },
  {
    id: 'ice',
    name: 'Ice',
    description: 'Cool sky blue on dark navy',
    preview: '#38bdf8',
  },
  {
    id: 'void',
    name: 'Void',
    description: 'Minimal white on pure black',
    preview: '#e5e5e5',
  },
  {
    id: 'amber',
    name: 'Amber',
    description: 'Warm gold on dark brown',
    preview: '#fbbf24',
  },
  {
    id: 'light',
    name: 'Light',
    description: 'Clean light mode with blue accents',
    preview: '#0ea5e9',
  },
  {
    id: 'synthwave',
    name: 'Synthwave',
    description: 'Retro neon pink and violet',
    preview: '#ff007f',
  },
  {
    id: 'dracula',
    name: 'Dracula',
    description: 'Dracula purple, green and cyan',
    preview: '#bd93f9',
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'Emerald and lime forest colors',
    preview: '#10b981',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Deep royal blue on midnight black',
    preview: '#3b82f6',
  },
];

interface ThemeState {
  themeId: ThemeId;
  setTheme: (id: ThemeId) => void;
}

function applyTheme(id: ThemeId) {
  document.documentElement.setAttribute('data-theme', id);
  try { localStorage.setItem('coaster-theme', id); } catch { /* ignore */ }
}

function loadSavedTheme(): ThemeId {
  try {
    const saved = localStorage.getItem('coaster-theme') as ThemeId | null;
    if (saved && THEMES.find((t) => t.id === saved)) return saved;
  } catch { /* ignore */ }
  return 'cyber';
}

const initialTheme = loadSavedTheme();
applyTheme(initialTheme);

export const useThemeStore = create<ThemeState>((set) => ({
  themeId: initialTheme,
  setTheme: (id) => {
    applyTheme(id);
    set({ themeId: id });
  },
}));
