# Coaster HUD Studio — Development & Releases Guide

This guide explains how to test the application locally on your computer, how to save your changes to GitHub without releasing them, and how to deploy a new public release for macOS and Windows.

---

## 🛠️ Part 1: How to Test Your Changes Locally

Before sharing your code changes with others, you should test them on your machine to ensure everything works correctly.

### 1. Developer Mode (With Instant Updates)
This runs the application inside the native desktop app shell. Any edits you save in the code will immediately update in the open window (Hot Reloading).

**What you do:**
1. Open your terminal in the project directory.
2. Run this command:
   ```bash
   npm run dev
   ```
3. A desktop window will open. Test your features here.
4. Press `Ctrl + C` in the terminal when you want to stop it.

---

### 2. Browser-Only Mode
If you want to test or debug the frontend in a standard web browser (Chrome, Safari, etc.) instead of the desktop window.

**What you do:**
1. Run this command in the terminal:
   ```bash
   npm run dev:web
   ```
2. Open [http://localhost:3000](http://localhost:3000) in your web browser.
*Note: Any features requiring local desktop files (like native export dialogues) will automatically fall back to browser downloads in this mode.*

---

### 3. Test the Packaged Production App (Local Compile)
Use this to build the final executable app on your computer exactly as a user would run it. This verifies that packaging works before publishing it to GitHub.

**What you do:**
1. Run this command in the terminal:
   ```bash
   npm run pack:electron
   ```
2. **Where to find the built app:**
   - **On macOS:** Open the `release/mac/` folder. You will find a `Coaster-HUD-Studio.app` that you can double-click to run.
   - **On Windows:** Open the `release/win-unpacked/` folder. You will find a `Coaster-HUD-Studio.exe` that you can run.

---

## 💾 Part 2: How to Save Code to GitHub (WITHOUT Releasing)

When you are working on a new feature or bug fix and want to save it on GitHub, but are **not** ready to make it a public update for users.

### Developer Steps (What you do):
1. **Create a new branch** (keeps changes separate from the stable code):
   ```bash
   git checkout -b feature/my-new-improvement
   ```
2. **Stage your modified files:**
   ```bash
   git add .
   ```
3. **Commit your changes with a descriptive message:**
   ```bash
   git commit -m "Description of changes" -m "More details about what was updated..."
   ```
4. **Push the branch to GitHub:**
   ```bash
   git push -u origin feature/my-new-improvement
   ```
5. **Open a Pull Request:** Go to your repository on GitHub.com and open a Pull Request (PR) from your new branch to `main`. Once reviewed, merge it into `main`.

### System Steps (What is automated):
- GitHub will host your branch online.
- No public installers will be built, and no updates will be sent to users.

---

## 🚀 Part 3: How to Build & Publish a Public Release

Follow these steps when you want to deploy a new version of the app to your users on macOS and Windows.

```mermaid
graph TD
    A[Bump version in package.json] --> B[Commit & Push package.json to main]
    B --> C[Create tag & Push: git tag v1.0.1 && git push origin v1.0.1]
    C --> D[SYSTEM AUTOMATION: GitHub Actions triggers]
    D --> E[SYSTEM AUTOMATION: Builds macOS dmg/zip & Windows exe]
    E --> F[SYSTEM AUTOMATION: Publishes Draft Release on GitHub]
    F --> G[Manually Publish Release on GitHub]
    G --> H[SYSTEM AUTOMATION: Existing apps auto-update on launch]
```

### Developer Steps (What you do):

1. **Switch to the main branch** and pull the latest stable code:
   ```bash
   git checkout main
   git pull origin main
   ```
2. **Bump the version number:**
   Open the file [package.json](package.json) and change the `"version"` field (e.g. from `"1.0.0"` to `"1.0.1"`):
   ```json
     "name": "coaster-telemetry-overlay",
     "private": true,
     "version": "1.0.1",
   ```
3. **Commit and push the version bump:**
   ```bash
   git add package.json
   git commit -m "Bump version to v1.0.1" -m "Preparing version 1.0.1 release."
   git push origin main
   ```
4. **Create a version tag and push it to GitHub:**
   Run these two commands in order (replace `v1.0.1` with the version you set in step 2):
   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```
5. **Publish the Release:**
   Go to your GitHub repository on the web, click **Releases**, select the new draft release that was just compiled, write a short description of the changes, and click **Publish Release**.

---

### System Steps (What is fully automated):

1. **CI/CD Execution:**
   As soon as you push a tag starting with `v` (e.g. `v1.0.1`), GitHub Actions automatically launches two virtual compilation runners (`macos-latest` and `windows-latest`).
2. **Compilation:**
   The runners check out the tagged code, install project dependencies, download and bundle the correct platform-specific static `ffmpeg` binaries, compile the React production bundles, and pack them into:
   - A `.dmg` and `.zip` file for macOS.
   - An `.exe` installer for Windows.
3. **Draft Release Creation:**
   GitHub Actions automatically uploads these built installer assets into a **Draft Release** under your tag on GitHub.
4. **User Auto-Updates:**
   Once you publish the draft, any packaged client applications running on user computers will automatically detect the new update on their next startup. The app will download it in the background and notify the user to restart to apply it.

---

## 🤖 Part 4: Delegating Tasks to Antigravity (Your AI Assistant)

You can ask me (Antigravity) to automate any of these steps for you in our chat window. Here is how I can help:

### 1. "Build the app for local testing"
* **What I will do:** I will run the Vite compilation and the `electron-builder` local package command (`npm run pack:electron`) for you.
* **About the files generated:** This command will create around 276 temporary files containing compiled Javascript bundles and packaged binary files in the `dist/` and `release/` directories. **This is completely normal.** These directories are added to `.gitignore`, meaning they are untracked and **will not be committed or pushed** to GitHub.

### 2. "Push my current changes"
* **What I will do:** I will stage all modified files, write a detailed and descriptive commit message conforming to the project rules, and push the branch to GitHub.

### 3. "Release version vX.Y.Z"
* **What I will do:** I will bump the version in `package.json`, commit and push the bump to the `main` branch, create the git tag `vX.Y.Z`, and push the tag to GitHub. This will automatically trigger the GitHub Actions release workflow to build the installers and publish the draft release.
