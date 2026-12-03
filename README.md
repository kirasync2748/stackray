# StackRay

Fast, open-source **Manifest V3** browser extension for inspecting any website's technology stack, runtime speed metrics, HTTP security headers, SEO metadata, and design tokens — running 100% locally on **desktop and mobile browsers**.

---

## Features

| Tab | What StackRay Inspects |
| --- | --- |
| **Stack** | **144 offline signatures** across frameworks (React 17–19 Fiber, Next.js, Vue 3, Nuxt, SvelteKit, Astro, Angular, SolidJS, Qwik, htmx, Alpine.js, Laravel, Rails, Django, Blazor, Flutter Web), UI & CSS (Tailwind CSS v3/v4, UnoCSS, shadcn/ui, Radix, MUI, Chakra, AntD, Mantine), hosting & CDNs (Cloudflare, Vercel, Netlify, AWS, Fastly), CMS/commerce (WordPress, Shopify, Webflow, Wix), build tools (Vite, Turbopack, Rspack), and auth/analytics. |
| **Speed** | Protocol (`h2` / `h3`), Time to First Byte (TTFB), DOM Loaded time, DOM node count, and HTTPS verification. |
| **Headers** | Audits `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and public server response headers. |
| **Meta** | Inspects `<title>`, `<meta name="description">`, canonical URL, OpenGraph tags, robots directives, and JSON-LD schema count. |
| **Design** | Extracts active font families, HEX color swatches, and DOM script/stylesheet/SVG counts. |

---

## Installation

### From GitHub Releases (Recommended)
1. Download `stackray-0.0.1-chrome.zip` (or `stackray-0.0.1-firefox.zip`) and `SHA256SUMS.txt` from the [Releases](https://github.com/kirasync2748/stackray/releases) page.
2. Verify the archive checksum (optional):
   ```bash
   sha256sum -c SHA256SUMS.txt --ignore-missing
   ```
3. Extract the ZIP archive.
4. Open `edge://extensions` or `chrome://extensions`, enable **Developer mode**, and click **Load unpacked** targeting the extracted folder.

---

## Development, Testing & Release

Requires **Node.js 26+**.

```bash
npm install
npm test
npm run build
```

Running `npm run build` validates both manifests and generates:
- `release/stackray-0.0.1-chrome.zip`
- `release/stackray-0.0.1-firefox.zip`
- `release/SHA256SUMS.txt`

---

## Privacy

StackRay runs 100% locally on your device using minimal `activeTab` and `scripting` permissions. Read the full [Privacy Policy](PRIVACY.md).
