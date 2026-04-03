# YouTube Hide — Extension Spec

## Overview

A Chrome extension (Manifest V3, plain JavaScript) that places a spoiler-prevention overlay on YouTube video thumbnails. The primary use case is marking already-watched videos on channel pages so their thumbnails and titles don't spoil future content.

---

## Core Behaviour

### Hiding a video

1. When the user hovers over any regular video thumbnail card, an **eye-slash icon** appears in the **top-left corner** of the thumbnail.
2. Clicking the icon marks the video as hidden:
   - The video ID and title (captured from the DOM at click time) are saved to `chrome.storage.local`.
   - An overlay is immediately applied to the card.
3. The page **layout does not shift** — the card occupies the same space it always did.

### The overlay

- Covers: **thumbnail image** and **video title text** (both blurred/darkened).
- Does NOT cover: channel name, view count, duration, upload date.
- Visual style: CSS `backdrop-filter: blur(...)` + dark semi-transparent layer over the thumbnail area; title text replaced with a blurred version or hidden via CSS.
- A centred **eye-slash icon** is displayed on the overlay to indicate the card is hidden and to serve as the unhide trigger.

### Unhiding a video

- **On the page:** Clicking the eye-slash icon on the overlay permanently removes the video from the hidden list and restores the card to its normal state.
- **Via popup:** Each entry in the popup list has an unhide button.
- There is no "peek" / temporary reveal. Clicking always fully unhides (removes from storage).

---

## Where It Applies

| Context | Applies |
|---|---|
| Homepage feed | Yes |
| Search results | Yes |
| Sidebar / Up Next (watch page) | Yes |
| Channel `/videos` tab | Yes (primary use case) |
| YouTube Shorts | **No** |
| Shorts shelf on homepage | **No** |

---

## Video Identity

- Videos are identified by their **video ID** (the `v=` param, e.g. `dQw4w9WgXcQ`).
- Hiding is **global** — if a video is hidden, it is overlaid wherever it appears on YouTube.
- The title is stored alongside the ID at hide time (captured from the card's DOM). Titles may be truncated (YouTube truncates them in the DOM) — this is acceptable.

---

## Storage

- **Engine:** `chrome.storage.local` (no cross-device sync, no size concerns).
- **Schema:**
  ```json
  {
    "hiddenVideos": {
      "VIDEO_ID": {
        "title": "Video title string",
        "hiddenAt": 1711584000000
      }
    }
  }
  ```
- On hide: write `{ title, hiddenAt: Date.now() }` under the video ID key.
- On unhide: delete the key.

---

## Content Script Architecture

### Entry point

Single content script (`content.js`) injected on `youtube.com/*`.

### Initialisation

1. Load the full `hiddenVideos` map from `chrome.storage.local` into memory (a `Map<videoId, {title}>`).
2. Run `processAllCards()` to overlay any already-hidden videos present in the initial DOM.
3. Attach a `MutationObserver` on `document.body` (subtree, childList) to catch:
   - Infinite-scroll new cards.
   - SPA navigation injecting new page content.
4. Also listen to `document.addEventListener('yt-navigate-finish', processAllCards)` for YouTube's SPA navigation events.

### MutationObserver strategy

- On each mutation batch, call `processAddedNodes(mutations)`:
  - Walk added nodes, find video renderer elements.
  - For each, extract video ID and either apply overlay or inject hide icon (if not already processed).
- Debounce to a single `requestAnimationFrame` to batch rapid DOM mutations.

### Targeting YouTube's DOM

YouTube uses Polymer web components. Target these element types:

| Element tag | Context |
|---|---|
| `ytd-rich-item-renderer` | Homepage grid |
| `ytd-video-renderer` | Search results |
| `ytd-compact-video-renderer` | Sidebar / Up Next |
| `ytd-grid-video-renderer` | Channel video grid |

For each renderer element:
- Extract video ID: find the first `a[href*="/watch?v="]` and parse the `v` param.
- Extract title: query `#video-title` or `yt-formatted-string#video-title`.
- The thumbnail container: `#thumbnail` or `ytd-thumbnail` within the renderer.

Skip elements that have already been processed (stamp with a `data-yh-processed` attribute).

### Hide icon injection

On `mouseenter` of an unprocessed, non-hidden renderer:
- Inject `<button class="yh-hide-btn">` absolutely positioned at top-left of the thumbnail container.
- On `mouseleave`, remove the button (or hide it via CSS).
- On click: call `hideVideo(videoId, title)`.

On `mouseenter` of a hidden renderer's overlay:
- The eye-slash icon is always visible (it is part of the permanent overlay, not injected on hover).

### `hideVideo(videoId, title)`

1. Add to in-memory map.
2. Write to `chrome.storage.local`.
3. Apply overlay to all currently visible renderer elements matching this video ID.

### `unhideVideo(videoId)`

1. Remove from in-memory map.
2. Delete from `chrome.storage.local`.
3. Remove overlay from all matching visible renderer elements.

### Overlay application

For each renderer element being overlaid:

```
renderer
  └── ytd-thumbnail (or #thumbnail)
        └── [inject] div.yh-overlay   ← covers thumbnail
  └── #video-title / yt-formatted-string
        └── [add class] yh-title-hidden  ← CSS blurs/hides title
```

The overlay `div.yh-overlay` contains a centred eye-slash SVG icon button. Clicking it calls `unhideVideo(videoId)`.

### Flash of content

Newly injected thumbnails will be briefly visible before the MutationObserver fires. This is **acceptable** — no pre-hiding CSS injection is used.

---

## Extension Popup

File: `popup.html` / `popup.js`

### Layout

```
+--------------------------------+
| YouTube Hide          [42 hidden]|
+--------------------------------+
| [search/filter input]          |
+--------------------------------+
| Video Title (truncated)        |
| [Open ↗]  [Unhide]             |
+--------------------------------+
| Video Title 2                  |
| [Open ↗]  [Unhide]             |
+--------------------------------+
| ...                            |
+--------------------------------+
```

### Behaviour

- Reads full `hiddenVideos` map from `chrome.storage.local`.
- Renders a scrollable list sorted by `hiddenAt` descending (most recently hidden first).
- **Open ↗**: opens `https://www.youtube.com/watch?v=VIDEO_ID` in a new tab.
- **Unhide**: removes the entry from storage and removes it from the list in real time. Does NOT automatically un-overlay cards on the current tab (the tab's content script listens to `chrome.storage.onChanged` and handles that).

### Storage change listener (content script)

The content script listens to `chrome.storage.onChanged` to react to unhides triggered from the popup:
```js
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  // diff changes.hiddenVideos to find removed IDs, then unhideVideo() each
});
```

---

## File Structure

```
youtube-hide/
├── manifest.json
├── content.js          # MutationObserver, overlay logic
├── content.css         # Overlay styles, hide button styles
├── popup.html
├── popup.js
├── popup.css
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## manifest.json (key fields)

```json
{
  "manifest_version": 3,
  "name": "YouTube Hide",
  "version": "1.0.0",
  "permissions": ["storage"],
  "host_permissions": ["https://www.youtube.com/*"],
  "content_scripts": [
    {
      "matches": ["https://www.youtube.com/*"],
      "js": ["content.js"],
      "css": ["content.css"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_popup": "popup.html",
    "default_icon": { "48": "icons/icon48.png" }
  }
}
```

---

## CSS Approach

```css
/* Hide button: visible on renderer hover */
ytd-rich-item-renderer:hover .yh-hide-btn,
ytd-video-renderer:hover .yh-hide-btn,
ytd-compact-video-renderer:hover .yh-hide-btn,
ytd-grid-video-renderer:hover .yh-hide-btn {
  display: flex;
}

/* Overlay on thumbnail */
.yh-overlay {
  position: absolute;
  inset: 0;
  z-index: 100;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

/* Title blur */
.yh-title-hidden {
  filter: blur(6px);
  user-select: none;
  pointer-events: none;
}
```

---

## Known Limitations & Edge Cases

| Issue | Handling |
|---|---|
| YouTube DOM updates break selectors | Use multiple fallback selectors; target stable IDs (`#video-title`, `#thumbnail`) over class names |
| Same video ID appears multiple times on page | Process all matching renderer elements — overlay/un-overlay all of them |
| Card re-rendered by YouTube after SPA nav | `data-yh-processed` attribute gets removed with the old DOM; new nodes are picked up by the observer |
| Shorts appearing in homepage shelf | Detect by checking renderer tag name; skip `ytd-reel-item-renderer` and `ytd-shorts` |
| Video ID missing from anchor (e.g. pre-roll ad tiles) | Skip silently if no `v=` param found |
| `chrome.storage.local` write errors | Log to console, do not surface to user — hiding still works in-memory for the session |
