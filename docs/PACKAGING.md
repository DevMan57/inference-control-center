# Packaging & Installer Guide

## Build the app

```bash
cd D:\Projects\Inference-Control-Center
npm install
npm run package:win
```

This runs `electron-vite build` then `electron-builder --win`.

Output directory: `dist-app/`

```
dist-app/
├── win-unpacked/              Unpacked app (run directly without installer)
│   └── InferenceControlCenter.exe
└── Inference-Control-Center-0.1.0-setup.exe   NSIS installer
```

## Installer (NSIS via electron-builder)

The NSIS installer is generated automatically by `electron-builder` based on `electron-builder.yml`.

Features:
- Per-user install (no admin required)
- Start Menu shortcut
- Optional Desktop shortcut
- Proper uninstall entry in Add/Remove Programs
- User data preserved on uninstall (db.sqlite, logs)

Install behavior:
- Install path: `%LocalAppData%\Programs\Inference Control Center\` (per-user default)
- Or custom path via installer UI

## Alternative: Inno Setup

An `installer/setup.iss` Inno Setup script is provided as an alternative.

Requirements: [Inno Setup 6+](https://jrsoftware.org/isinfo.php)

Build with:
```
"C:\Program Files (x86)\Inno Setup 6\ISCC.exe" installer\setup.iss
```

The Inno Setup script installs from `dist-app/win-unpacked/` so run the electron-builder
unpacked build first.

## Icon Generation

The app requires `resources/icon.ico` for packaging. Generate it from the SVG:

```bash
# Using ImageMagick (install from https://imagemagick.org)
magick convert -background none resources/icon.svg \
  -define icon:auto-resize=256,128,96,64,48,32,16 \
  resources/icon.ico

# Or using electron-icon-builder
npx electron-icon-builder --input=./resources/icon.svg --output=./resources
```

## Native Module Rebuild

`better-sqlite3` is a native module that must be rebuilt for the target Electron version.

electron-builder handles this automatically via `postinstall` script and `npmRebuild: true` in `electron-builder.yml`.

If you encounter issues:
```bash
npm install
npx electron-rebuild -f -w better-sqlite3
npm run package:win
```

## App Data Locations (packaged app)

| Path | Purpose |
|---|---|
| `%APPDATA%\Inference Control Center\` | userData — SQLite DB, settings |
| `%APPDATA%\Inference Control Center\logs\` | Exported log files |
| `%LOCALAPPDATA%\Inference Control Center\` | Electron temp/cache |

## Verification Checklist

Before distributing:
- [ ] `npm run typecheck` passes
- [ ] `npm run build` succeeds
- [ ] `dist-app/win-unpacked/InferenceControlCenter.exe` launches correctly
- [ ] `resources/icon.ico` exists and is valid
- [ ] NSIS installer runs without errors
- [ ] Start Menu shortcut appears after install
- [ ] Uninstall works cleanly
- [ ] App data persists across app restarts (open Settings → save → restart → verify)
- [ ] Docker detection works (Settings tab shows Docker status)
- [ ] Profile CRUD works
- [ ] HF search returns results
