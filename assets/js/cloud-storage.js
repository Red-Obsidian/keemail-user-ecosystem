/* Direct Backblaze B2 S3-compatible browser client.
   Credentials exist only in this page's JavaScript memory; never persist them. */
import { S3Client, PutObjectCommand, GetObjectCommand } from "https://esm.sh/@aws-sdk/client-s3@3.850.0?bundle";

(() => {
  const $ = id => document.getElementById(id);
  const keyIdInput = $("b2KeyId");
  const appKeyInput = $("b2ApplicationKey");
  const statusEl = $("cloudConnectionStatus");
  const filesEl = $("cloudFiles");
  const uploadStatus = $("cloudUploadStatus");
  const uploadInput = $("cloudUploadInput");
  const uploadButton = $("cloudUploadButton");
  const backupButton = $("cloudBackupLibrary");
  const refreshButton = $("cloudRefresh");
  const connectButton = $("cloudConnect");
  const disconnectButton = $("cloudDisconnect");

  const REGION = "us-east-005";
  const ENDPOINT = "https://s3.us-east-005.backblazeb2.com";
  const BUCKET = "keemail-studio-private";
  const PREFIX = "music/";
  const INDEX_KEY = "keemail.b2.uploadIndex";
  let client = null;

  function notify(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function setStatus(message, connected = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("ready", connected);
    uploadStatus.textContent = connected
      ? "Connected to Backblaze B2 · credentials held in this tab only."
      : "Connect in Settings to begin.";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function readIndex() {
    try { return JSON.parse(localStorage.getItem(INDEX_KEY) || "[]"); }
    catch { return []; }
  }

  function saveIndex(items) {
    localStorage.setItem(INDEX_KEY, JSON.stringify(items.slice(0, 500)));
  }

  function prettySize(bytes) {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  function renderFiles() {
    const files = readIndex();
    if (!files.length) {
      filesEl.className = "empty";
      filesEl.innerHTML = "<b>No cloud uploads recorded in this browser</b><p>Upload a file here and it will appear in this list. This direct browser connection does not provide remote bucket browsing.</p>";
      return;
    }
    filesEl.className = "cloud-file-list";
    filesEl.innerHTML = files.map((file, i) =>
      '<div class="cloud-file"><span class="cloud-file-icon">♫</span><div class="cloud-file-name"><b>' +
      escapeHtml(file.name) + '</b><small>' + prettySize(file.size) + ' · ' +
      escapeHtml(new Date(file.uploadedAt).toLocaleDateString()) +
      '</small></div><button class="secondary" data-cloud-download="' + i + '">Download</button></div>'
    ).join("");
  }

  function requireClient() {
    if (!client) throw new Error("Enter your Backblaze keys and connect in Settings first.");
    return client;
  }

  function explainError(error) {
    const code = error?.name || error?.Code || "";
    const message = error?.message || String(error);
    if (/InvalidAccessKeyId|InvalidToken/i.test(code + " " + message)) return "Backblaze rejected the Application Key ID. Check that you copied the Key ID correctly.";
    if (/SignatureDoesNotMatch|AccessDenied|Forbidden/i.test(code + " " + message)) return "Backblaze denied access. Check the Application Key secret, bucket access, and Read/Write permissions.";
    if (/NoSuchBucket|NotFound/i.test(code + " " + message)) return "The bucket was not found or this key cannot access it. Check the bucket name and region.";
    if (/Failed to fetch|NetworkError|CORS|fetch/i.test(message)) return "The browser could not reach Backblaze. Check the bucket CORS rule for https://keemail-user.github.io and allow S3 Get Object and S3 Put Object, with allowedHeaders set to [\"*\"].";
    return message;
  }

  async function connect() {
    const accessKeyId = keyIdInput.value.trim();
    const secretAccessKey = appKeyInput.value.trim();
    if (!accessKeyId || !secretAccessKey) {
      notify("Enter both your Backblaze Application Key ID and Application Key.");
      return;
    }
    connectButton.disabled = true;
    connectButton.textContent = "Connecting…";
    try {
      const candidate = new S3Client({
        region: REGION,
        endpoint: ENDPOINT,
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
        maxAttempts: 2,
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED"
      });
      // Backblaze does not allow S3 Head Bucket in browser CORS rules. Verify credentials
      // with a tiny, repeatable object write under music/ instead. This requires the
      // same write permission the backup feature needs and does not expose the key.
      await candidate.send(new PutObjectCommand({
        Bucket: BUCKET,
        Key: PREFIX + ".keemail-connection-check",
        Body: new Blob(["Keemail Studio connection verified."]),
        ContentType: "text/plain"
      }));
      client = candidate;
      keyIdInput.value = "";
      appKeyInput.value = "";
      setStatus("Verified · Backblaze accepted the key and bucket access", true);
      notify("Backblaze connection verified successfully.");
    } catch (error) {
      client = null;
      setStatus("Connection failed · " + explainError(error));
      uploadStatus.textContent = explainError(error);
      notify("Backblaze connection failed: " + explainError(error));
    } finally {
      connectButton.disabled = false;
      connectButton.textContent = "Connect";
    }
  }

  async function uploadFiles() {
    if (!client) return notify("Connect Backblaze in Settings first.");
    const files = Array.from(uploadInput.files || []);
    if (!files.length) return;
    uploadButton.disabled = true;
    let completed = 0;
    const index = readIndex();
    try {
      for (const file of files) {
        if (file.size > 500 * 1024 * 1024) {
          throw new Error(file.name + " is larger than the 500 MB per-file limit.");
        }
        uploadStatus.textContent = "Uploading " + file.name + " (" + (completed + 1) + "/" + files.length + ")…";
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180) || "audio-file";
        const key = PREFIX + crypto.randomUUID() + "-" + safeName;
        await requireClient().send(new PutObjectCommand({
          Bucket: BUCKET,
          Key: key,
          Body: file,
          ContentType: file.type || "application/octet-stream"
        }));
        index.unshift({
          key,
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          uploadedAt: new Date().toISOString()
        });
        completed++;
        saveIndex(index);
        renderFiles();
      }
      setStatus("Connected · " + completed + " file(s) uploaded", true);
      notify(completed + " file(s) uploaded to your private Backblaze bucket.");
    } catch (error) {
      uploadStatus.textContent = explainError(error);
      notify("Upload failed: " + explainError(error));
    } finally {
      uploadButton.disabled = false;
      uploadInput.value = "";
      if (completed === files.length && completed) uploadStatus.textContent = "Upload complete · files stored in private B2.";
    }
  }

  async function backupLibrary() {
    if (!client) return notify("Verify your Backblaze connection in Settings first.");
    if (!window.KeemailDB?.all) return notify("Keemail's local music library is unavailable in this page.");
    backupButton.disabled = true;
    let uploaded = 0;
    try {
      const assets = await window.KeemailDB.all();
      const audioAssets = assets.filter(asset => asset?.blob instanceof Blob && asset.blob.size);
      if (!audioAssets.length) {
        uploadStatus.textContent = "Your Keemail library has no stored audio to back up yet.";
        return notify("No locally stored Keemail audio was found.");
      }
      const index = readIndex();
      for (const asset of audioAssets) {
        const baseName = (asset.title || asset.name || "audio-" + asset.id)
          .replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 150) || "audio";
        const key = PREFIX + "library/" + encodeURIComponent(asset.id) + "-" + baseName;
        uploadStatus.textContent = "Backing up " + baseName + " (" + (uploaded + 1) + "/" + audioAssets.length + ")…";
        await requireClient().send(new PutObjectCommand({
          Bucket: BUCKET,
          Key: key,
          Body: asset.blob,
          ContentType: asset.mimeType || asset.blob.type || "application/octet-stream"
        }));
        const entry = {
          key,
          name: asset.title || asset.name || baseName,
          size: asset.blob.size,
          type: asset.mimeType || asset.blob.type || "application/octet-stream",
          uploadedAt: new Date().toISOString(),
          source: asset.source || "keemail-library",
          assetId: asset.id
        };
        const existing = index.findIndex(item => item.key === key);
        if (existing >= 0) index.splice(existing, 1);
        index.unshift(entry);
        saveIndex(index);
        uploaded++;
      }
      renderFiles();
      uploadStatus.textContent = "Keemail library backup complete · " + uploaded + " audio file(s) uploaded.";
      notify("Backed up " + uploaded + " Keemail library audio file(s) to private B2.");
    } catch (error) {
      uploadStatus.textContent = "Library backup failed: " + explainError(error);
      notify("Library backup failed: " + explainError(error));
    } finally {
      backupButton.disabled = false;
    }
  }

  async function downloadFile(indexValue) {
    try {
      const file = readIndex()[Number(indexValue)];
      if (!file) throw new Error("That file is not in this browser's upload list.");
      const response = await requireClient().send(new GetObjectCommand({
        Bucket: BUCKET,
        Key: file.key
      }));
      const bytes = await response.Body.transformToByteArray();
      const blob = new Blob([bytes], { type: file.type || "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      notify("Download failed: " + (error.message || "Check your key permissions and bucket CORS."));
    }
  }

  connectButton.addEventListener("click", connect);
  disconnectButton.addEventListener("click", () => {
    if (client) client.destroy();
    client = null;
    keyIdInput.value = "";
    appKeyInput.value = "";
    setStatus("Disconnected · credentials cleared from this tab");
    notify("Backblaze connection closed.");
  });
  refreshButton.addEventListener("click", renderFiles);
  backupButton.addEventListener("click", backupLibrary);
  uploadButton.addEventListener("click", () => {
    if (!client) return notify("Connect Backblaze in Settings first.");
    uploadInput.click();
  });
  uploadInput.addEventListener("change", uploadFiles);
  filesEl.addEventListener("click", event => {
    const button = event.target.closest("[data-cloud-download]");
    if (button) downloadFile(button.dataset.cloudDownload);
  });

  renderFiles();
  setStatus("Not connected · credentials are not saved");
  window.KeemailCloud = { isConnected: () => Boolean(client), refresh: renderFiles };
})();
