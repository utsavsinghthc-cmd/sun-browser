const SEARCH_URL = 'https://duckduckgo.com/';

function normalizeUrl(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Address must be a string');
  }

  const value = input.trim();
  if (value.length > 2048) {
    throw new RangeError('Address is too long');
  }
  if (!value) {
    return SEARCH_URL;
  }

  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value);
    if (!isHttpUrl(url.href)) {
      throw new TypeError('Only HTTP and HTTPS addresses are supported');
    }
    return url.href;
  }

  if (/^file:/i.test(value)) {
    const url = new URL(value);
    if (url.hostname) {
      throw new TypeError('Network file addresses are not supported');
    }
    return url.href;
  }

  if (/^(localhost|127\.0\.0\.1)(:\d+)?(?:\/.*)?$/i.test(value)) {
    return new URL(`http://${value}`).href;
  }

  if (/^(?:[\w-]+\.)+[a-z]{2,}(?::\d+)?(?:\/.*)?$/i.test(value)) {
    return new URL(`https://${value}`).href;
  }

  return `${SEARCH_URL}?q=${encodeURIComponent(value)}`;
}

function isHttpUrl(value) {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function isAllowedNavigation(value, homeUrl, userFileUrl) {
  if (isHttpUrl(value)) {
    return true;
  }
  if (value !== homeUrl && value !== userFileUrl) {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === 'file:' && !url.hostname;
  } catch {
    return false;
  }
}

module.exports = { isAllowedNavigation, isHttpUrl, normalizeUrl };
