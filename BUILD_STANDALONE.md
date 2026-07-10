# Building the Standalone Desktop App

Coaster HUD Studio can run two ways. The **packaged desktop app** is the true standalone
experience: a native window that loads its UI from files on disk — **no dev server, nothing
listening on any port, nothing openable in a browser**. The browser-reachable page you may have
seen only exists in *dev* mode (`npm run dev` starts a Vite server on port 3000 that both Electron
and a browser can reach). To have "only the app," use the packaged build below and don't run `dev`.

> Note: Electron renders web tech (HTML/CSS/JS) inside a native window — that's unavoidable and is
> how all Electron apps work. What the standalone build removes is the *server* and the
> *browser-accessible URL*, not the rendering engine.

---

## How the app chooses what to load

`src/main-electron.cjs`:
- **Not packaged** (`npm run dev`) → `mainWindow.loadURL('http://localhost:3000')` (Vite dev server).
- **Packaged** (`npm run build:electron`) → `mainWindow.loadFile('../dist/index.html')` — served from
  disk, no network, no port.

So the packaged app is already fully standalone. Nothing in the code needs to change.

---

## Prerequisite (currently blocking)

`npm install` fails with `E401` because `~/.npmrc` points at Blue Origin Artifactory with an expired
token, and `node_modules` is missing the build-critical packages: **`electron`,
`electron-builder`, `@ffmpeg/core`, `@ffmpeg/core-mt`, `ffmpeg-static`**.

Restore the toolchain first:

```sh
npm login            # authenticate against Artifactory (fixes the E401)
npm install          # also runs postinstall → copies the native ffmpeg binary into ffmpeg_bin/
```

Verify the previously-missing packages now exist:

```sh
ls node_modules/electron node_modules/electron-builder node_modules/@ffmpeg/core node_modules/ffmpeg-static
```

---

## Build the installer

```sh
npm run build:electron
```

This runs `tsc && npm run build && electron-builder`:
1. `tsc` — type-checks (must be clean; see "Gotchas" if it errors on missing types).
2. `npm run build` — `copy-ffmpeg` (copies the ffmpeg.wasm cores into `public/ffmpeg/`) then
   `vite build` → `dist/`.
3. `electron-builder` — packages `dist/` + Electron into installers under **`release/`**.

Targets (from `package.json` → `build`):
- **Windows** → NSIS installer (`.exe`) in `release/`.
- **macOS** → `.dmg` + `.zip` in `release/` (build on a Mac).

To get an **unpacked** app folder without making an installer (faster, good for a quick check):

```sh
npm run pack:electron        # → release/<platform>-unpacked/
```

Then launch the `.exe`/`.app` inside that folder directly.

---

## Run standalone during development (optional, no installer)

If you want the standalone window while iterating but **without** the browser-reachable dev server,
build once and point Electron at the built files:

```sh
npm run build
npx electron src/main-electron.cjs
```

Because `dist/` exists and you're not running Vite, Electron still uses `loadURL` (it only switches
to `loadFile` when `app.isPackaged`). For a truly server-less dev run you'd add a script that sets
`app.isPackaged`-equivalent behavior; the simplest reliable path is just `pack:electron` and running
the unpacked binary.

---

## Gotchas / follow-ups

- **App icon:** `package.json` `build.mac.icon` / `build.win.icon` point at `build/icon.png`, which
  does not exist. electron-builder will **warn and fall back to the default Electron icon** (the
  build still succeeds). To ship a custom icon, add `build/icon.png` (1024×1024 PNG recommended;
  electron-builder derives `.ico`/`.icns`).
- **`tsc` step:** `build:electron` type-checks first. If it errors only on missing type
  declarations (`@ffmpeg/*`, `vitest`, `@types/react-dom`), those resolve once `npm install`
  completes. If `@types/react-dom` is still missing afterward, add it as a dev dependency.
- **Auto-update:** the packaged app checks GitHub Releases on startup (`autoUpdater` in
  `main-electron.cjs`) and the release CI (`.github/workflows/release.yml`) publishes signed-off
  builds on `v*` tags. Publishing a new version = bump + tag + push (see `release-on-merge.yml`).
- **Code signing is disabled** (`CSC_IDENTITY_AUTO_DISCOVERY: false`), so local/CI builds are
  unsigned — Windows SmartScreen / macOS Gatekeeper will warn on first run.
