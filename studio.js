// Synchronize the catalog, palette and site preview on the local editor server.
window.MorphStudio = (() => {
  const link = document.getElementById('project-theme');
  const local = location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname);
  const channel = local && 'BroadcastChannel' in window ? new BroadcastChannel('morph-kit-theme') : null;
  let state = null;
  let request = 0;
  let sheetReady = Promise.resolve();

  async function refresh() {
    if (!local) return;
    const serial = ++request;
    try {
      const response = await fetch('/api/palette', { cache: 'no-store' });
      if (!response.ok) return;
      const next = await response.json();
      if (serial !== request || typeof next.revision !== 'string') return;
      if (next.revision === state?.revision) return sheetReady;
      const previous = state;
      state = next;
      if (previous && link) {
        const url = new URL(link.href);
        url.searchParams.set('v', next.revision);
        sheetReady = new Promise(resolve => {
          function done() {
            link.removeEventListener('load', done);
            link.removeEventListener('error', done);
            resolve();
          }
          link.addEventListener('load', done);
          link.addEventListener('error', done);
          link.href = url;
        });
        await sheetReady;
      }
      if (next.revision === state.revision) window.dispatchEvent(new Event('morph-theme-change'));
    } catch { /* Static previews still use the saved stylesheet. */ }
  }

  async function save(change, revision) {
    if (!state) throw Error('Для сохранения запустите проект через npm start.');
    const response = await fetch('/api/palette', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ ...change, revision })
    });
    if (!response.ok) {
      const error = await response.json();
      if (response.status === 409) await refresh();
      throw Error(error.message || 'Не удалось сохранить тему.');
    }
    await refresh();
    channel?.postMessage('saved');
  }

  if (channel) channel.onmessage = refresh;
  if (local) {
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  return { ready: refresh(), get state() { return state; }, save, refresh };
})();
