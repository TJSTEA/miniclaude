three.js r187 (npm `three@0.187.0`), MIT licence (see LICENSE), checked in so the site needs no CDN.

- `three.module.js`, `three.core.js`: unchanged from `build/`.
- `OrbitControls.js`: from `examples/jsm/controls/`; its `from 'three'` import is rewritten to
  `./three.module.js` so no import map is needed and the CSP stays strict.

Update: `npm pack three@<version>`, copy the same files, repeat the rewrite.
