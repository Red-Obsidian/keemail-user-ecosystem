# Architecture

- Static frontend hosted on GitHub Pages.
- Vanilla HTML, CSS, and JavaScript; no build step.
- IndexedDB stores audio Blobs locally.
- localStorage stores non-sensitive application URL preferences.
- Unique Synth integration uses a strict-origin `postMessage` contract.
- Boxes Music Generator and DEAD WHEELS are planned connectors.

GitHub Pages cannot host an API, database, user accounts, or secure server-side secrets. Add a separately hosted backend and object storage when cross-device sync or accounts are required. Never put API secrets in browser JavaScript.
