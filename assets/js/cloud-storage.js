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
      client = new S3Client({
        region: REGION,
        endpoint: ENDPOINT,
        forcePathStyle: true,
        credentials: { accessKeyId, secretAccessKey },
        maxAttempts: 2,
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED"
      });
      // Do not retain the secret in an input after creating the in-memory client.
      keyIdInput.value = "";
      appKeyInput.value = "";
      setStatus("Credentials loaded · ready to transfer files", true);
      notify("Backblaze credentials loaded in this tab. Upload a small test file to verify access.");
    } catch (error) {
      client = null;
      setStatus("Could not initialize B2 connection");
      notify(error.message || "Could not initialize Backblaze connection.");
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
      uploadStatus.textContent = error.message;
      notify("Upload failed: " + (error.message || "Check your key permissions and bucket CORS."));
    } finally {
      uploadButton.disabled = false;
      uploadInput.value = "";
      if (completed === files.length && completed) uploadStatus.textContent = "Upload complete · files stored in private B2.";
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
