import { useState, useEffect } from 'react';
import { Save, Trash2, RotateCcw } from 'lucide-react';
import { useHUDStore } from '@/stores/useHUDStore';
import { Button } from '@/components/ui/button';
import { METRICS } from '@/lib/constants';

interface ThemePreset {
  id: string;
  name: string;
  color: string;      // Accent color
  fontColor: string;  // Font color
  bgColor: string;    // Background color hex
  opacity: number;    // Background opacity
}

const PRESET_THEMES: ThemePreset[] = [
  {
    id: 'glass-glow',
    name: 'Glass Glow',
    color: '#22d3ee',
    fontColor: '#ffffff',
    bgColor: '#0a0a14',
    opacity: 0.88
  },
  {
    id: 'solid-stealth',
    name: 'Solid Stealth',
    color: '#38bdf8',
    fontColor: '#f8fafc',
    bgColor: '#0f172a',
    opacity: 1.0
  },
  {
    id: 'neon-racing',
    name: 'Neon Racing',
    color: '#a3e635',
    fontColor: '#ffffff',
    bgColor: '#1e293b',
    opacity: 0.90
  },
  {
    id: 'cyber-punk',
    name: 'Cyber Punk',
    color: '#f43f5e',
    fontColor: '#00ffff',
    bgColor: '#1e1b4b',
    opacity: 0.95
  },
  {
    id: 'midnight-blue',
    name: 'Midnight Blue',
    color: '#3b82f6',
    fontColor: '#f1f5f9',
    bgColor: '#090d16',
    opacity: 0.80
  },
  {
    id: 'clean-light',
    name: 'Clean Light',
    color: '#0284c7',
    fontColor: '#0f172a',
    bgColor: '#ffffff',
    opacity: 0.65
  }
];

export function WidgetThemePicker() {
  const { widgets, updateWidget } = useHUDStore();
  const [customThemes, setCustomThemes] = useState<ThemePreset[]>([]);
  const [newThemeName, setNewThemeName] = useState('');

  // Load custom themes from local storage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('coaster-custom-widget-themes');
      if (saved) {
        setCustomThemes(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Failed to load custom widget themes:', e);
    }
  }, []);

  const saveCustomTheme = () => {
    if (!newThemeName.trim()) return;
    
    // Use first widget colors or default as theme template
    const baseWidget = widgets[0] || { color: '#22d3ee', fontColor: '#ffffff', bgColor: '#0a0a14', opacity: 0.88 };
    
    const newTheme: ThemePreset = {
      id: `custom-${Date.now()}`,
      name: newThemeName.trim(),
      color: baseWidget.color || '#22d3ee',
      fontColor: baseWidget.fontColor || '#ffffff',
      bgColor: baseWidget.bgColor || '#0a0a14',
      opacity: baseWidget.opacity ?? 0.88
    };

    const updated = [...customThemes, newTheme];
    setCustomThemes(updated);
    localStorage.setItem('coaster-custom-widget-themes', JSON.stringify(updated));
    setNewThemeName('');
  };

  const deleteCustomTheme = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = customThemes.filter((t) => t.id !== id);
    setCustomThemes(updated);
    localStorage.setItem('coaster-custom-widget-themes', JSON.stringify(updated));
  };

  const applyTheme = (theme: ThemePreset) => {
    widgets.forEach((w) => {
      updateWidget(w.id, {
        color: theme.color,
        fontColor: theme.fontColor,
        bgColor: theme.bgColor,
        opacity: theme.opacity
      });
    });
  };

  const resetToClassicDefaults = () => {
    widgets.forEach((w) => {
      const def = METRICS[w.metric];
      updateWidget(w.id, {
        color: def?.defaultColor || '#22d3ee',
        fontColor: undefined,
        bgColor: undefined,
        opacity: undefined
      });
    });
  };

  return (
    <div className="space-y-3.5 border-t border-white/10 pt-4 text-left">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-white/40 uppercase tracking-wider">Widget Theme Presets</p>
        <button
          onClick={resetToClassicDefaults}
          className="text-xs text-[var(--t-primary)] hover:underline flex items-center gap-1 cursor-pointer font-medium"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Classic Defaults</span>
        </button>
      </div>
      
      {/* Preset Swatches */}
      <div className="grid grid-cols-2 gap-2">
        {PRESET_THEMES.map((theme) => (
          <button
            key={theme.id}
            onClick={() => applyTheme(theme)}
            className="flex items-center gap-2 p-2 rounded-lg bg-white/5 border border-white/10 hover:border-white/20 transition-all text-xs text-white font-medium hover:bg-white/10 text-left cursor-pointer"
          >
            <div className="flex gap-0.5 shrink-0">
              <div className="w-2.5 h-2.5 rounded-full border border-white/10" style={{ background: theme.color }} />
              <div className="w-2.5 h-2.5 rounded-full border border-white/10" style={{ background: theme.fontColor }} />
              <div className="w-2.5 h-2.5 rounded-full border border-white/10" style={{ background: theme.bgColor }} />
            </div>
            <span className="truncate">{theme.name}</span>
          </button>
        ))}
      </div>

      {/* Custom Saved Themes List */}
      {customThemes.length > 0 && (
        <div className="space-y-1.5 mt-2">
          <p className="text-[10px] text-white/40 uppercase tracking-wider">Custom Saved Themes</p>
          <div className="grid grid-cols-2 gap-2">
            {customThemes.map((theme) => (
              <div
                key={theme.id}
                role="button"
                tabIndex={0}
                onClick={() => applyTheme(theme)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); applyTheme(theme); } }}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/5 border border-white/10 hover:border-white/20 transition-all text-xs text-white font-medium hover:bg-white/10 text-left cursor-pointer group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex gap-0.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full border border-white/10" style={{ background: theme.color }} />
                    <div className="w-2.5 h-2.5 rounded-full border border-white/10" style={{ background: theme.bgColor }} />
                  </div>
                  <span className="truncate">{theme.name}</span>
                </div>
                <button
                  onClick={(e) => deleteCustomTheme(theme.id, e)}
                  className="text-white/30 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity animate-in fade-in"
                  title="Delete Custom Theme"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Save Theme Action */}
      <div className="flex gap-1.5 pt-1.5">
        <input
          type="text"
          placeholder="New theme name..."
          className="flex-1 h-8 bg-white/5 border border-white/20 rounded px-2.5 text-xs text-white placeholder:text-white/25 focus:outline-none focus:border-white/40"
          value={newThemeName}
          onChange={(e) => setNewThemeName(e.target.value)}
        />
        <Button
          size="sm"
          className="h-8 bg-white/10 hover:bg-white/20 text-white border border-white/20 flex gap-1 items-center px-2.5 font-medium cursor-pointer"
          onClick={saveCustomTheme}
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Theme</span>
        </Button>
      </div>
    </div>
  );
}
