import {
  S3Client,
  ListObjectsV2Command,
  PutObjectCommand,
  GetObjectCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const encoder = new TextEncoder();
const PREFIX = "music/";

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function reply(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function issueSession(env) {
  const payload = toBase64Url(encoder.encode(JSON.stringify({
    aud: "keemail-studio",
    exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60
  })));
  return payload + "." + toBase64Url(await hmac(payload, env.SESSION_SECRET));
}

async function isAuthorized(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7);
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const expected = toBase64Url(await hmac(parts[0], env.SESSION_SECRET));
  if (!safeEqual(parts[1], expected)) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    return payload.aud === "keemail-studio" && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function s3(env) {
  return new S3Client({
    region: env.B2_REGION,
    endpoint: env.B2_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.B2_KEY_ID,
      secretAccessKey: env.B2_APPLICATION_KEY
    }
  });
}

function cleanFilename(value) {
  const name = String(value || "audio-file").split(/[\\/]/).pop();
  return name.normalize("NFKC").replace(/[^a-zA-Z0-9._ -]/g, "_").replace(/\s+/g, "_").slice(0, 140) || "audio-file";
}

function validKey(key) {
  return typeof key === "string" && key.startsWith(PREFIX) && !key.includes("..");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!origin || origin !== env.ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/login" && request.method === "POST") {
        const body = await request.json();
        const submitted = String(body.password || "");
        if (!env.STUDIO_LOGIN_PASSWORD || !env.SESSION_SECRET ||
            !safeEqual(submitted, env.STUDIO_LOGIN_PASSWORD)) {
          return reply({ error: "Invalid password" }, 401, origin);
        }
        return reply({ token: await issueSession(env), expiresIn: 28800 }, 200, origin);
      }

      if (!(await isAuthorized(request, env))) {
        return reply({ error: "Authentication required" }, 401, origin);
      }

      if (url.pathname === "/api/me" && request.method === "GET") {
        return reply({ authenticated: true, bucket: env.B2_BUCKET }, 200, origin);
      }

      if (url.pathname === "/api/files" && request.method === "GET") {
        const result = await s3(env).send(new ListObjectsV2Command({
          Bucket: env.B2_BUCKET,
          Prefix: PREFIX,
          MaxKeys: 500
        }));
        const files = (result.Contents || []).map(item => ({
          key: item.Key,
          size: item.Size || 0,
          lastModified: item.LastModified ? item.LastModified.toISOString() : null
        }));
        return reply({ files, truncated: Boolean(result.IsTruncated) }, 200, origin);
      }

      if (url.pathname === "/api/uploads/sign" && request.method === "POST") {
        const body = await request.json();
        const size = Number(body.size || 0);
        if (!Number.isFinite(size) || size <= 0 || size > 500 * 1024 * 1024) {
          return reply({ error: "Files must be between 1 byte and 500 MB" }, 400, origin);
        }
        const contentType = String(body.contentType || "application/octet-stream").slice(0, 120);
        const key = PREFIX + crypto.randomUUID() + "-" + cleanFilename(body.filename);
        const command = new PutObjectCommand({
          Bucket: env.B2_BUCKET,
          Key: key,
          ContentType: contentType
        });
        const uploadUrl = await getSignedUrl(s3(env), command, { expiresIn: 300 });
        return reply({ key, uploadUrl, expiresIn: 300 }, 200, origin);
      }

      if (url.pathname === "/api/download" && request.method === "GET") {
        const key = url.searchParams.get("key");
        if (!validKey(key)) return reply({ error: "Invalid file key" }, 400, origin);
        const command = new GetObjectCommand({ Bucket: env.B2_BUCKET, Key: key });
        const downloadUrl = await getSignedUrl(s3(env), command, { expiresIn: 300 });
        return reply({ downloadUrl, expiresIn: 300 }, 200, origin);
      }

      return reply({ error: "Not found" }, 404, origin);
    } catch (error) {
      console.error("Storage API request failed:", error?.name || "Error");
      return reply({ error: "Storage request failed. Check Worker configuration and B2 key permissions." }, 500, origin);
    }
  }
};
