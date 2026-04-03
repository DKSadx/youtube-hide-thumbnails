// YouTube Hide — content script

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

/** In-memory map: videoId → { title: string, hiddenAt: number } */
const hiddenVideos = new Map();

async function loadHiddenVideos() {
  const data = await chrome.storage.local.get('hiddenVideos');
  const stored = data.hiddenVideos || {};
  hiddenVideos.clear();
  for (const [id, meta] of Object.entries(stored)) {
    hiddenVideos.set(id, meta);
  }
}

async function saveHiddenVideo(id, title) {
  hiddenVideos.set(id, { title, hiddenAt: Date.now() });
  const data = await chrome.storage.local.get('hiddenVideos');
  const stored = data.hiddenVideos || {};
  stored[id] = hiddenVideos.get(id);
  await chrome.storage.local.set({ hiddenVideos: stored });
}

async function deleteHiddenVideo(id) {
  hiddenVideos.delete(id);
  const data = await chrome.storage.local.get('hiddenVideos');
  const stored = data.hiddenVideos || {};
  delete stored[id];
  await chrome.storage.local.set({ hiddenVideos: stored });
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

const RENDERER_TAGS = [
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
];

const RENDERER_SELECTOR = RENDERER_TAGS.join(',');

// Inline SVG eye-slash icon (Heroicons outline style)
const EYE_SLASH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"
  viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8
    a18.45 18.45 0 0 1 5.06-5.94"/>
  <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8
    a18.5 18.5 0 0 1-2.16 3.19"/>
  <line x1="1" y1="1" x2="23" y2="23"/>
</svg>`;

function getVideoId(renderer) {
  const anchor = renderer.querySelector('a[href*="/watch?v="]');
  if (!anchor) return null;
  try {
    const url = new URL(anchor.href);
    return url.searchParams.get('v') || null;
  } catch {
    return null;
  }
}

function getTitle(renderer) {
  const el =
    renderer.querySelector('#video-title') ||
    renderer.querySelector('yt-formatted-string#video-title');
  return el ? el.textContent.trim() : '';
}

function getThumbnailContainer(renderer) {
  return renderer.querySelector('ytd-thumbnail') || renderer.querySelector('#thumbnail');
}

function isShorts(renderer) {
  return !!(
    renderer.closest('ytd-reel-item-renderer') ||
    renderer.querySelector('ytd-reel-item-renderer') ||
    renderer.closest('[is-shorts]') ||
    renderer.tagName.toLowerCase() === 'ytd-reel-item-renderer'
  );
}

// ---------------------------------------------------------------------------
// Card setup (hover button)
// ---------------------------------------------------------------------------

function setupRenderer(renderer) {
  if (isShorts(renderer)) return;

  const videoId = getVideoId(renderer);
  if (!videoId) return;

  if (renderer.dataset.yhProcessed) {
    if (renderer.dataset.yhVideoId === videoId) return;
    // Renderer reused for a different video — clean up inline (not via removeOverlay, which recurses)
    const thumb = getThumbnailContainer(renderer);
    if (thumb) thumb.querySelector('.yh-overlay')?.remove();
    const titleEl =
      renderer.querySelector('#video-title') ||
      renderer.querySelector('yt-formatted-string#video-title');
    if (titleEl) titleEl.classList.remove('yh-title-hidden');
    delete renderer.dataset.yhProcessed;
  }

  renderer.dataset.yhProcessed = '1';
  renderer.dataset.yhVideoId = videoId;

  // If already hidden, apply overlay immediately (handles page load + SPA nav)
  if (hiddenVideos.has(videoId)) {
    applyOverlay(renderer, videoId);
    return;
  }

  // Inject hide button on hover
  const thumb = getThumbnailContainer(renderer);
  if (!thumb) return;

  let btn = null;

  renderer.addEventListener('mouseenter', () => {
    const vid = getVideoId(renderer);
    if (!vid || hiddenVideos.has(vid)) return; // overlay already handles hidden state
    if (btn) return;
    btn = document.createElement('button');
    btn.className = 'yh-hide-btn';
    btn.title = 'Hide this video';
    btn.innerHTML = EYE_SLASH_SVG;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      hideVideo(getVideoId(renderer), getTitle(renderer));
    });
    thumb.appendChild(btn);
  });

  renderer.addEventListener('mouseleave', () => {
    if (btn) { btn.remove(); btn = null; }
  });
}

// ---------------------------------------------------------------------------
// Hide / Unhide
// ---------------------------------------------------------------------------

function hideVideo(videoId, title) {
  saveHiddenVideo(videoId, title);
  // Apply to all visible renderers with this video ID
  document.querySelectorAll(RENDERER_SELECTOR).forEach((r) => {
    if (getVideoId(r) === videoId) applyOverlay(r, videoId);
  });
}

function unhideVideo(videoId) {
  deleteHiddenVideo(videoId);
  document.querySelectorAll(RENDERER_SELECTOR).forEach((r) => {
    if (getVideoId(r) === videoId) removeOverlay(r);
  });
}

function applyOverlay(renderer, videoId) {
  const thumb = getThumbnailContainer(renderer);
  if (!thumb || thumb.querySelector('.yh-overlay')) return;

  // Ensure thumbnail container is relatively positioned
  if (getComputedStyle(thumb).position === 'static') {
    thumb.style.position = 'relative';
  }

  const overlay = document.createElement('div');
  overlay.className = 'yh-overlay';
  overlay.innerHTML = EYE_SLASH_SVG;
  overlay.title = 'Click to unhide';
  overlay.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    unhideVideo(videoId);
  });
  thumb.appendChild(overlay);

  // Blur the title
  const titleEl =
    renderer.querySelector('#video-title') ||
    renderer.querySelector('yt-formatted-string#video-title');
  if (titleEl) titleEl.classList.add('yh-title-hidden');
}

function removeOverlay(renderer) {
  const thumb = getThumbnailContainer(renderer);
  if (thumb) {
    thumb.querySelector('.yh-overlay')?.remove();
    if (thumb.style.position === 'relative') thumb.style.position = '';
  }
  const titleEl =
    renderer.querySelector('#video-title') ||
    renderer.querySelector('yt-formatted-string#video-title');
  if (titleEl) titleEl.classList.remove('yh-title-hidden');

  // Reset processed flag so hover button can be re-attached
  delete renderer.dataset.yhProcessed;
  setupRenderer(renderer);
}

// ---------------------------------------------------------------------------
// Process cards
// ---------------------------------------------------------------------------

function processAllCards() {
  document.querySelectorAll(RENDERER_SELECTOR).forEach(setupRenderer);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

async function init() {
  await loadHiddenVideos();
  processAllCards();

  // SPA navigation (YouTube fires this on every page change)
  document.addEventListener('yt-navigate-finish', processAllCards);

  // Infinite scroll + dynamic card injection
  let rafPending = false;
  const observer = new MutationObserver(() => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      processAllCards();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // React to storage changes from popup or other tabs
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.hiddenVideos) return;
    const prev = changes.hiddenVideos.oldValue || {};
    const next = changes.hiddenVideos.newValue || {};

    for (const id of Object.keys(prev)) {
      if (!next[id]) {
        hiddenVideos.delete(id);
        document.querySelectorAll(RENDERER_SELECTOR).forEach((r) => {
          if (getVideoId(r) === id) removeOverlay(r);
        });
      }
    }
    for (const id of Object.keys(next)) {
      if (!prev[id]) {
        hiddenVideos.set(id, next[id]);
        document.querySelectorAll(RENDERER_SELECTOR).forEach((r) => {
          if (getVideoId(r) === id) applyOverlay(r, id);
        });
      }
    }
  });
}

init();
