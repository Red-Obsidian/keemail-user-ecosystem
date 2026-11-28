# Keemail Studio private storage API

This Cloudflare Worker is the private server-side gateway between the public GitHub Pages site and the private Backblaze B2 bucket. The Backblaze key is stored only as a Cloudflare Worker secret. The browser receives short-lived (5-minute) S3 presigned upload/download URLs after authenticating.

## Required secrets

Set these in **Cloudflare Dashboard → Workers & Pages → keemail-studio-storage → Settings → Variables and Secrets → Add → Secret**:

- `B2_KEY_ID`: Backblaze application key ID
- `B2_APPLICATION_KEY`: Backblaze application key (secret)
- `STUDIO_LOGIN_PASSWORD`: a strong, unique password you choose for the Keemail Studio cloud connection
- `SESSION_SECRET`: a random secret of at least 32 bytes

Never put these values in GitHub, the website, this file, or a chat.

The non-secret endpoint, region, bucket, and allowed website origin are in `wrangler.toml`.

## Deploy

1. Install Node.js LTS.
2. Open a terminal in this folder.
3. Run `npm install`.
4. Run `npx wrangler login` and authorize your Cloudflare account.
5. Run `npx wrangler secret put B2_KEY_ID`, then paste the Backblaze key ID into your terminal prompt.
6. Run `npx wrangler secret put B2_APPLICATION_KEY`, then paste the Backblaze application key into your terminal prompt.
7. Run `npx wrangler secret put STUDIO_LOGIN_PASSWORD`, then enter a strong, unique password (do not reuse your Backblaze key).
8. Generate a random session secret and set it with `npx wrangler secret put SESSION_SECRET`. For PowerShell with Node installed, generate one using:
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
9. Run `npm run deploy`. Wrangler prints the Worker URL, usually `https://keemail-studio-storage.<your-subdomain>.workers.dev`.
10. In Keemail Studio → Settings → Cloud storage, paste that Worker URL and sign in with the password from step 7.

## Backblaze key permissions

Use a standard application key restricted to the `keemail-studio-private` bucket and the `music/` file-name prefix if you create a replacement key. It needs `listFiles`, `readFiles`, and `writeFiles`. For a bucket-restricted S3 key, Backblaze documents that `listAllBucketNames` may also be needed for SDK compatibility. This connector does not permanently delete objects.

## Backblaze bucket CORS

Because uploads/downloads use short-lived presigned URLs directly from the browser, configure the private bucket's S3 CORS policy to allow the exact origin `https://keemail-user.github.io`, the `GET`, `PUT`, and `HEAD` methods, and the `Content-Type` request header. Do not make the bucket public and do not use a wildcard origin.

For the standard Backblaze account console, the B2 CLI is the documented route for managing CORS. After installing the Backblaze B2 CLI and authorizing it with your account, save this as `cors-rules.json`:

```json
[
  {
    "corsRuleName": "keemailStudioWeb",
    "allowedOrigins": ["https://keemail-user.github.io"],
    "allowedOperations": ["S3 Put Object", "S3 Get Object", "S3 Head Object"],
    "allowedHeaders": ["content-type"],
    "maxAgeSeconds": 3600
  }
]
```

Then run this command in PowerShell from the folder containing that file:

```powershell
$corsRules = Get-Content ".\\cors-rules.json" -Raw
b2 bucket update --cors-rules $corsRules keemail-studio-private allPrivate
```

This updates the CORS rules and explicitly keeps the bucket private. If you already have custom CORS rules, merge them into the JSON array before applying it, because this command replaces the current rule set. See Backblaze's [CORS CLI guide](https://www.backblaze.com/docs/cloud-storage-enable-cors-with-the-cli).

## Security notes

- The Worker accepts browser API calls only from the configured GitHub Pages origin.
- Cloud login returns an HMAC-signed session token valid for 8 hours. The website keeps it in session storage, not in the repository.
- Backblaze credentials never leave the Worker.
- Upload/download links expire after 5 minutes.
- Login is a single-user password gate. Add a Cloudflare rate-limiting rule for `/api/login` before relying on it as an internet-facing login endpoint.
- The B2 bucket must remain private.
