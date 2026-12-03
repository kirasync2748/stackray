const ext = globalThis.browser ?? globalThis.chrome;
let activeTabName = 'stack';
let searchTerm = '';
let currentReport = null;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isRestrictedBrowserUrl(url) {
  if (!url) return false;
  return (
    /^(chrome|edge|about|devtools|view-source|chrome-extension|moz-extension|safari-web-extension):/i.test(url) ||
    /^https?:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com|microsoftedge\.microsoft\.com\/addons)/i.test(url)
  );
}

// 100% SYNCHRONOUS collector with per-block guards so it NEVER aborts on any webpage or mobile browser
function collectPageSignalsSync(knownGlobals) {
  try {
    const metas = {};
    try {
      document.querySelectorAll('meta[name], meta[property]').forEach((el) => {
        const k = (el.getAttribute('name') || el.getAttribute('property') || '').toLowerCase();
        const v = el.getAttribute('content') || '';
        if (k) metas[k] = v;
      });
    } catch {}

    const scriptSet = new Set();
    const sheetSet = new Set();
    try {
      document.querySelectorAll('script[src]').forEach((s) => {
        if (s.src) scriptSet.add(s.src);
      });
      document.querySelectorAll('link[rel="stylesheet"][href]').forEach((l) => {
        if (l.href) sheetSet.add(l.href);
      });
    } catch {}

    try {
      const resources = performance.getEntriesByType('resource') || [];
      for (let i = 0; i < Math.min(resources.length, 300); i++) {
        const name = resources[i] && resources[i].name;
        if (!name) continue;
        if (/\.js(\?|$)|\.wasm(\?|$)|\/_next\/|\/_nuxt\/|\/_astro\/|\/_app\/immutable\/|plausible|posthog|sentry|stripe|gtag|turnstile/i.test(name)) {
          scriptSet.add(name);
        } else if (/\.css(\?|$)|fonts\.googleapis\.com|use\.typekit\.net/i.test(name)) {
          sheetSet.add(name);
        }
      }
    } catch {}

    let canonicalHref = '';
    let jsonLdCount = 0;
    let inlineSvgCount = 0;
    try {
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      canonicalHref = canonicalEl ? canonicalEl.href : '';
      jsonLdCount = document.querySelectorAll('script[type="application/ld+json"]').length;
      inlineSvgCount = document.querySelectorAll('svg').length;
    } catch {}

    const globals = [];
    for (let i = 0; i < (knownGlobals || []).length; i++) {
      const key = knownGlobals[i];
      try {
        if (typeof window[key] !== 'undefined') globals.push(key);
      } catch {}
    }

    // Runtime DOM probes for production React 17/18/19, Vue 3, and Svelte
    try {
      const mountNodes = document.querySelectorAll('#root, #app, #__next, #__nuxt, main, body, body > div');
      for (let i = 0; i < Math.min(mountNodes.length, 14); i++) {
        const node = mountNodes[i];
        if (!node) continue;
        const keys = Object.keys(node);
        for (let k = 0; k < keys.length; k++) {
          const prop = keys[k];
          if (prop.startsWith('__reactContainer$') || prop.startsWith('__reactFiber$') || prop === '_reactRootContainer') {
            if (!globals.includes('__REACT_FIBER__')) globals.push('__REACT_FIBER__');
          }
          if (prop === '__vue_app__' || prop === '__vnode' || prop === '__vueParentComponent') {
            if (!globals.includes('__VUE_APP__')) globals.push('__VUE_APP__');
          }
          if (prop === '__svelte_meta') {
            if (!globals.includes('__SVELTE__')) globals.push('__SVELTE__');
          }
        }
      }
    } catch {}

    // CORS-free CSS custom property checks (Tailwind v3/v4, UnoCSS, Bootstrap 5, Chakra, Mantine, Bulma)
    const cssHints = [];
    try {
      const rootStyle = getComputedStyle(document.documentElement);
      const bodyStyle = document.body ? getComputedStyle(document.body) : rootStyle;
      const twProps = ['--tw-translate-x', '--tw-ring-offset-shadow', '--tw-shadow', '--tw-border-spacing-x', '--tw-gradient-from-position'];
      if (twProps.some((p) => bodyStyle.getPropertyValue(p) !== '' || rootStyle.getPropertyValue(p) !== '')) {
        cssHints.push('__TAILWIND_CSS__');
      }
      const checkPrefixes = ['--tw-', '--un-', '--bs-', '--chakra-', '--mantine-', '--ant-', '--pico-', '--bulma-'];
      for (let i = 0; i < Math.min(rootStyle.length, 200); i++) {
        const prop = rootStyle[i];
        if (checkPrefixes.some((p) => prop.startsWith(p))) cssHints.push(prop);
      }
    } catch {}

    const classTokens = [];
    let markerHtml = '';
    let domNodeCount = 0;
    try {
      const allEls = document.getElementsByTagName('*');
      domNodeCount = allEls.length;
      const sampleLimit = Math.min(allEls.length, 300);
      for (let i = 0; i < sampleLimit; i++) {
        const el = allEls[i];
        const cls = el.getAttribute && el.getAttribute('class');
        if (cls) classTokens.push(cls);
        if (markerHtml.length < 48000 && el.attributes && el.attributes.length > 0) {
          const id = el.id || '';
          const tag = (el.tagName || '').toLowerCase();
          if (
            id === '__next' ||
            id === '__nuxt' ||
            id === '___gatsby' ||
            id === '__docusaurus' ||
            id === 'q-app' ||
            tag === 'app-root' ||
            tag === 'astro-island' ||
            tag === 'turbo-frame' ||
            tag === 'body' ||
            el.hasAttribute('ng-version') ||
            el.hasAttribute('data-sveltekit-preload-data') ||
            el.hasAttribute('data-wf-site') ||
            el.hasAttribute('hx-get') ||
            el.hasAttribute('x-data') ||
            el.hasAttribute('wire:id') ||
            el.hasAttribute('data-slot') ||
            el.hasAttribute('data-radix-collection-item') ||
            el.hasAttribute('data-headlessui-state') ||
            el.hasAttribute('data-emotion')
          ) {
            markerHtml +=
              '<' +
              tag +
              ' ' +
              Array.from(el.attributes)
                .map((a) => a.name + '="' + String(a.value || '').slice(0, 80) + '"')
                .join(' ') +
              '>';
          }
        }
      }
    } catch {}

    const headHtml = document.head ? document.head.innerHTML.slice(0, 64000) : '';
    const classSample = 'class="' + classTokens.join(' ').slice(0, 28000) + '"';

    const fontSet = new Set();
    try {
      if (document.fonts && typeof document.fonts.forEach === 'function') {
        document.fonts.forEach((f) => {
          if (f.status === 'loaded' && f.family) fontSet.add(f.family.replace(/["']/g, ''));
        });
      }
    } catch {}
    try {
      if (document.body) {
        const bodyFont = getComputedStyle(document.body).fontFamily;
        if (bodyFont) fontSet.add(bodyFont.split(',')[0].replace(/["']/g, '').trim());
      }
    } catch {}

    const colorSet = new Set();
    try {
      const rgbToHex = (rgb) => {
        const m = rgb && rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!m) return null;
        return (
          '#' +
          [m[1], m[2], m[3]]
            .map((n) => Number(n).toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()
        );
      };
      document.querySelectorAll('body, header, main, a, button, h1').forEach((el) => {
        const cs = getComputedStyle(el);
        [rgbToHex(cs.backgroundColor), rgbToHex(cs.color)].forEach((hex) => {
          if (hex) colorSet.add(hex);
        });
      });
    } catch {}

    let perfMetrics = {
      protocol: 'http/2',
      ttfbMs: 0,
      domLoadMs: 0,
      domNodes: domNodeCount,
      httpsSecure: location.protocol === 'https:',
    };
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav) {
        perfMetrics = {
          protocol: nav.nextHopProtocol || 'http/2',
          ttfbMs: Math.max(0, Math.round(nav.responseStart - nav.requestStart)),
          domLoadMs: Math.max(0, Math.round(nav.domContentLoadedEventEnd - nav.startTime)),
          domNodes: domNodeCount,
          httpsSecure: location.protocol === 'https:',
        };
      }
    } catch {}

    return {
      url: location.href,
      title: document.title || '',
      lang: document.documentElement ? document.documentElement.lang || '' : '',
      canonical: canonicalHref,
      metas,
      scripts: Array.from(scriptSet),
      stylesheets: Array.from(sheetSet),
      inlineSvgCount,
      jsonLdCount,
      globals,
      fonts: Array.from(fontSet).slice(0, 8),
      colors: Array.from(colorSet).slice(0, 10),
      headers: {},
      cssText: cssHints.join(' '),
      htmlSnippet: headHtml + '\n' + markerHtml + '\n' + classSample,
      performance: perfMetrics,
    };
  } catch (err) {
    return {
      url: typeof location !== 'undefined' ? location.href : '',
      collectorError: String(err && err.message ? err.message : err),
    };
  }
}

async function fetchPublicHeaders(targetUrl, tabId) {
  const headers = {};
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1400);
    const res = await fetch(targetUrl, { method: 'HEAD', cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    res.headers.forEach((val, key) => {
      headers[key.toLowerCase()] = val;
    });
    if (Object.keys(headers).length > 0) return headers;
  } catch {}

  try {
    const resArr = await ext.scripting.executeScript({
      target: { tabId },
      func: async () => {
        const out = {};
        try {
          const c = new AbortController();
          setTimeout(() => c.abort(), 1200);
          const r = await fetch(location.href, { method: 'HEAD', cache: 'no-store', signal: c.signal });
          r.headers.forEach((v, k) => {
            out[k.toLowerCase()] = v;
          });
        } catch {}
        return out;
      },
    });
    if (resArr && resArr[0] && resArr[0].result) {
      return resArr[0].result;
    }
  } catch {}
  return headers;
}

function renderReport() {
  const container = document.getElementById('content');
  if (!currentReport) return;

  if (activeTabName === 'stack') {
    const q = searchTerm.trim().toLowerCase();
    const list = q
      ? currentReport.technologies.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q)
        )
      : currentReport.technologies;

    const searchHtml =
      '<input id="stackSearch" class="search-input" type="search" placeholder="Filter frameworks, CDNs, UI kits..." value="' +
      escapeHtml(searchTerm) +
      '" />';

    if (list.length === 0) {
      container.innerHTML =
        searchHtml + '<div class="state-box">No framework signatures matched on this page.</div>';
    } else {
      container.innerHTML =
        searchHtml +
        list
          .map(
            (t) =>
              '<div class="item">' +
              '<div class="item-head"><span class="item-title">' +
              escapeHtml(t.name) +
              '</span><span class="item-meta">' +
              escapeHtml(t.category) +
              ' · ' +
              escapeHtml(t.confidence) +
              '</span></div>' +
              '<p class="item-desc">' +
              escapeHtml(t.description) +
              '</p>' +
              '<div class="evidence">' +
              escapeHtml(t.evidence.join(' | ')) +
              '</div>' +
              '</div>'
          )
          .join('');
    }

    const inputEl = document.getElementById('stackSearch');
    if (inputEl) {
      inputEl.addEventListener('input', (e) => {
        searchTerm = e.target.value;
        renderReport();
        const nextInput = document.getElementById('stackSearch');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(searchTerm.length, searchTerm.length);
        }
      });
    }
    return;
  }

  if (activeTabName === 'perf') {
    const p = currentReport.performance;
    container.innerHTML =
      '<div class="metric-grid">' +
      '<div class="metric-card"><div class="metric-label">Protocol</div><div class="metric-value">' +
      escapeHtml(p.protocol) +
      '</div></div>' +
      '<div class="metric-card"><div class="metric-label">TTFB</div><div class="metric-value">' +
      p.ttfbMs +
      ' ms</div></div>' +
      '<div class="metric-card"><div class="metric-label">DOM Loaded</div><div class="metric-value">' +
      p.domLoadMs +
      ' ms</div></div>' +
      '<div class="metric-card"><div class="metric-label">DOM Nodes</div><div class="metric-value">' +
      p.domNodes +
      '</div></div>' +
      '<div class="metric-card"><div class="metric-label">Transport</div><div class="metric-value">' +
      (p.httpsSecure ? 'HTTPS' : 'HTTP') +
      '</div></div>' +
      '<div class="metric-card"><div class="metric-label">Scan Time</div><div class="metric-value">' +
      currentReport.scanDurationMs +
      ' ms</div></div>' +
      '</div>';
    return;
  }

  if (activeTabName === 'headers') {
    const checksHtml = currentReport.securityHeaders
      .map((c) => {
        const cls = c.present ? 'status-pass' : 'status-miss';
        const label = c.present ? 'Present' : 'Missing';
        return (
          '<div class="item">' +
          '<div class="item-head"><span class="item-title">' +
          escapeHtml(c.header) +
          '</span><span class="' +
          cls +
          '">' +
          label +
          '</span></div>' +
          (c.value ? '<div class="evidence">' + escapeHtml(c.value) + '</div>' : '') +
          '</div>'
        );
      })
      .join('');
    const extraEntries = Object.entries(currentReport.headers);
    const rawHtml =
      extraEntries.length > 0
        ? '<div class="item"><div class="item-title">Response Headers (' +
          extraEntries.length +
          ')</div><div class="evidence">' +
          extraEntries.map(([k, v]) => escapeHtml(k + ': ' + v)).join('<br>') +
          '</div></div>'
        : '';
    container.innerHTML = checksHtml + rawHtml;
    return;
  }

  if (activeTabName === 'meta') {
    const m = currentReport.meta;
    const rows = [
      ['Title', m.title || '—'],
      ['Description', m.description || '—'],
      ['Canonical', m.canonical || '—'],
      ['Generator', m.generator || '—'],
      ['OG Title', m.ogTitle || '—'],
      ['Robots', m.robots || '—'],
      ['JSON-LD Schemas', String(m.jsonLdCount || 0)],
      ['Language', m.lang || '—'],
    ];
    container.innerHTML = rows
      .map(
        ([k, v]) =>
          '<div class="item"><div class="item-head"><span class="item-title">' +
          escapeHtml(k) +
          '</span></div><div class="evidence">' +
          escapeHtml(v) +
          '</div></div>'
      )
      .join('');
    return;
  }

  const d = currentReport.design;
  const fontsHtml =
    '<div class="item"><div class="item-head"><span class="item-title">Fonts</span><span class="item-meta">' +
    d.fonts.length +
    ' detected</span></div><div class="evidence">' +
    escapeHtml(d.fonts.join(', ') || 'System defaults') +
    '</div></div>';

  const countsHtml =
    '<div class="item"><div class="item-head"><span class="item-title">DOM Assets</span><span class="item-meta">' +
    d.scriptCount +
    ' scripts · ' +
    d.stylesheetCount +
    ' CSS · ' +
    d.inlineSvgCount +
    ' SVGs</span></div></div>';

  const colorsHtml =
    '<div class="swatch-grid">' +
    d.colors
      .map(
        (hex) =>
          '<div class="swatch"><span class="swatch-box" style="background:' +
          escapeHtml(hex) +
          '"></span><span>' +
          escapeHtml(hex) +
          '</span></div>'
      )
      .join('') +
    '</div>';

  container.innerHTML = fontsHtml + countsHtml + colorsHtml;
}

async function queryBestActiveTab() {
  const attempts = [
    { active: true, lastFocusedWindow: true },
    { active: true, currentWindow: true },
    { active: true },
  ];
  for (const query of attempts) {
    try {
      const tabs = await ext.tabs.query(query);
      if (tabs && tabs.length > 0 && tabs[0].id !== undefined) {
        return tabs[0];
      }
    } catch {}
  }
  return null;
}

async function executeCollector(tabId, knownGlobals) {
  let mainErr = null;
  try {
    const resMain = await ext.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: collectPageSignalsSync,
      args: [knownGlobals],
    });
    if (resMain && resMain[0] && resMain[0].result && resMain[0].result.url && !resMain[0].result.collectorError) {
      return resMain[0].result;
    }
    if (resMain && resMain[0] && resMain[0].result && resMain[0].result.collectorError) {
      mainErr = resMain[0].result.collectorError;
    }
  } catch (err) {
    mainErr = String(err && err.message ? err.message : err);
    if (/cannot access|permission|extensions gallery|webstore/i.test(mainErr)) {
      throw err;
    }
  }

  // Fallback to ISOLATED world (compatible with every mobile Chromium fork and Firefox)
  const resIso = await ext.scripting.executeScript({
    target: { tabId },
    func: collectPageSignalsSync,
    args: [knownGlobals],
  });
  if (resIso && resIso[0] && resIso[0].result) {
    if (resIso[0].result.collectorError) {
      throw new Error(resIso[0].result.collectorError);
    }
    return resIso[0].result;
  }
  if (mainErr) throw new Error(mainErr);
  return null;
}

async function scanActiveTab() {
  const container = document.getElementById('content');
  const hostLabel = document.getElementById('hostLabel');
  const speedEl = document.getElementById('scanSpeed');

  hostLabel.textContent = 'Scanning...';

  try {
    const tab = await queryBestActiveTab();
    if (!tab || !tab.id) {
      hostLabel.textContent = 'No active tab';
      container.innerHTML = '<div class="state-box">No active browser tab found.</div>';
      return;
    }

    const knownUrl = tab.url || tab.pendingUrl || '';
    if (isRestrictedBrowserUrl(knownUrl)) {
      hostLabel.textContent = 'Browser page';
      container.innerHTML =
        '<div class="state-box">Browser internal pages (chrome://, edge://) and extension stores cannot be inspected. Open any regular website to scan.</div>';
      return;
    }

    const sigRes = await fetch(ext.runtime.getURL('src/rules/signatures.json'));
    const signatures = await sigRes.json();
    const knownGlobals = Array.from(new Set(signatures.flatMap((s) => s.globalKeys || [])));

    const snapshot = await executeCollector(tab.id, knownGlobals);
    if (!snapshot || !snapshot.url) {
      hostLabel.textContent = 'Scan failed';
      container.innerHTML = '<div class="state-box">Unable to read page signals on this tab. Refresh the page and click Rescan.</div>';
      return;
    }

    try {
      hostLabel.textContent = new URL(snapshot.url).hostname || snapshot.url;
    } catch {
      hostLabel.textContent = snapshot.url;
    }

    currentReport = globalThis.StackRayDetector.runSignatureDetection(snapshot, signatures);
    if (speedEl) speedEl.textContent = currentReport.scanDurationMs + 'ms';
    renderReport();

    const headers = await fetchPublicHeaders(snapshot.url, tab.id);
    if (headers && Object.keys(headers).length > 0) {
      snapshot.headers = headers;
      currentReport = globalThis.StackRayDetector.runSignatureDetection(snapshot, signatures);
      renderReport();
    }
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    const isPermErr = /cannot access|permission|host|missing/i.test(msg);
    if (isPermErr && ext.permissions && ext.permissions.request) {
      hostLabel.textContent = 'Permission needed';
      container.innerHTML =
        '<div class="state-box"><div>Tap below to grant site inspection access on this browser.</div>' +
        '<div class="state-actions"><button id="grantPermBtn" type="button" class="btn-primary">Enable Site Inspection</button></div></div>';
      const grantBtn = document.getElementById('grantPermBtn');
      if (grantBtn) {
        grantBtn.addEventListener('click', async () => {
          try {
            const granted = await ext.permissions.request({ origins: ['http://*/*', 'https://*/*'] });
            if (granted) scanActiveTab();
          } catch {}
        });
      }
      return;
    }

    hostLabel.textContent = 'Restricted page';
    container.innerHTML =
      '<div class="state-box">Cannot inspect this page (' + escapeHtml(msg || 'Restricted tab') + ').</div>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      activeTabName = btn.dataset.tab;
      renderReport();
    });
  });

  document.getElementById('rescanBtn').addEventListener('click', scanActiveTab);
  scanActiveTab();
});
