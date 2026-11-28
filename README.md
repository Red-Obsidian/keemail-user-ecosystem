# Keemail Studio — Music Ecosystem

A central workspace connecting the independent Keemail music applications.

## Connected projects
- [Unique Synth](https://github.com/keemail-user/unique-synth) — image/code-to-music generator; sends generated audio to the Studio library.
- [Boxes Music Generator](https://github.com/keemail-user/boxes-music-generator) — browser DAW; imports Studio tracks and returns rendered WAV mixes.
- [DEAD WHEELS](https://github.com/keemail-user/dead-wheels) — music player/library; integration planned.

## Deploy
This is a static GitHub Pages site. In repository **Settings → Pages**, choose **GitHub Actions** as the source. The workflow deploys on pushes to `main`.

Expected URL: https://keemail-user.github.io/keemail-user-ecosystem/

## Current capabilities
- Responsive dashboard and application directory
- Browser-local audio library using IndexedDB, with upload, playback, search, delete and JSON index export
- Unique Synth audio handoff using an origin-checked `postMessage` protocol
- Boxes DAW integration: open Boxes inside Studio, send library audio into its timeline, and receive exported WAV mixes back into the library

## Boxes integration
Launch Boxes from **Overview** or **Applications**. In **My music**, use **Send to Boxes** on a track to import it into the DAW. In Boxes, choose **Mix WAV** to send the rendered mix back to Keemail Studio. Both directions use a strict parent-origin check and browser `postMessage` Blob transfer; no base64 conversion is used.

## Hosting and storage boundaries
GitHub Pages serves static files only. Audio is stored in the current browser's IndexedDB and is not synced to other devices. Accounts, cross-device synchronization, remote storage and a server API require a separately hosted backend.
