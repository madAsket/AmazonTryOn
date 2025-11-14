# TryOn Amazon – Chrome Extension

Chrome extension built with Vue 3 + TypeScript + Vite that injects a tiny “Generate” control into Amazon product pages. It lets shoppers upload a personal photo once and then request Gemini Nano Banana (`gemini-2.5-flash-image`) to restyle the outfit according to the active catalog image.

## Features
- **Popup uploader** – lightweight Vue popup to add/replace/remove the on-device photo (8 MB limit). The photo plus its SHA-256 hash are stored in `chrome.storage.local`.
- **Amazon content script** – activates automatically on any `amazon.*` domain product page, locates the primary gallery image (`.a-dynamic-image/#landingImage`) and adds semi-transparent wand + refresh icon controls plus a status pill.
- **Gemini integration** – background service worker downloads the pressed image, sends Gemini prompt with both inline references, and swaps the gallery photo once the response arrives. Errors/status progress surface directly on the card.
- **Caching & toggles** – generated results are stored per `(userPhotoHash + productId + imageUrl)` so the button can instantly flip between original/generated shots or re-run the generation.
- **Configurable API key** – the popup now contains a secure local-only field where you can paste your Gemini API key (required before triggering generation).

## Getting Started

```bash
npm install
npm run build
```

The build step outputs everything into `dist/`. Load that folder via `chrome://extensions` → Enable **Developer mode** → **Load unpacked**.

## Development Notes
- `npm run dev` still runs the Vite dev server for the popup only; Chrome APIs are polyfilled with `localStorage` so basic styling work is possible in a browser tab.
- Background (`src/background/index.ts`) and content script (`src/content/index.ts`) are bundled as additional Rollup entries. File names stay deterministic (`background.js`, `content.js`) so the manifest can reference them directly.
- Gemini API key + model live in `src/shared/constants.ts`. Replace the key when rotating credentials.

## Workflow
1. Click the extension icon and upload a portrait/full-body photo.
2. Paste your personal Gemini API key in the popup and hit “Сохранить”.
3. Navigate to any Amazon product page (ES/DE/COM/etc). The main gallery image will show the small wand button.
4. Hit the wand to generate, watch the status badge, and use the circular arrows button to flip between original/generated renders.
