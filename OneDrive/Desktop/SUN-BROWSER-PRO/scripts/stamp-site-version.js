const fs = require('node:fs');
const path = require('node:path');
const { version } = require('../package.json');

const pagePath = path.join(__dirname, '..', 'docs', 'index.html');
let page = fs.readFileSync(pagePath, 'utf8');

for (const id of ['app-version', 'download-version']) {
  const expression = new RegExp(`(<[^>]+id="${id}"[^>]*>)[^<]*(<\\/[^>]+>)`);
  let replaced = false;
  page = page.replace(expression, (_match, openingTag, closingTag) => {
    replaced = true;
    return `${openingTag}${version}${closingTag}`;
  });
  if (!replaced) {
    throw new Error(`Could not find version placeholder "${id}" in docs/index.html`);
  }
}

fs.writeFileSync(pagePath, page);
