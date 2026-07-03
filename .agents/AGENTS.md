# Coaster HUD Studio - Agent Context

## Build & Run Locally
To run the app in development mode with hot-reload (both React and Electron):
`npm run dev:electron`

## Build for Production (Test Locally)
To test the packaged production app without deploying:
1. Run `npm run pack:electron` (This creates the unpacked app in the `release` folder).
2. For Mac, run the app from: `./release/mac-arm64/Coaster-HUD-Studio.app/Contents/MacOS/Coaster-HUD-Studio`

## Deploy to GitHub Releases
When ready to release a new version to the public:
1. Commit and push your changes to GitHub.
2. Draft a new release on GitHub, or configure a GitHub Actions workflow to run `electron-builder --publish always` when pushing a tag.
3. Users will be able to download the `.dmg` or `.exe` from the Releases page.

## File Artifacts
- The `release` and `dist` folders contain build artifacts and should NOT be committed to git. Ensure they are in `.gitignore`. (This is why you saw 276 files created—they are build outputs).

## known Issues & Debugging
- If a blank screen appears with WASM string contents (e.g., `Ktarget_features`), this is a known issue being actively investigated relating to Chromium's rendering of WASM modules in Electron.
