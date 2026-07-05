# Coaster HUD Studio — Future Roadmap & Improvement Plan

This roadmap outlines future improvements, features, performance optimizations, and code cleanup tasks for **Coaster HUD Studio**. It is organized into logical phases.

## Phase 1: High-Impact UI/UX Fixes & Code Cleanup (Short-Term)

Focuses on resolving immediate bugs, exposing hidden capabilities, cleaning up codebase anomalies, and improving settings modularity.

- [ ] **Task 1.1: Per-Widget Color Picker UI**
  - **Goal**: Expose widget color customization in the HUD Designer panel.
  - **Implementation**:
    - Modify [WidgetRow.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/config/WidgetRow.tsx) to render a color palette picker or standard HTML color input for each active widget row.
    - Hook it up to `updateWidget(widget.id, { color: newColor })` from `useHUDStore.ts`.
- [ ] **Task 1.2: Expose All Metrics for Telemetry Plot Widget**
  - **Goal**: Allow users to trace any telemetry metric in the Plot widget overlay, not just the hardcoded 6.
  - **Implementation**:
    - In [WidgetRow.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/config/WidgetRow.tsx), locate the checkboxes under the plot type widget.
    - Replace the hardcoded array `['speed', 'gForce', 'altitude', 'heartRate', 'leanAngle', 'lateralG']` with keys from `METRICS` in [constants.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/lib/constants.ts).
- [ ] **Task 1.3: Clean Up Unused Root-level Scripts & Debug Logs**
  - **Goal**: Clean up repository junk files and remove redundant debug output.
  - **Implementation**:
    - Remove unused scripts in the repository root: `extract.py`, `rewrite_export.js`, and `rewrite_panel.js`.
    - Strip debug logs from [useVideoExport.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/hooks/useVideoExport.ts) (specifically duplicate logging on lines 160–161 and console outputs on lines 162–184).
- [ ] **Task 1.4: Refactor SettingsModal to Smaller Sub-components**
  - **Goal**: Simplify [SettingsModal.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/config/SettingsModal.tsx) (currently >1100 lines).
  - **Implementation**:
    - Decompose into smaller sub-components inside `src/components/config/settings/` (e.g. `ProjectsTab.tsx`, `PathsTab.tsx`, `AppearanceTab.tsx`, `AppDiagnosticsTab.tsx`).
- [ ] **Task 1.5: Persist 3D Track View State & Refactor Direct DOM Queries**
  - **Goal**: Prevent resetting 3D Track Map coloring preference on step navigation, and use React refs instead of direct DOM selections.
  - **Implementation**:
    - Move `colorBy` state from [TrackControls.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/track/TrackControls.tsx) into a persistent store (e.g. `useProjectStore.ts` or `useUIStore.ts`).
    - Replace the direct `document.querySelector('video')` query in [TrackMap3D.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/track/TrackMap3D.tsx) (line 23) with the `videoRef` prop passed down from the parent layout.

---

## Phase 2: Core UX Enhancements & Smart Alignment (Medium-Term)

Focuses on workflow quality-of-life adjustments, layout safety nets, and smoother designer interactions.

- [ ] **Task 2.1: Undo/Redo State Stack for HUD Designer**
  - **Goal**: Add standard Undo/Redo capabilities for widget move/resize events.
  - **Implementation**:
    - Implement a history stack or use middleware (like `zundo`) in [useHUDStore.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/stores/useHUDStore.ts) to track changes to the `widgets` array.
    - Add keyboard shortcuts (`Cmd+Z` / `Cmd+Shift+Z`) in `useKeyboardShortcuts.ts` and undo/redo buttons in [Header.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/layout/Header.tsx).
- [ ] **Task 2.2: Widget Snapping & Alignment Guides**
  - **Goal**: Help users align widgets neatly on the canvas.
  - **Implementation**:
    - Update [useWidgetInteraction.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/hooks/useWidgetInteraction.ts) to calculate proximity to margins, center-lines, and other widgets' edges.
    - Render temporary vertical/horizontal alignment lines on the overlay canvas in [HUDLayer.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/overlay/HUDLayer.tsx) when dragging.
- [ ] **Task 2.3: Project Auto-save on Workflow Step Navigation**
  - **Goal**: Warding off accidental work loss when clicking away from Design or Sync panels.
  - **Implementation**:
    - Intercept step change function calls in `useUIStore.ts` or add an effect observer to auto-trigger `saveProject` when moving between wizard steps.
- [ ] **Task 2.4: Step Wizard Validation & Locked States**
  - **Goal**: Clearly direct users through the 5-step workflow.
  - **Implementation**:
    - Enhance [WizardSidebar.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/layout/WizardSidebar.tsx) to render checkmarks when requirements for previous steps are fulfilled.
    - Show tooltip explanations on disabled steps (e.g. "Import video and telemetry data first").

---

## Phase 3: Export Features, Diagnostics & Optimizations (Medium-Term)

Focuses on the video export step, background preparation, and advanced system metrics.

- [ ] **Task 3.1: Export Time and File Size Estimator**
  - **Goal**: Provide user feedback on resolution, bitrate, and time expectations before export begins.
  - **Implementation**:
    - Add a calculation helper in [ExportPanel.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/config/ExportPanel.tsx) using the current trim range duration, target framerate (FPS), and selected quality/CRF bitrate variables.
- [ ] **Task 3.2: Prefetch ffmpeg.wasm Binaries**
  - **Goal**: Preload the large ffmpeg.wasm files in the background before the user enters the Export step.
  - **Implementation**:
    - Once the telemetry processing worker finishes and `isReady` becomes true, initiate the ffmpeg.wasm prefetch in the background so it's ready when the user lands on the Export screen.
- [ ] **Task 3.3: Collapsible Sensor Diagnostics Panel**
  - **Goal**: Provide a details pane for power users to analyze raw sensor logs and complementary filter performance.
  - **Implementation**:
    - Create a new tab or collapsible panel in [SettingsModal.tsx](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/components/config/SettingsModal.tsx) displaying telemetry rates (Hz), row counts, and synchronization statistics.

---

## Phase 4: Advanced Features & Customization (Long-Term)

Focuses on complex new layouts, widget additions, and higher-fidelity simulation.

- [ ] **Task 4.1: Expand the HUD Widget Gallery**
  - **Goal**: Implement more dynamic visual widgets.
  - **Implementation**:
    - **Compass Rose**: Renders an analog orientation disk showing heading.
    - **G-Meter Cluster**: Consolidates lateral, longitudinal, and vertical Gs in a stacked bars widget.
    - **Ride Stats Card**: An end-of-ride summary panel (max speed, highest G-force, total elevation drop).
    - Update both the React component overlays in `src/components/overlay/` and the canvas engine in [hud-render.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/lib/hud-render.ts).
- [ ] **Task 4.2: Side-by-Side (Split-Screen) Layout Export Option**
  - **Goal**: Support layout structures where video is placed next to widgets (e.g. 1:1 or 9:16 layout boxes) rather than exclusively overlaid.
  - **Implementation**:
    - Expand canvas sizes in [useVideoExport.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/hooks/useVideoExport.ts).
    - Composite the video scaled down to one side, using the other side of the canvas for telemetry charts, 3D track, and layout widgets.
- [ ] **Task 4.3: Increase Telemetry Timeline Resolution (10Hz → 30Hz/60Hz)**
  - **Goal**: Eliminate visual stutter or latency in telemetry HUD markers during high-speed action.
  - **Implementation**:
    - Adjust `TIMELINE_HZ` in [constants.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/lib/constants.ts).
    - Update the interpolation logic in [interpolation.ts](file:///Users/jleshnick/Coaster-Telemetry-Video-Overlay/src/lib/interpolation.ts) to reconstruct the timeline array at a higher frequency to match standard video framerates.
- [ ] **Task 4.4: macOS CI Code Signing & Notarization**
  - **Goal**: Package standalone builds without security warnings.
  - **Implementation**:
    - Update `.github/workflows/release.yml` with Apple Developer environment variables (`APPLE_ID`, `APPLE_PASSWORD`, `API_KEY_ID`, etc.) and configure signing parameters in `package.json`'s electron-builder target.
