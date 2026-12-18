(() => {
  const config = window.SUN_BROWSER_SITE_CONFIG || {};
  const validOwner = typeof config.githubOwner === 'string'
    && /^[A-Za-z0-9-]+$/.test(config.githubOwner);
  const validRepository = typeof config.githubRepository === 'string'
    && /^[A-Za-z0-9._-]+$/.test(config.githubRepository);
  const owner = validOwner ? config.githubOwner : '';
  const repository = validRepository ? config.githubRepository : '';
  const sourceRepository = owner && repository
    ? `https://github.com/${owner}/${repository}`
    : '';

  document.querySelectorAll('[data-repo-link]').forEach((link) => {
    if (sourceRepository) {
      link.href = sourceRepository;
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
  });

  const downloadLinks = Array.from(document.querySelectorAll('[data-download-link]'));
  const statusNodes = Array.from(document.querySelectorAll('[data-download-status]'));
  const versionNodes = [
    document.querySelector('#app-version'),
    document.querySelector('#download-version'),
  ].filter(Boolean);

  const setVersion = (version) => {
    versionNodes.forEach((node) => {
      node.textContent = version;
    });
  };

  const setDownloadState = (message, available = false, downloadUrl = '') => {
    downloadLinks.forEach((link) => {
      if (available) {
        link.href = downloadUrl;
        link.download = '';
        link.removeAttribute('aria-disabled');
      } else {
        link.removeAttribute('href');
        link.removeAttribute('download');
        link.setAttribute('aria-disabled', 'true');
      }
    });
    statusNodes.forEach((status) => {
      status.textContent = message;
      status.classList.toggle('available', available);
    });
  };

  const loadLatestRelease = async () => {
    if (!downloadLinks.length) {
      return;
    }

    if (!sourceRepository) {
      setVersion('Unavailable');
      setDownloadState('Download unavailable — the official repository is not configured.');
      return;
    }

    try {
      const response = await fetch(
        `https://api.github.com/repos/${owner}/${repository}/releases/latest`,
        { headers: { Accept: 'application/vnd.github+json' } },
      );

      if (response.status === 404) {
        setVersion('Not published');
        setDownloadState('Coming Soon — no Windows installer has been published yet.');
        return;
      }
      if (!response.ok) {
        throw new Error(`GitHub Releases returned HTTP ${response.status}`);
      }

      const release = await response.json();
      const tag = release && typeof release.tag_name === 'string' ? release.tag_name : '';
      if (!/^v\d+\.\d+\.\d+$/.test(tag) || release.draft || release.prerelease) {
        throw new Error('The latest release has an invalid or unpublished version tag');
      }

      const version = tag.slice(1);
      const assetName = `SUN-BROWSER-Setup-${version}-x64.exe`;
      const asset = Array.isArray(release.assets)
        ? release.assets.find((entry) => entry && entry.name === assetName)
        : null;
      if (!asset || typeof asset.browser_download_url !== 'string') {
        setVersion(tag);
        setDownloadState('Download unavailable — the latest release has no verified Windows x64 installer.');
        return;
      }

      const assetUrl = new URL(asset.browser_download_url);
      const expectedPath = `/${owner}/${repository}/releases/download/${tag}/${assetName}`;
      if (assetUrl.protocol !== 'https:' || assetUrl.origin !== 'https://github.com'
          || assetUrl.pathname !== expectedPath || assetUrl.search || assetUrl.hash) {
        throw new Error('The latest release installer URL does not match the official repository');
      }

      setVersion(tag);
      setDownloadState(
        `Latest published installer · Windows 10/11 · 64-bit (x64) · ${tag}`,
        true,
        assetUrl.href,
      );
    } catch (error) {
      console.error('Could not verify the latest SUN BROWSER release:', error);
      setVersion('Unavailable');
      setDownloadState('Download unavailable — the latest release could not be verified. Please try again later.');
    }
  };

  if (downloadLinks.length) {
    setDownloadState('Checking the latest published Windows x64 release…');
    void loadLatestRelease();
  }
})();
