# YouTube Hide

A Chrome extension that lets you hide YouTube video thumbnails and titles to prevent spoilers.

## Features

- **Hover to hide** — an eye-slash button appears on any video thumbnail when you hover over it
- **Overlay on hidden videos** — thumbnail is covered and title is blurred; click the overlay to unhide
- **Popup panel** — view all hidden videos, search by title, open in a new tab, or unhide individually
- **Persistent storage** — hidden videos survive page reloads and browser restarts via `chrome.storage.local`
- **SPA-aware** — works across YouTube's single-page navigation and infinite scroll
- **Shorts-safe** — Shorts are intentionally excluded from hiding

## Installation

This extension is not published to the Chrome Web Store. Load it manually:

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked** and select this repository folder

## Usage

- **Hide a video** — hover over any thumbnail and click the eye-slash button that appears
- **Unhide from page** — click the blurred overlay on a hidden video
- **Manage hidden videos** — click the extension icon in the toolbar to open the popup

## Project Structure

```
manifest.json       Extension manifest (MV3)
content.js          Content script — injects hide buttons and overlays
content.css         Styles for hide button, overlay, and blurred titles
popup.html          Popup UI markup
popup.js            Popup logic — lists, searches, and manages hidden videos
popup.css           Popup styles
icons/              Extension icons (16×16, 48×48, 128×128)
```

## Permissions

| Permission | Reason |
|---|---|
| `storage` | Persist the list of hidden videos locally |
| `host_permissions: youtube.com` | Inject the content script on YouTube pages |

No data is sent to any server. Everything stays in your browser.
