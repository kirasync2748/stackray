import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import JSZip from 'jszip';

const root = process.cwd();

const chromeManifestPath = path.join(root, 'manifest.chrome.json');
const firefoxManifestPath = path.join(root, 'manifest.firefox.json');
const signaturesPath = path.join(root, 'src', 'rules', 'signatures.json');

const chromeManifest = JSON.parse(fs.readFileSync(chromeManifestPath, 'utf8'));
const firefoxManifest = JSON.parse(fs.readFileSync(firefoxManifestPath, 'utf8'));
const signatures = JSON.parse(fs.readFileSync(signaturesPath, 'utf8'));

if (chromeManifest.manifest_version !== 3) {
  throw new Error('manifest.chrome.json must use manifest_version 3');
}
if (firefoxManifest.manifest_version !== 3) {
  throw new Error('manifest.firefox.json must use manifest_version 3');
}
if (!Array.isArray(signatures) || signatures.length < 80) {
  throw new Error('src/rules/signatures.json must contain valid signature entries');
}

for (const jsRel of ['src/detector.js', 'src/popup.js']) {
  const code = fs.readFileSync(path.join(root, jsRel), 'utf8');
  new vm.Script(code, { filename: jsRel });
}

const tagRef = process.env.GITHUB_REF_NAME || '';
const tagVersion = /^v?(\d+\.\d+\.\d+)$/.exec(tagRef)?.[1];
const version = tagVersion || chromeManifest.version;
const extSlug = 'stackray';

chromeManifest.version = version;
firefoxManifest.version = version;

const releaseDir = path.join(root, 'release');
fs.mkdirSync(releaseDir, { recursive: true });

const sharedFiles = [
  'src/popup.html',
  'src/popup.css',
  'src/popup.js',
  'src/detector.js',
  'src/rules/signatures.json',
  'icons/icon16.png',
  'icons/icon48.png',
  'icons/icon128.png',
  'PRIVACY.md',
  'LICENSE',
];

async function createPackageZip(targetManifest, zipFilename) {
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(targetManifest, null, 2));
  for (const relPath of sharedFiles) {
    const abs = path.join(root, relPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Missing required extension file: ${relPath}`);
    }
    zip.file(relPath, fs.readFileSync(abs));
  }
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  const outPath = path.join(releaseDir, zipFilename);
  fs.writeFileSync(outPath, buffer);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  console.log(`Built ${outPath} (${(buffer.byteLength / 1024).toFixed(1)} KB) sha256:${sha256}`);
  return { filename: zipFilename, sha256 };
}

const builtArtifacts = [
  await createPackageZip(chromeManifest, `${extSlug}-${version}-chrome.zip`),
  await createPackageZip(firefoxManifest, `${extSlug}-${version}-firefox.zip`),
];

const checksumsContent =
  builtArtifacts.map(({ filename, sha256 }) => `${sha256}  ${filename}`).join('\n') + '\n';
const checksumsPath = path.join(releaseDir, 'SHA256SUMS.txt');
fs.writeFileSync(checksumsPath, checksumsContent, 'utf8');
console.log(`Built ${checksumsPath}`);
