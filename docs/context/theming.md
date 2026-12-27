# Theming System

## How It Works

Themes are applied by setting a `data-theme` attribute on `<html>`. Each theme is a CSS selector that overrides a set of custom properties (`--t-*`). Components consume these variables via `style={{ color: 'var(--t-primary)' }}`.

## Available Themes

| ID | Name | Primary Color |
|----|------|--------------|
| `cyber` | Cyber (default) | `#22d3ee` cyan |
| `neon` | Neon | `#a3e635` lime |
| `racing` | Racing | `#f97316` orange |
| `ice` | Ice | `#38bdf8` sky blue |
| `void` | Void | `#e5e5e5` white |
| `amber` | Amber | `#fbbf24` amber |

## CSS Variables

Defined in `src/index.css` under `:root, [data-theme="cyber"]` (cyber is the default) and each `[data-theme="xxx"]` block:

```css
--t-bg              /* page background */
--t-bg-alt          /* slightly lighter bg for alternating panels */
--t-panel           /* glass panel background (rgba) */
--t-border          /* glass panel border (rgba) */
--t-primary         /* main accent color — gauges, buttons, highlights */
--t-secondary       /* secondary accent — folder icon, secondary buttons */
--t-tertiary        /* third accent — less-used elements */
--t-danger          /* red for errors/warnings */
--t-warn            /* orange/amber for cautions */
--t-glow            /* box-shadow glow color (rgba) */
--t-btn-bg          /* button background (rgba) */
--t-btn-hover       /* button hover background (rgba) */
--t-process-bar     /* loading/progress bar fill */
--t-slider-thumb    /* scrubber/slider thumb color */
--t-slider-track    /* slider filled track color */
--t-playhead        /* chart playhead line color */
```

## Theme Store (`src/stores/useThemeStore.ts`)

```typescript
export type ThemeId = 'cyber' | 'neon' | 'racing' | 'ice' | 'void' | 'amber';

// Applying a theme:
function applyTheme(id: ThemeId) {
  document.documentElement.setAttribute('data-theme', id);
  localStorage.setItem('coaster-theme', id);
}

// On store init, loads from localStorage before first render.
```

The store exports:
- `THEMES: Theme[]` — array of all theme metadata for UI rendering
- `useThemeStore` — `{ themeId, setTheme }`

## How to Use in Components

**Inline style (preferred — reliable)**:
```tsx
<div style={{ color: 'var(--t-primary)' }}>
<div style={{ background: 'var(--t-process-bar)' }}>
<div style={{ border: '1px solid var(--t-border)' }}>
```

**Tailwind classes with CSS vars (limited support)**:
```tsx
// These work in Tailwind v4 using CSS variable bridging:
className="bg-[var(--t-panel)]"
// But complex ones like hover variants may not work — use inline style for hover states
```

**CSS utility classes** (defined in `src/index.css` `@layer utilities`):
```tsx
className="glass"         // uses --t-panel + --t-border
className="glass-panel"   // lighter version
className="accent-glow"   // box-shadow using --t-glow
className="text-accent"   // --t-primary
className="text-accent-secondary"  // --t-secondary
className="bg-accent"     // --t-primary background
className="border-accent" // --t-primary border
```

## How to Add a New Theme

1. Add the ID to `ThemeId` type in `useThemeStore.ts`
2. Add a `Theme` object to the `THEMES` array with `id`, `name`, `description`, `preview` (hex swatch)
3. Add a `[data-theme="xxx"]` block in `src/index.css` with all `--t-*` variables defined

## Slider Theming

The shadcn Slider component uses internal `data-slot` attributes. The CSS in `src/index.css` targets these:

```css
[data-slot="slider-thumb"] {
  background-color: var(--t-slider-thumb) !important;
  border-color: var(--t-slider-thumb) !important;
}
[data-slot="slider-range"] {
  background-color: var(--t-slider-track) !important;
}
```

If a shadcn update changes these slot names, update the CSS selectors accordingly.

## What Is NOT Themed

- Text colors (`text-white`, `text-white/60`, etc.) — always white on dark bg
- Error states (`text-red-400`, `bg-red-400/10`) — always red regardless of theme
- Green success states (`text-green-400`) — fixed
- The HUD widget colors set per-widget in `useHUDStore` — these are user-configured independently of theme

## Notes

- Theme is set on `<html>` not `<body>` because Plotly and some popover portals render outside `<body>` but still inherit from `:root`
- CSS variables cascade normally, so nested `data-theme` attributes would override — but this app only ever sets one theme at a time
- The `body` background is set to `var(--t-bg)` in `@layer base`
