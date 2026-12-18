const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const docsDirectory = path.resolve(__dirname, '../docs');
const websiteScript = fs.readFileSync(path.join(docsDirectory, 'site.js'), 'utf8');

function createElement(textContent = '') {
  const attributes = new Map();
  const classes = new Set();
  return {
    textContent,
    href: '',
    download: undefined,
    attributes,
    classList: {
      toggle(name, force) {
        if (force) {
          classes.add(name);
        } else {
          classes.delete(name);
        }
      },
      contains(name) {
        return classes.has(name);
      },
    },
    setAttribute(name, value) {
      attributes.set(name, value);
    },
    removeAttribute(name) {
      attributes.delete(name);
      if (name === 'href') {
        this.href = '';
      } else if (name === 'download') {
        this.download = undefined;
      }
    },
  };
}

function runWebsite(fetch) {
  const repoLinks = [createElement(), createElement()];
  const downloadLinks = [createElement(), createElement()];
  const statusNodes = [createElement(), createElement()];
  const appVersion = createElement('Checking…');
  const downloadVersion = createElement('Checking…');
  downloadLinks.forEach((link) => link.setAttribute('aria-disabled', 'true'));

  const document = {
    querySelectorAll(selector) {
      if (selector === '[data-repo-link]') return repoLinks;
      if (selector === '[data-download-link]') return downloadLinks;
      if (selector === '[data-download-status]') return statusNodes;
      return [];
    },
    querySelector(selector) {
      if (selector === '#app-version') return appVersion;
      if (selector === '#download-version') return downloadVersion;
      return null;
    },
  };
  const errors = [];
  vm.runInNewContext(websiteScript, {
    window: {
      SUN_BROWSER_SITE_CONFIG: {
        githubOwner: 'utsavsinghthc-cmd',
        githubRepository: 'sun-browser',
      },
    },
    document,
    URL,
    fetch,
    console: { error: (...args) => errors.push(args) },
  });

  return {
    repoLinks,
    downloadLinks,
    statusNodes,
    appVersion,
    downloadVersion,
    errors,
  };
}

test('website assets and local navigation stay inside the Pages docs root', () => {
  for (const name of fs.readdirSync(docsDirectory)) {
    const filePath = path.join(docsDirectory, name);
    if (!fs.statSync(filePath).isFile()) continue;

    const content = fs.readFileSync(filePath, 'utf8');
    const references = name.endsWith('.html')
      ? [...content.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((match) => match[1])
      : name.endsWith('.css')
        ? [...content.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g)].map((match) => match[2])
        : [];
    for (const reference of references) {
      if (!reference || reference.startsWith('#') || /^https?:\/\//i.test(reference)) continue;
      const localPath = reference.split(/[?#]/, 1)[0];
      if (!localPath) continue;

      const resolved = path.resolve(docsDirectory, localPath);
      const relative = path.relative(docsDirectory, resolved);
      assert.ok(!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`),
        `${name} references a path outside the Pages artifact: ${reference}`);
      assert.ok(fs.existsSync(resolved), `${name} references a missing Pages file: ${reference}`);
    }
  }
});

test('website links directly to the latest official versioned Windows installer', async () => {
  const release = {
    tag_name: 'v2.0.0',
    draft: false,
    prerelease: false,
    assets: [{
      name: 'SUN-BROWSER-Setup-2.0.0-x64.exe',
      browser_download_url: 'https://github.com/utsavsinghthc-cmd/sun-browser/releases/download/v2.0.0/SUN-BROWSER-Setup-2.0.0-x64.exe',
    }],
  };
  let endpoint = '';
  const website = runWebsite(async (url) => {
    endpoint = url;
    return { ok: true, status: 200, json: async () => release };
  });
  await new Promise((resolve) => setImmediate(resolve));

  const directUrl = release.assets[0].browser_download_url;
  assert.equal(endpoint, 'https://api.github.com/repos/utsavsinghthc-cmd/sun-browser/releases/latest');
  assert.equal(website.repoLinks[0].href, 'https://github.com/utsavsinghthc-cmd/sun-browser');
  assert.equal(website.downloadLinks[0].href, directUrl);
  assert.equal(website.downloadLinks[0].attributes.has('aria-disabled'), false);
  assert.equal(website.appVersion.textContent, 'v2.0.0');
  assert.equal(website.downloadVersion.textContent, 'v2.0.0');
  assert.match(website.statusNodes[0].textContent, /Latest published installer/);
  assert.equal(website.statusNodes[0].classList.contains('available'), true);
});

test('website keeps download disabled when no release has been published', async () => {
  const website = runWebsite(async () => ({ ok: false, status: 404 }));
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(website.downloadLinks[0].href, '');
  assert.equal(website.downloadLinks[0].attributes.get('aria-disabled'), 'true');
  assert.equal(website.appVersion.textContent, 'Not published');
  assert.match(website.statusNodes[0].textContent, /Coming Soon/);
});

test('website rejects a versioned installer URL outside the official repository', async () => {
  const website = runWebsite(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      tag_name: 'v2.0.0',
      assets: [{
        name: 'SUN-BROWSER-Setup-2.0.0-x64.exe',
        browser_download_url: 'https://example.com/SUN-BROWSER-Setup-2.0.0-x64.exe',
      }],
    }),
  }));
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(website.downloadLinks[0].href, '');
  assert.equal(website.downloadLinks[0].attributes.get('aria-disabled'), 'true');
  assert.equal(website.appVersion.textContent, 'Unavailable');
  assert.equal(website.errors.length, 1);
});
