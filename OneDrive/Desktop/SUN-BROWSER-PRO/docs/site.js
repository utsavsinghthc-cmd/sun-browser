(() => {
  const config = window.SUN_BROWSER_SITE_CONFIG || {};
  const hostname = window.location.hostname.toLowerCase();
  const pageOwner = hostname.endsWith('.github.io')
    ? hostname.slice(0, -'.github.io'.length)
    : '';
  const derivedRepository = pageOwner
    ? `https://github.com/${pageOwner}/SUN-BROWSER-PRO`
    : '';

  let sourceRepository = '';
  const configuredRepository = typeof config.sourceRepositoryUrl === 'string'
    ? config.sourceRepositoryUrl.trim()
    : '';
  const repositoryCandidate = configuredRepository || derivedRepository;
  if (repositoryCandidate) {
    try {
      const url = new URL(repositoryCandidate);
      if (url.protocol === 'https:' && url.hostname === 'github.com'
          && /^\/[^/]+\/SUN-BROWSER-PRO\/?$/.test(url.pathname)) {
        sourceRepository = url.href.replace(/\/$/, '');
      } else {
        console.warn('Ignoring an invalid source repository URL in site-config.js');
      }
    } catch (error) {
      console.warn('Ignoring an invalid source repository URL in site-config.js:', error);
    }
  }

  document.querySelectorAll('[data-repo-link]').forEach((link) => {
    if (sourceRepository) {
      link.href = sourceRepository;
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
  });

  const installerLink = typeof config.installerUrl === 'string' ? config.installerUrl.trim() : '';
  const installerOrigin = typeof config.installerOrigin === 'string' ? config.installerOrigin.trim() : '';
  let downloadUrl = '';
  if (installerLink && installerOrigin) {
    try {
      const url = new URL(installerLink);
      const origin = new URL(installerOrigin).origin;
      const isExe = /\.exe$/i.test(url.pathname);
      const isOwnReleaseAsset = origin === 'https://github.com'
        && sourceRepository
        && url.pathname.startsWith(`${new URL(sourceRepository).pathname}/releases/download/`);
      if (url.protocol === 'https:' && url.origin === origin && isExe
          && (origin !== 'https://github.com' || isOwnReleaseAsset)) {
        downloadUrl = url.href;
      } else {
        console.warn('Installer link must be a direct HTTPS .exe on configured official hosting');
      }
    } catch (error) {
      console.warn('Ignoring an invalid installer URL in site-config.js:', error);
    }
  }

  document.querySelectorAll('[data-download-link]').forEach((link) => {
    if (downloadUrl) {
      link.href = downloadUrl;
      link.download = '';
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.removeAttribute('download');
      link.setAttribute('aria-disabled', 'true');
    }
  });
  document.querySelectorAll('[data-download-status]').forEach((status) => {
    if (downloadUrl) {
      status.textContent = 'Official installer available · Windows 10/11 · 64-bit (x64)';
      status.classList.add('available');
    } else {
      status.textContent = 'Coming Soon — the official Windows x64 installer has not been published yet.';
      status.classList.remove('available');
    }
  });

  const version = document.querySelector('#app-version')?.textContent;
  const downloadVersion = document.querySelector('#download-version');
  if (version && downloadVersion) {
    downloadVersion.textContent = version;
  }
})();
