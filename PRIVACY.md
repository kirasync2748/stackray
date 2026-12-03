# Privacy Policy — StackRay

**Effective Date:** 4th December 2026  
**Publisher:** `kirasync2748`  
**Source Repository:** https://github.com/kirasync2748/stackray

---

## 1. Zero Data Collection
StackRay does **not** collect, store, log, transmit, sell, or share any personal information, browsing history, visited URLs, cookies, IP addresses, or webpage contents.

## 2. 100% Local On-Device Inspection
All inspection steps — framework signature matching, runtime speed diagnostics, HTTP security header checks, SEO metadata parsing, and font/color extraction — run strictly inside your browser's local memory when you open the StackRay popup.

No data ever leaves your browser or gets sent to any external server.

## 3. Permissions Justification
StackRay adheres to the principle of least privilege under Manifest V3:

| Permission | Why It Is Required | When It Runs |
| --- | --- | --- |
| `activeTab` | Grants temporary, read-only access to the currently active tab to inspect DOM signals and public response headers. | Only when you explicitly click the StackRay toolbar icon. |
| `scripting` | Executes a local, read-only collector function (`collectPageSignalsSync`) on the active tab. | Only during an active scan or Rescan click. |
| `optional_host_permissions` *(Chrome/Edge)* / `optional_permissions` *(Firefox)* | Fallback permission requested only if a mobile browser fork restricts `activeTab` injection and you tap **Enable Site Inspection**. | Never requested automatically; opt-in only. |

## 4. No Background Tracking or Remote Code
- StackRay registers **no** persistent background service workers and monitors **no** tabs in the background.
- StackRay loads **no** remote JavaScript, WebAssembly, analytics SDKs, or external signature feeds.
- All 144 detection signatures are bundled offline inside `src/rules/signatures.json`, governed by the extension's strict Content Security Policy (`script-src 'self'; object-src 'self';`).

## 5. Open-Source Verification & Contact
The complete source code is publicly auditable at [github.com/kirasync2748/stackray](https://github.com/kirasync2748/stackray). Questions or privacy reports can be submitted via [GitHub Issues](https://github.com/kirasync2748/stackray/issues).
