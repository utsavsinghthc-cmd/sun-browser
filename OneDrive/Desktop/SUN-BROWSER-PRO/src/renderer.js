const $ = (selector) => document.querySelector(selector);
let state = { tabs: [], activeId: null, shields: true };

function run(action) {
  Promise.resolve()
    .then(action)
    .catch((error) => {
      console.error('SUN BROWSER action failed:', error);
      alert(error.message || 'The action could not be completed.');
    });
}

function render() {
  const tabsElement = $('#tabs');
  tabsElement.replaceChildren();
  for (const tab of state.tabs) {
    const element = document.createElement('div');
    element.className = `tab${tab.id === state.activeId ? ' active' : ''}`;
    element.innerHTML = `<span class="spin">${tab.loading ? '◌' : '●'}</span><span class="tabtitle"></span><button class="close" title="Close tab">×</button>`;
    element.querySelector('.tabtitle').textContent = tab.title || 'New Tab';
    element.addEventListener('click', (event) => {
      if (!event.target.classList.contains('close')) {
        run(() => window.sun.invoke('tab:activate', tab.id));
      }
    });
    element.querySelector('.close').addEventListener('click', (event) => {
      event.stopPropagation();
      run(() => window.sun.invoke('tab:close', tab.id));
    });
    tabsElement.append(element);
  }

  const activeTab = state.tabs.find((tab) => tab.id === state.activeId);
  $('#address').value = activeTab?.url?.startsWith('file:') ? '' : activeTab?.url || '';
  $('#bookmark').disabled = !activeTab || activeTab.private;
  $('#shield').classList.toggle('on', state.shields);
  $('#shield').title = state.shields ? 'SUN Shields: ON' : 'SUN Shields: OFF';
}

async function showData(kind) {
  const items = kind === 'downloads'
    ? await window.sun.invoke('download:list')
    : (await window.sun.invoke('data:get'))[kind] || [];
  const formatted = items.slice(0, 20).map((item) => {
    if (kind === 'downloads') {
      return `${item.filename} (${item.state})\n${item.path}`;
    }
    return `${item.title || item.url}\n${item.url}`;
  });
  alert(formatted.length ? formatted.join('\n\n') : `No ${kind} yet.`);
}

window.sun.onTabs((nextState) => {
  state = nextState;
  render();
});
window.sun.onCopy((text) => {
  navigator.clipboard.writeText(text).catch((error) => {
    console.error('Could not copy to the clipboard:', error);
  });
});

$('#addressForm').addEventListener('submit', (event) => {
  event.preventDefault();
  run(() => window.sun.invoke('nav:go', $('#address').value));
});
document.querySelectorAll('[data-nav]').forEach((button) => {
  button.addEventListener('click', () => run(() => window.sun.invoke('nav:action', button.dataset.nav)));
});
$('#newTab').addEventListener('click', () => run(() => window.sun.invoke('tab:new')));
$('#bookmark').addEventListener('click', () => run(async () => {
  await window.sun.invoke('bookmark:add');
  $('#bookmark').textContent = '★';
  setTimeout(() => { $('#bookmark').textContent = '☆'; }, 900);
}));
$('#shield').addEventListener('click', () => run(() => window.sun.invoke('shields:toggle')));
$('#devtools').addEventListener('click', () => run(() => window.sun.invoke('devtools:open')));
$('#menu').addEventListener('click', () => $('#menuPanel').classList.toggle('hidden'));
$('#menuPanel').addEventListener('click', (event) => {
  const action = event.target.dataset.action;
  if (!action) {
    return;
  }
  $('#menuPanel').classList.add('hidden');
  if (action === 'devtools') {
    run(() => window.sun.invoke('devtools:open'));
  } else if (action === 'new-private') {
    run(() => window.sun.invoke('tab:new', '', true));
  } else if (action === 'history' || action === 'bookmarks' || action === 'downloads') {
    run(() => showData(action));
  } else if (action === 'about') {
    run(async () => {
      const info = await window.sun.invoke('app:info');
      alert(`${info.name} ${info.version}\nChromium-powered desktop browser.`);
    });
  }
});

$('#min').addEventListener('click', () => run(() => window.sun.invoke('window:control', 'minimize')));
$('#max').addEventListener('click', () => run(() => window.sun.invoke('window:control', 'maximize')));
$('#quit').addEventListener('click', () => run(() => window.sun.invoke('window:control', 'close')));
