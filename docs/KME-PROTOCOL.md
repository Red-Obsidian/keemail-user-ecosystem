# Keemail Music Ecosystem Transfer Protocol

Version: 1.0

This protocol connects the static browser applications without a server. It uses `window.postMessage` and structured-cloned `Blob` objects.

## Message envelope

Every message has a `type` string and a `payload` object where applicable.

### Studio → app

```js
{
  type: "KME_LOAD_AUDIO",
  payload: {
    title: "Track title",
    audio: Blob,
    mimeType: "audio/wav",
    metadata: {}
  }
}
```

The receiving app validates the sender origin and source window, verifies that `audio` is a non-empty Blob, and imports it into its local working set.

### App → Studio

```js
{
  type: "KME_EXPORT_AUDIO",
  payload: {
    title: "Track title",
    audio: Blob,
    mimeType: "audio/wav",
    metadata: {}
  }
}
```

Studio accepts exports only from the expected iframe window and exact app origin. The Blob is then stored in the Studio browser's IndexedDB library.

### Optional readiness signal

```js
{ type: "KME_READY", app: "dead-wheels", version: "1.0" }
```

## Security requirements

- Use an exact target origin in every `postMessage` call; never use `*`.
- Validate `event.origin` against the known connected app origin.
- Validate `event.source` against the expected iframe or parent window.
- Validate the message type and payload shape.
- Accept audio only when it is a non-empty `Blob`.
- Treat titles and metadata as untrusted input; render titles as text, not HTML.
- Do not send credentials, access tokens, or secrets through this protocol.

## Current connections

| Application | Studio → app | App → Studio |
|---|---|---|
| Boxes Music Generator | `KME_LOAD_AUDIO` | `KME_EXPORT_AUDIO` |
| DEAD WHEELS | `KME_LOAD_AUDIO` | `KME_EXPORT_AUDIO` |
| Unique Synth | Generated audio handoff | Existing generator bridge |

## Storage boundary

Transfers happen between apps open in the same browser. Studio's IndexedDB is browser-local. This protocol does not provide cloud storage, cross-device sync, user accounts, or a remote API.
