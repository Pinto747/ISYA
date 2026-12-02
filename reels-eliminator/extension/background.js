// Seeds default settings on first install. All filtering happens in content.js.
const api = globalThis.browser || globalThis.chrome;
const DEFAULTS = { enabled: true, strict: true };

api.runtime.onInstalled.addListener(async () => {
  const current = await api.storage.local.get(Object.keys(DEFAULTS));
  const missing = {};
  for (const [k, v] of Object.entries(DEFAULTS)) if (current[k] === undefined) missing[k] = v;
  if (Object.keys(missing).length) await api.storage.local.set(missing);
});
