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

Pushing a tag matching the package version, for example `v2.0.1`, starts [the Windows release workflow](./.github/workflows/release.yml). The workflow runs `npm ci`, runs tests, builds the x64 NSIS installer, checks that the tag equals `v<package.json version>`, and publishes the `.exe` to a GitHub Release in the repository receiving the tag. Release notes are generated using [`.github/release.yml`](./.github/release.yml).

For each release, bump the patch version and push the matching tag:

```powershell
npm.cmd version patch --no-git-tag-version
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
npm.cmd test
git add package.json package-lock.json
git commit -m "Release v$version"
git tag "v$version"
git push origin main --tags
```

For a minor or major release, use `npm.cmd version minor --no-git-tag-version` or `npm.cmd version major --no-git-tag-version` instead. Each pushed tag must be new and match the package version. The workflow uses only GitHub's built-in `GITHUB_TOKEN` with `contents: write`; no personal access token or hardcoded credential is needed. In **Settings → Actions → General**, allow the repository's workflow token to have read/write permissions. The Windows installer is unsigned and will not receive code-signing or SmartScreen trust from this workflow.

This pipeline creates downloadable releases; it does not implement in-app automatic updates.

## GitHub Pages

The website is in [`docs/`](./docs/) and is configured for [https://utsavsinghthc-cmd.github.io/sun-browser/](https://utsavsinghthc-cmd.github.io/sun-browser/). Its CSS, JavaScript, logo, wallpaper, preview, and navigation are self-contained within `docs/`, so they work under the `/sun-browser/` project-site path.

The source link and release lookup use the official `utsavsinghthc-cmd/sun-browser` repository from [`docs/site-config.js`](./docs/site-config.js). The site checks GitHub's public latest-release API and enables the download button only when the latest published release contains the matching versioned x64 installer (`SUN-BROWSER-Setup-<version>-x64.exe`). It points directly to that asset, displays the published tag, and remains in “Coming Soon” state when there is no release or installer. It does not use a repository homepage as a download link.

The Pages workflow deploys only `docs/` from `main` or `master`. In repository settings, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The workflow declares `pages: write` and `id-token: write`; no personal access token is required. The initial deployment must complete before the website URL works.

## First public GitHub setup

The public repository already exists at `https://github.com/utsavsinghthc-cmd/sun-browser`. Work from the project directory (not the Windows user directory). Confirm the Git root before staging:

```powershell
Set-Location 'C:\Users\UTSAV SINGH\OneDrive\Desktop\SUN-BROWSER-PRO'
git rev-parse --show-toplevel
git remote -v
git add -A
git status --short
git diff --cached --stat
```

Review the staged paths. The current repository history has the app nested under `OneDrive/Desktop/SUN-BROWSER-PRO/`; the root-level correction is prepared as a new commit on top of the existing `main` history. After review, publish it without force-pushing:

```powershell
git commit -m "Move SUN BROWSER source to repository root"
git push -u origin main
```

After the root-level commit is on `main`, the first release for the current package version is:

```powershell
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
npm.cmd test
git tag "v$version"
git push origin "v$version"
```

GitHub Actions verifies that the tag matches `package.json`, tests and builds the x64 NSIS installer, then publishes the versioned `.exe` to that GitHub Release. For later patch releases:

```powershell
npm.cmd version patch --no-git-tag-version
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
npm.cmd test
git add package.json package-lock.json
git commit -m "Release v$version"
git push origin main
git tag "v$version"
git push origin "v$version"
```

Use `npm.cmd version minor --no-git-tag-version` or `major` when appropriate. In **Settings → Actions → General**, allow the workflow token read/write permissions for releases. The workflow uses GitHub's built-in `GITHUB_TOKEN`; no credential is stored in this project.

The first release is not available until the tagged workflow completes successfully and uploads its `.exe`. Until then, the website intentionally keeps its download button disabled. This pipeline does not implement in-app automatic updates.
