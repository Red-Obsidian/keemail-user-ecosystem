# Keemail Studio — Music Ecosystem

A public central workspace connecting the independent Keemail music applications.

## Connected projects
- [Unique Synth](https://github.com/keemail-user/unique-synth) — image/code-to-music generator (first integration)
- [Boxes Music Generator](https://github.com/keemail-user/boxes-music-generator) — browser DAW (planned connector)
- [DEAD WHEELS](https://github.com/keemail-user/dead-wheels) — music player/library (planned connector)

## Deploy
This is a static GitHub Pages site. In repository **Settings → Pages**, choose **GitHub Actions** as the source. The workflow deploys on pushes to `main`.

Expected URL: https://keemail-user.github.io/keemail-user-ecosystem/

## Current capabilities
- Responsive professional dashboard and app directory
- Local audio library using IndexedDB, with upload, playback, search and delete
- Unique Synth handoff receiver using an origin-checked `postMessage` protocol
- GitHub Pages deployment workflow

## Hosting boundaries
GitHub Pages serves static files only. This first version stores audio in the current browser and does not provide accounts, cloud sync, remote storage, or an API. Those require a separately hosted backend.

## Unique Synth integration
See [docs/UNIQUE-SYNTH-BRIDGE.md](docs/UNIQUE-SYNTH-BRIDGE.md). Configure the deployed Unique Synth URL in Settings, open it from the embedded app launcher, generate audio, and use its **Send to Keemail Studio** action.
