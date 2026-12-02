// Safari extension glue: loads settings, starts the shared filter, follows toggles live.
(function () {
  'use strict';
  const api = globalThis.browser || globalThis.chrome;
  const DEFAULTS = { enabled: true, strict: true };

  const engine = globalThis.ISYAReels.create(document, window);
  // Start blocking immediately with defaults so nothing slips through
  // during the few ms it takes to read storage.
  engine.start(DEFAULTS);

  api.storage.local.get(Object.keys(DEFAULTS)).then((stored) => {
    engine.set({ ...DEFAULTS, ...stored });
  }).catch(() => { /* keep defaults */ });

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const next = {};
    if (changes.enabled) next.enabled = changes.enabled.newValue;
    if (changes.strict) next.strict = changes.strict.newValue;
    engine.set(next);
  });
})();
