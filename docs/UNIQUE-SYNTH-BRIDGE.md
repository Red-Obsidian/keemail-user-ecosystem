# Unique Synth bridge

The ecosystem receives a user-triggered audio handoff via `postMessage`.

## Message contract

```js
window.parent.postMessage({
  type: "KME_IMPORT_AUDIO",
  payload: {
    title: "Generated track",
    audio: generatedAudioBlob,
    metadata: { tempo: 96, genre: "ambient", generator: "unique-synth" }
  }
}, ecosystemOrigin);
```

The audio field must be a Blob or File. Structured cloning transfers the Blob between browser windows without base64 encoding.

## Setup
1. Deploy Keemail Studio to GitHub Pages.
2. Deploy Unique Synth to GitHub Pages.
3. In Studio Settings, set the deployed Unique Synth URL.
4. Launch Unique Synth from Studio's Applications page.
5. Generate audio and click **Send to Keemail Studio**.

The receiving page checks the sender origin against the configured URL. Never use a wildcard target origin.

The handoff stores audio in this browser's IndexedDB. It is not cloud sync.
