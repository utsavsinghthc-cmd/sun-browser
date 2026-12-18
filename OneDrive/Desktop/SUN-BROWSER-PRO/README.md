# SUN BROWSER

SUN BROWSER is an independent Chromium-powered desktop browser built with Electron and `WebContentsView`. The Windows application opens its own Electron window and uses the original SUN logo supplied with this project.

## Requirements

- Windows 10/11, x64
- Node.js 20 or newer
- npm

## Run locally

From the project directory:

```powershell
npm.cmd ci
npm.cmd start
```

## Test and build

```powershell
npm.cmd test
npm.cmd run dist
```

The x64 NSIS installer is written to `dist/SUN-BROWSER-Setup-<version>-x64.exe`. The unpacked Electron build can be created with `npm.cmd run pack`. Build output and the existing `release/` folder are ignored by Git.

## Features

- Chromium-backed tabs, address/search bar, navigation controls, and a SUN home page
- DuckDuckGo search, bookmarks, local browsing history, and recent downloads
- Private tabs backed by temporary Chromium sessions
- SUN Shields with a small built-in tracker-domain list
- Context menu, Chromium developer tools, and window controls
- Restricted preload bridge; remote pages do not receive Node.js APIs

## Architecture and security notes

- `src/main.js` owns the Electron window, tab views, sessions, permissions, downloads, and IPC handlers.
- `src/preload.js` exposes the narrow `window.sun` bridge to the local browser shell only.
- `src/renderer.js` and `src/index.html` implement the trusted browser controls. Remote tabs are separate `WebContentsView` instances without a preload.
- Web contents use context isolation, disabled Node integration, and sandboxing. Main-frame navigation is limited to HTTP(S), the built-in home page, and a local file explicitly entered in the browser address bar. Remote pages cannot navigate to arbitrary local files.
- The permission handler denies website permissions other than fullscreen requests in a browser tab.
- Browsing history and bookmarks are stored locally in Electron's user-data directory. Private tabs do not save browsing history or bookmarks.
- SUN Shields is a small blocklist, not a comprehensive tracker blocker. Do not treat it as a substitute for Chromium security updates or endpoint protection.

See [SECURITY.md](./SECURITY.md) for reporting guidance and [the privacy policy](./docs/privacy.html) for application data details.

## Windows release

`npm.cmd run dist` packages an x64 NSIS installer in `dist/`. The package author and Windows version metadata identify the application as SUN BROWSER; the original `assets/sun-logo.ico` is used as the app and installer icon.

The installer is not code-signed by this project. A valid publisher signature and reduced SmartScreen warnings require a code-signing certificate and are intentionally not configured here.

Pushing a tag matching the package version, for example `v2.0.0`, starts [the Windows release workflow](./.github/workflows/release.yml). It runs tests, builds the installer, and creates a GitHub Release with generated notes. The workflow uses the repository's built-in `GITHUB_TOKEN`; no personal access token or signing credential is required.

## GitHub Pages

The static website is in [`docs/`](./docs/). It includes a home-screen preview, features, current package version, latest-release download links, source links, and a [privacy policy](./docs/privacy.html). The owner portion of source/release links is inferred from the `github.io` hostname; the repository is expected to be named `SUN-BROWSER-PRO`.

The Pages workflow deploys `docs/` from `main` or `master`. In the repository settings, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The first deployment may require enabling GitHub Actions for the repository.

## First public GitHub setup

Create a public GitHub repository named `SUN-BROWSER-PRO` without initializing it with an extra README, license, or `.gitignore`; those files are already in this project. From this project directory, after confirming the path is correct:

```powershell
git init -b main
git add .
git status
git commit -m "Prepare SUN BROWSER public release"
git remote add origin https://github.com/<OWNER>/SUN-BROWSER-PRO.git
git push -u origin main
```

Replace `<OWNER>` with the GitHub account or organization that owns the repository. Review `git status` before committing and make sure only this project is included. Then enable Pages as described above and confirm the Actions permissions allow the workflow's declared `GITHUB_TOKEN` permissions.

For each release, update the version in `package.json` and `package-lock.json`, run the tests, then push a matching version tag:

```powershell
npm.cmd version patch --no-git-tag-version
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
npm.cmd test
git add package.json package-lock.json
git commit -m "Release v$version"
git tag "v$version"
git push origin main --tags
```

The Pages workflow publishes the version from the package manifest.
