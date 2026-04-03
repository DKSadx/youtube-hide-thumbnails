// YouTube Hide — popup script

let allVideos = []; // [{ id, title, hiddenAt }] sorted newest first

async function load() {
  const data = await chrome.storage.local.get('hiddenVideos');
  const stored = data.hiddenVideos || {};
  allVideos = Object.entries(stored)
    .map(([id, meta]) => ({ id, title: meta.title || id, hiddenAt: meta.hiddenAt || 0 }))
    .sort((a, b) => b.hiddenAt - a.hiddenAt);
  render(document.getElementById('search').value);
}

function render(filter) {
  const q = filter.trim().toLowerCase();
  const visible = q
    ? allVideos.filter((v) => v.title.toLowerCase().includes(q))
    : allVideos;

  const countEl = document.getElementById('count');
  countEl.textContent = allVideos.length > 0 ? `${allVideos.length} hidden` : '';

  const list = document.getElementById('list');
  const empty = document.getElementById('empty');

  list.innerHTML = '';

  if (visible.length === 0) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  for (const video of visible) {
    const li = document.createElement('li');
    li.className = 'video-row';

    const title = document.createElement('span');
    title.className = 'video-title';
    title.textContent = video.title;
    title.title = video.title;

    const actions = document.createElement('div');
    actions.className = 'actions';

    const openBtn = document.createElement('button');
    openBtn.className = 'btn btn-open';
    openBtn.textContent = 'Open ↗';
    openBtn.addEventListener('click', () => {
      window.open(`https://www.youtube.com/watch?v=${video.id}`, '_blank');
    });

    const unhideBtn = document.createElement('button');
    unhideBtn.className = 'btn btn-unhide';
    unhideBtn.textContent = 'Unhide';
    unhideBtn.addEventListener('click', async () => {
      const data = await chrome.storage.local.get('hiddenVideos');
      const stored = data.hiddenVideos || {};
      delete stored[video.id];
      await chrome.storage.local.set({ hiddenVideos: stored });
      allVideos = allVideos.filter((v) => v.id !== video.id);
      render(document.getElementById('search').value);
    });

    actions.appendChild(openBtn);
    actions.appendChild(unhideBtn);
    li.appendChild(title);
    li.appendChild(actions);
    list.appendChild(li);
  }
}

document.getElementById('search').addEventListener('input', (e) => {
  render(e.target.value);
});

load();
