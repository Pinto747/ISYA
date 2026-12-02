const api = globalThis.browser || globalThis.chrome;
const DEFAULTS = { enabled: true, strict: true };
const enabledEl = document.getElementById('enabled');
const strictEl = document.getElementById('strict');
const statusEl = document.getElementById('status');

function render(s) {
  enabledEl.checked = s.enabled;
  strictEl.checked = s.strict;
  strictEl.disabled = !s.enabled;
  statusEl.textContent = s.enabled ? 'On: Reels are hidden' : 'Off: Instagram is unfiltered';
}

api.storage.local.get(Object.keys(DEFAULTS)).then((stored) => {
  const s = { ...DEFAULTS, ...stored };
  render(s);
  enabledEl.addEventListener('change', async () => {
    s.enabled = enabledEl.checked; render(s);
    await api.storage.local.set({ enabled: s.enabled });
  });
  strictEl.addEventListener('change', async () => {
    s.strict = strictEl.checked; render(s);
    await api.storage.local.set({ strict: s.strict });
  });
});
