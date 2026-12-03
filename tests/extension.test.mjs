import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = process.cwd();

test('Chrome and Firefox manifests follow MV3 and short description rules', () => {
  const chrome = JSON.parse(fs.readFileSync(path.join(root, 'manifest.chrome.json'), 'utf8'));
  const firefox = JSON.parse(fs.readFileSync(path.join(root, 'manifest.firefox.json'), 'utf8'));

  for (const manifest of [chrome, firefox]) {
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, '0.0.1');
    assert.equal(manifest.action.default_popup, 'src/popup.html');
    assert.ok(manifest.description.length <= 60, `Description too long (${manifest.description.length})`);
    assert.ok(manifest.description.length >= 20);
  }
  assert.ok(Array.isArray(chrome.optional_host_permissions));
  assert.ok(Array.isArray(firefox.optional_permissions));
});

test('Extension assets and icons exist', () => {
  const required = [
    'icons/icon16.png',
    'icons/icon48.png',
    'icons/icon128.png',
    'src/popup.html',
    'src/popup.css',
    'src/popup.js',
    'src/detector.js',
    'src/rules/signatures.json',
    'PRIVACY.md',
    'RELEASE_NOTES.md',
  ];
  for (const rel of required) {
    assert.ok(fs.existsSync(path.join(root, rel)), `Missing file: ${rel}`);
  }
});

test('Signature rules compile cleanly and detect tech stacks accurately', () => {
  const signatures = JSON.parse(fs.readFileSync(path.join(root, 'src', 'rules', 'signatures.json'), 'utf8'));
  assert.ok(Array.isArray(signatures) && signatures.length >= 140);

  for (const sig of signatures) {
    for (const field of ['htmlPatterns', 'scriptPatterns', 'stylesheetPatterns', 'textPatterns']) {
      for (const pattern of sig[field] || []) {
        new RegExp(pattern, 'i');
      }
    }
  }

  const detectorCode = fs.readFileSync(path.join(root, 'src', 'detector.js'), 'utf8');
  const popupCode = fs.readFileSync(path.join(root, 'src', 'popup.js'), 'utf8');
  new vm.Script(popupCode, { filename: 'src/popup.js' });

  const ctx = {
    RegExp,
    Object,
    Array,
    Set,
    Map,
    JSON,
    Math,
    URL,
    String,
    Number,
    Boolean,
    console,
    performance,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.runInNewContext(detectorCode, ctx);

  const report = ctx.StackRayDetector.runSignatureDetection(
    {
      url: 'https://example.com',
      html: '<!doctype html><html><head><meta name="generator" content="Next.js" /></head><body><div id="__next"></div></body></html>',
      scripts: ['https://example.com/_next/static/chunks/main.js'],
      stylesheets: [],
      globals: ['__NEXT_DATA__', '__REACT_FIBER__'],
      cookies: [],
      headers: { server: 'cloudflare', 'strict-transport-security': 'max-age=31536000' },
      meta: { generator: 'Next.js' },
      inlineText: '',
    },
    signatures
  );

  const names = report.technologies.map((t) => t.name);
  assert.ok(names.includes('Next.js'));
  assert.ok(names.includes('React'));
  assert.ok(names.includes('Cloudflare'));
});
