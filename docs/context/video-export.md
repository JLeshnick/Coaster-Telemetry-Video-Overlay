# Video Export

How the "burn the HUD into the video" feature works, its limitations, and the
in-flight rewrite. Entry point: `src/hooks/useVideoExport.ts` (~950 lines), consumed
only by `src/components/config/ExportPanel.tsx`.

## Current implementation (real-time capture)

1. `ExportPanel` calls `useVideoExport({ videoRef, syncOffset })`. **`syncOffset` must
   be the live value** from `usePlaybackStore` — passing `0` misaligns the overlay by
   exactly the tuned offset (this was a bug; fixed in Phase 1).
2. `startExport(fps)`:
   - If `showSaveFilePicker` exists (Chromium), prompt for a save location and stream
     `MediaRecorder` chunks straight to disk via `FileSystemWritableFileStream`.
     Otherwise buffer chunks in memory → `Blob` → object URL for download.
   - Create an offscreen `<canvas>` sized to the video's native resolution (docked) or
     `canvasWidth`×`canvasHeight` (freeform/grid).
   - `canvas.captureStream(fps)` → `MediaRecorder` (`video/webm;codecs=vp9` if
     supported, else `video/webm`; hardcoded 12 Mbps).
   - Seek the real `<video>` to `trimStart`, `play()`, and run a `requestAnimationFrame`
     loop that per frame: draws the video frame, computes
     `telemetryTime = video.currentTime - syncOffset`, gets the frame via `getFrame()`,
     and calls `drawHUD(...)`.
   - Loop ends at `trimEnd` / `video.ended` / abort → `recorder.stop()` → finalize.
3. `drawHUD` + ~8 standalone `draw*` functions reimplement **every HUD widget a second
   time in raw Canvas 2D**, parallel to the React components in `src/components/overlay/`.

### Known limitations (why Phase 2 rewrites this)
- **Real-time**: export takes as long as the ride plays; tab backgrounding throttles RAF
  and corrupts timing (hence the "don't switch tabs" warning).
- **FPS is a hint**: `captureStream(fps)` and RAF are decoupled — "30 FPS" isn't a true
  frame step.
- **Silent**: no audio track is attached.
- **WebM/VP9 only**: no MP4/H.264, so exports don't play natively in QuickTime/Safari/iOS
  or import cleanly into many editors (source footage is `.MOV`).
- **Chromium-centric**: `MediaRecorder` + `captureStream` + File System Access are
  Chromium-first; the in-memory Blob fallback can OOM on long rides.
- **Duplication / drift**: ~760 lines duplicate the DOM widgets; `drawPlotOverlay`
  hardcodes `['speed','gForce','altitude']` instead of the widget's `plotMetrics`.

## Phase 1 fixes already applied
- Export uses the real `syncOffset` (was hardcoded `0`).
- Object URLs are revoked before each export and on unmount (`downloadUrlRef` +
  cleanup effect) — no more blob-URL leak on "Export Again".

## Phase 2 target (see IMPLEMENTATION_PLAN.md)
- **2a**: extract one shared canvas renderer `src/lib/hud-render.ts` used by both a
  live preview and the exporter; fix the hardcoded plot metrics.
- **2b**: deterministic frame-stepping (`video.currentTime = trimStart + n/fps`, await
  `seeked` / `requestVideoFrameCallback`) — fast, frame-accurate, background-safe.
- **2c**: audio + MP4/H.264 via `@ffmpeg/ffmpeg`; quality selector; streamed writes;
  browser feature-detection.

## Trim
`usePlaybackStore` holds `trimStart`/`trimEnd` (`trimEnd === 0` means "end of video").
Export honors the trim range for both the seek start and the loop end.
