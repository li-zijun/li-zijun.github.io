(function() {
  const currentPage = document.body.dataset.page;
  const routes = {
    about: { page: 'about', href: '/' },
    publications: { page: 'publications', href: 'publications.html' },
    patents: { page: 'publications', href: 'publications.html#patents' },
    'open-source': { page: 'open-source', href: 'open-source.html' }
  };

  // Preserve links shared before the site was divided into separate pages.
  function restoreLegacyLink() {
    const id = window.location.hash.slice(1);
    if (routes[id] && routes[id].page !== currentPage) {
      window.location.replace(routes[id].href);
    } else if ((id === 'research' || id === 'education') && currentPage !== 'about') {
      window.location.replace('/#' + id);
    }
  }
  restoreLegacyLink();
  window.addEventListener('hashchange', restoreLegacyLink);

  const header = document.querySelector('.topbar');
  function updateHeaderHeight() {
    document.documentElement.style.setProperty('--nav-height', Math.ceil(header.getBoundingClientRect().height) + 'px');
  }
  updateHeaderHeight();
  window.addEventListener('resize', updateHeaderHeight);
  if (window.ResizeObserver) new ResizeObserver(updateHeaderHeight).observe(header);
})();

(function() {
  const directory = document.querySelector('.page-toc');
  if (!directory) return;
  const disclosure = directory.querySelector('.toc-disclosure');
  const wideScreen = window.matchMedia('(min-width:1280px)');
  const entries = Array.from(directory.querySelectorAll('[data-toc-link]')).map(function(link) {
    return { link: link, target: document.getElementById(link.hash.slice(1)) };
  }).filter(function(entry) { return entry.target; });
  if (!entries.length) return;

  function setDisclosureLayout() { disclosure.open = wideScreen.matches; }
  setDisclosureLayout();
  wideScreen.addEventListener('change', setDisclosureLayout);

  let scheduled = false;
  function updateCurrentEntry() {
    scheduled = false;
    const header = document.querySelector('.topbar');
    const readingLine = header.getBoundingClientRect().bottom + Math.min(160, window.innerHeight * .2);
    let current = entries[0];
    entries.forEach(function(entry) {
      if (entry.target.getBoundingClientRect().top <= readingLine) current = entry;
    });
    if (document.documentElement.scrollHeight <= window.innerHeight + 2) {
      current = entries.find(function(entry) { return entry.link.hash === window.location.hash; }) || entries[0];
    } else if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      current = entries[entries.length - 1];
    }
    entries.forEach(function(entry) {
      if (entry === current) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    });
  }
  function scheduleUpdate() {
    if (!scheduled) {
      scheduled = true;
      window.requestAnimationFrame(updateCurrentEntry);
    }
  }
  entries.forEach(function(entry) {
    entry.link.addEventListener('click', function() {
      if (!wideScreen.matches) disclosure.open = false;
      scheduleUpdate();
    });
  });
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('hashchange', scheduleUpdate);
  window.addEventListener('load', scheduleUpdate);
  document.addEventListener('toggle', scheduleUpdate, true);
  if (window.ResizeObserver) new ResizeObserver(scheduleUpdate).observe(document.querySelector('main'));
  updateCurrentEntry();
})();

document.querySelectorAll('[data-citation], [data-copy]').forEach(function(button) {
  const defaultLabel = button.dataset.copyLabel || 'Copy BibTeX';
  button.addEventListener('click', async function() {
    const targetId = button.dataset.citation || button.dataset.copy;
    const target = document.getElementById(targetId);
    const status = document.getElementById('copy-status');
    if (!target) return;
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(target.textContent);
      button.textContent = 'Copied';
      if (status) status.textContent = 'Copied to clipboard.';
    } catch (error) {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = 'Selected — copy manually';
      if (status) status.textContent = 'Text selected. Use your device’s copy command to copy it.';
    }
    window.setTimeout(function() { button.textContent = defaultLabel; }, 3500);
  });
});

(function() {
  const button = document.querySelector('[data-site-like]');
  if (!button) return;
  const countElement = button.querySelector('.like-count');
  const status = document.querySelector('[data-like-status]');
  const isPreview = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.localhost') || location.protocol === 'file:';
  // Preview votes use a separate counter and never change the public total.
  const counterUrl = isPreview ? 'https://li-zijun.github.io/__preview-likes/' : 'https://li-zijun.github.io/';
  const api = 'https://applause.chabouis.fr';
  const storageKey = 'zijun-li:liked:' + counterUrl;
  let liked = false;
  let loaded = false;
  let busy = false;
  let total = null;

  try { liked = localStorage.getItem(storageKey) === 'true'; } catch (error) {}

  function render() {
    const fullCount = total === null ? '' : total.toLocaleString('en');
    countElement.textContent = total === null ? '—' : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(total);
    button.classList.toggle('is-liked', liked);
    button.disabled = busy || liked;
    button.setAttribute('aria-pressed', String(liked));
    button.setAttribute('aria-busy', String(busy));
    const label = liked ? 'Liked' : 'Like this website';
    button.setAttribute('aria-label', label + (fullCount ? ' · ' + fullCount + ' likes' : ''));
    button.title = busy ? 'Loading likes' : label + (fullCount ? ' · ' + fullCount + ' total likes' : '');
  }

  async function requestCount(method) {
    const controller = new AbortController();
    const timer = window.setTimeout(function() { controller.abort(); }, 8000);
    try {
      const endpoint = method === 'POST' ? 'update-claps' : 'get-claps';
      const options = { method: method, credentials: 'omit', cache: 'no-store', signal: controller.signal };
      if (method === 'POST') {
        options.headers = { 'Content-Type': 'text/plain' };
        options.body = JSON.stringify('1,zijun-li-website');
      }
      const response = await fetch(api + '/' + endpoint + '?url=' + encodeURIComponent(counterUrl), options);
      if (!response.ok) throw new Error('Like service unavailable');
      const text = (await response.text()).trim();
      if (!/^\d+$/.test(text)) throw new Error('Invalid like count');
      const value = Number(text);
      if (!Number.isSafeInteger(value)) throw new Error('Invalid like count');
      return value;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function load() {
    busy = true;
    render();
    try {
      total = await requestCount('GET');
      loaded = true;
      status.textContent = '';
    } catch (error) {
      loaded = false;
      status.textContent = liked ? 'The total is temporarily unavailable. Please refresh later.' : 'Likes are temporarily unavailable. Click to retry.';
    } finally {
      busy = false;
      render();
      if (!loaded) button.title = liked ? 'Liked · total temporarily unavailable' : 'Likes unavailable — click to retry';
    }
  }

  button.addEventListener('click', async function() {
    if (busy || liked) return;
    if (!loaded) { await load(); return; }
    busy = true;
    render();
    try {
      total = await requestCount('POST');
      liked = true;
      try { localStorage.setItem(storageKey, 'true'); } catch (error) {}
      status.textContent = 'Thank you for your like. ' + total.toLocaleString('en') + ' total likes.';
    } catch (error) {
      status.textContent = 'Your like could not be confirmed. Please try again later.';
    } finally {
      busy = false;
      render();
    }
  });

  window.addEventListener('storage', function(event) {
    if (event.key === storageKey && event.newValue === 'true') {
      liked = true;
      render();
    }
  });
  load();
})();
