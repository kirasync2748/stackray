(function (global) {
  let compiledCache = null;

  function safeRegexList(list) {
    const out = [];
    for (let i = 0; i < (list || []).length; i++) {
      try {
        out.push(new RegExp(list[i], 'i'));
      } catch {}
    }
    return out;
  }

  function compileSignatures(signatures) {
    if (compiledCache && compiledCache.length === signatures.length) {
      return compiledCache;
    }
    compiledCache = signatures.map((sig) => ({
      sig,
      htmlRx: safeRegexList(sig.htmlPatterns),
      cssRx: safeRegexList(sig.cssPatterns),
      scriptRx: safeRegexList(sig.scriptPatterns),
      stylesheetRx: safeRegexList(sig.stylesheetPatterns),
      metaRx: (sig.metaPatterns || []).map((m) => {
        try {
          return { name: m.name.toLowerCase(), rx: new RegExp(m.pattern, 'i') };
        } catch {
          return null;
        }
      }).filter(Boolean),
      headerRx: (sig.headerPatterns || []).map((h) => {
        try {
          return { name: h.name.toLowerCase(), rx: new RegExp(h.pattern, 'i') };
        } catch {
          return null;
        }
      }).filter(Boolean),
    }));
    return compiledCache;
  }

  function runSignatureDetection(snapshot, signatures) {
    const start = performance.now();
    const compiled = compileSignatures(signatures);
    const sigMap = new Map(signatures.map((s) => [s.id, s]));
    const detected = new Map();

    const html = snapshot.htmlSnippet || '';
    const cssText = snapshot.cssText || '';
    const scripts = snapshot.scripts || [];
    const stylesheets = snapshot.stylesheets || [];
    const metas = snapshot.metas || {};
    const headers = snapshot.headers || {};
    const globalSet = new Set(snapshot.globals || []);

    for (const item of compiled) {
      const { sig, htmlRx, cssRx, scriptRx, stylesheetRx, metaRx, headerRx } = item;
      const evidence = [];

      for (const rx of htmlRx) {
        if (rx.test(html)) {
          evidence.push('DOM ' + rx.source);
          break;
        }
      }

      for (const rx of cssRx) {
        if (rx.test(cssText) || rx.test(html)) {
          evidence.push('CSS ' + rx.source);
          break;
        }
      }

      for (const rx of scriptRx) {
        const hit = scripts.find((s) => rx.test(s));
        if (hit) {
          evidence.push('Script ' + hit.slice(0, 56));
          break;
        }
      }

      for (const rx of stylesheetRx) {
        const hit = stylesheets.find((s) => rx.test(s));
        if (hit) {
          evidence.push('Stylesheet ' + hit.slice(0, 56));
          break;
        }
      }

      for (const mp of metaRx) {
        const val = metas[mp.name];
        if (val && mp.rx.test(val)) {
          evidence.push('Meta ' + mp.name + ': ' + val);
        }
      }

      for (const hp of headerRx) {
        const val = headers[hp.name];
        if (val && hp.rx.test(val)) {
          evidence.push('Header ' + hp.name + ': ' + val);
        }
      }

      if (sig.globalKeys) {
        for (const gk of sig.globalKeys) {
          if (globalSet.has(gk)) {
            evidence.push('Runtime ' + gk);
            break;
          }
        }
      }

      if (evidence.length > 0) {
        detected.set(sig.id, {
          id: sig.id,
          name: sig.name,
          category: sig.category,
          description: sig.description,
          confidence: evidence.length >= 2 || evidence.some((e) => e.startsWith('Header')) ? 'High' : 'Medium',
          evidence,
        });
      }
    }

    let added = true;
    while (added) {
      added = false;
      for (const tech of Array.from(detected.values())) {
        const sig = sigMap.get(tech.id);
        if (sig && Array.isArray(sig.implies)) {
          for (const impId of sig.implies) {
            if (!detected.has(impId)) {
              const impSig = sigMap.get(impId);
              if (impSig) {
                detected.set(impId, {
                  id: impSig.id,
                  name: impSig.name,
                  category: impSig.category,
                  description: impSig.description,
                  confidence: 'Medium',
                  evidence: ['Implied by ' + tech.name],
                });
                added = true;
              }
            }
          }
        }
      }
    }

    const securityHeaders = [
      'content-security-policy',
      'strict-transport-security',
      'x-frame-options',
      'x-content-type-options',
      'referrer-policy',
    ].map((h) => ({
      header: h,
      present: Boolean(headers[h]),
      value: headers[h] || '',
    }));

    return {
      url: snapshot.url,
      scanDurationMs: Number((performance.now() - start).toFixed(2)),
      technologies: Array.from(detected.values()).sort((a, b) =>
        a.confidence === b.confidence ? a.name.localeCompare(b.name) : a.confidence === 'High' ? -1 : 1
      ),
      headers,
      securityHeaders,
      performance: snapshot.performance || {
        protocol: 'HTTP/2',
        ttfbMs: 0,
        domLoadMs: 0,
        domNodes: 0,
        httpsSecure: /^https:/i.test(snapshot.url || ''),
      },
      meta: {
        title: snapshot.title || '',
        description: metas.description || '',
        canonical: snapshot.canonical || '',
        generator: metas.generator || '',
        ogTitle: metas['og:title'] || '',
        ogImage: metas['og:image'] || '',
        robots: metas.robots || 'index, follow',
        lang: snapshot.lang || '',
        jsonLdCount: snapshot.jsonLdCount || 0,
      },
      design: {
        fonts: snapshot.fonts || [],
        colors: snapshot.colors || [],
        inlineSvgCount: snapshot.inlineSvgCount || 0,
        scriptCount: scripts.length,
        stylesheetCount: stylesheets.length,
      },
    };
  }

  global.StackRayDetector = { runSignatureDetection };
})(globalThis);
