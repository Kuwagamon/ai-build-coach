# BUILD.COACH 🤖

AI-powered step-by-step build verifier and code orchestrator.

---

## 🚀 Quick Start (Browser / Dev Mode)

```bash
# 1. Install dependencies
npm install

# 2. Run in browser
npm run dev

# 3. Open http://localhost:5173
```

---

## 🖥️ Run as Desktop App (Electron)

```bash
# First run the dev server in one terminal
npm run dev

# Then in another terminal
npm run electron
```

---

## 📦 Build .exe / .dmg / AppImage

```bash
# Windows (.exe installer)
npm run build:exe

# macOS (.dmg)
npm run build:mac

# Linux (.AppImage)
npm run build:linux

# All platforms at once
npm run build:all
```

Output files go into the `/release` folder.

---

## 🔄 Auto-Updates Setup (GitHub)

The app auto-updates itself when you push new versions to GitHub.

### Step 1 — Update package.json
Open `package.json` and replace `YOUR_GITHUB_USERNAME` with your actual GitHub username:
```json
"publish": {
  "provider": "github",
  "owner": "YOUR_GITHUB_USERNAME",   <-- change this
  "repo": "ai-build-coach"
}
```

### Step 2 — Push to GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/ai-build-coach.git
git push -u origin main
```

### Step 3 — Release a new version
To trigger an auto-build and release:
```bash
# Bump version in package.json (e.g. 1.0.0 → 1.1.0)
# Then tag and push:
git add .
git commit -m "Release v1.1.0"
git tag v1.1.0
git push && git push --tags
```

GitHub Actions will automatically:
- Build .exe for Windows
- Build .dmg for macOS  
- Build .AppImage for Linux
- Publish them as a GitHub Release

Users with the app installed will see **"Update Available"** next time they open it.

---

## 📁 Project Structure

```
ai-build-coach/
├── src/
│   ├── main.jsx          # React entry point
│   ├── App.jsx           # Update banner wrapper
│   └── AIBuildCoach.jsx  # Main app component
├── electron/
│   ├── main.js           # Electron main process + auto-updater
│   └── preload.js        # Secure bridge between Electron & React
├── public/
│   └── icon.png          # App icon (replace with your own)
├── .github/
│   └── workflows/
│       └── build.yml     # Auto-build on GitHub push
├── index.html
├── vite.config.js
├── package.json
└── README.md
```

---

## 🎨 Making Changes

1. Edit `src/AIBuildCoach.jsx` for UI changes
2. Test in browser with `npm run dev`
3. Test in desktop with `npm run electron`
4. When ready: bump version, tag, push → auto-update kicks in for all users

---

## ⚠️ Notes

- Add a `public/icon.png` (256x256) for the app icon
- API keys are stored in memory only — never saved to disk
- The auto-updater only works in the packaged app, not dev mode
