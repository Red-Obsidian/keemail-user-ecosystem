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

## Private Backblaze cloud storage

Keemail Studio connects directly from the browser to the private Backblaze B2 S3-compatible API. It uses the bucket `keemail-studio-private` in region `us-east-005` and stores objects under `music/`.

- Enter the Backblaze Application Key ID and Application Key in **Settings**.
- Credentials are held only in JavaScript memory for the current tab and are not saved in localStorage, sessionStorage, or the repository.
- Configure bucket CORS for the GitHub Pages origin before uploading or downloading.
- Connection verification writes a tiny, reusable marker object at `music/.keemail-connection-check`. This is intentional: Backblaze does not include S3 Head Bucket or List Objects in its supported S3 CORS operations, so those calls cannot reliably verify a connection from a browser. A successful marker upload proves that the key can reach this bucket and has the write permission required for backups.
- The browser keeps a local index of files uploaded through that browser. Files uploaded from another device will not automatically appear in this local list.
- Use a bucket-restricted read/write application key with a `music/` prefix. Do not use your master key.

Example S3 CORS rule (merge with existing rules rather than overwriting them):

```json
[
  {
    "corsRuleName": "keemailStudioBrowser",
    "allowedOrigins": ["https://keemail-user.github.io"],
    "allowedOperations": ["S3 Get Object", "S3 Put Object"],
    "allowedHeaders": ["*"],
    "maxAgeSeconds": 3600
  }
]
```

Backblaze reference: [S3-compatible API](https://www.backblaze.com/docs/cloud-storage-s3-compatible-api), [CORS rules](https://www.backblaze.com/docs/cloud-storage-cross-origin-resource-sharing-rules).
