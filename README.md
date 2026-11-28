# Keemail Studio — Music Ecosystem

A central workspace connecting the independent Keemail music applications.

## Connected projects
- [Unique Synth](https://github.com/keemail-user/unique-synth) — image/code-to-music generator; sends generated audio to the Studio library.
- [Boxes Music Generator](https://github.com/keemail-user/boxes-music-generator) — browser DAW; imports Studio tracks and returns rendered WAV mixes.
- [DEAD WHEELS](https://github.com/keemail-user/dead-wheels) — music player; plays Studio tracks and can return its own uploaded tracks to the Studio library.

## Deploy
This is a static GitHub Pages site. In repository **Settings → Pages**, choose **GitHub Actions** as the source. The workflow deploys on pushes to `main`.

Expected URL: https://keemail-user.github.io/keemail-user-ecosystem/

## Current capabilities
- Responsive dashboard and application directory
- Browser-local audio library using IndexedDB, with upload, playback, search, delete and JSON index export
- Unique Synth audio handoff using an origin-checked `postMessage` protocol
- Boxes DAW integration: send Studio tracks into the DAW and receive rendered WAV mixes
- DEAD WHEELS integration: send Studio tracks to the player and send player tracks back to the Studio library

## DEAD WHEELS integration
Launch DEAD WHEELS from **Overview** or **Applications**. In **My music**, use **Send to DEAD WHEELS** on a track to add it to the player setlist. In DEAD WHEELS, use the ↗ control beside a playlist item to send that track back to **My music**.

## Shared transfer protocol
Connected apps use the `KME_*` `postMessage` message family. Receivers validate the exact parent origin, the sending window, message type, and audio Blob before importing. Audio is transferred as a Blob using browser structured cloning; it is not converted to base64. See [docs/KME-PROTOCOL.md](docs/KME-PROTOCOL.md).

## Hosting and storage boundaries
GitHub Pages serves static files only. Audio is stored in the current browser's IndexedDB and is not synced to other devices. The iframe transfer bridge shares audio only between apps open in the same browser session; accounts, cross-device synchronization, remote storage and a server API require a separately hosted backend.
