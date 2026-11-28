/* Keemail Studio private Backblaze B2 client.
   B2 credentials remain inside the Cloudflare Worker. The browser receives only
   an 8-hour session token and 5-minute presigned object URLs. */
(() => {
  const $ = id => document.getElementById(id);
  const apiInput = $("cloudApiUrl");
  const passwordInput = $("cloudPassword");
  const statusEl = $("cloudConnectionStatus");
  const filesEl = $("cloudFiles");
  const uploadStatus = $("cloudUploadStatus");
  const uploadInput = $("cloudUploadInput");
  const uploadButton = $("cloudUploadButton");
  const refreshButton = $("cloudRefresh");
  const connectButton = $("cloudConnect");
  const disconnectButton = $("cloudDisconnect");
  const TOKEN_KEY = "kme.cloudSession";
  let token = sessionStorage.getItem(TOKEN_KEY) || "";
  let apiBase = localStorage.getItem("kme.cloudApiUrl") || "";

  function notify(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2800);
  }

  function setStatus(message, connected = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("ready", connected);
    uploadStatus.textContent = connected ? "Connected to your private B2 bucket." : "Connect in Settings to begin.";
  }

  function normalizeApi(value) {
    const u = new URL(value.trim());
    if (u.protocol !== "https:" && u.hostname !== "localhost") throw new Error("Use your HTTPS Cloudflare Worker URL.");
    return u.origin;
  }

  async function api(path, options = {}) {
    if (!apiBase) throw new Error("Enter your Cloudflare Worker URL in Settings.");
    const headers = new Headers(options.headers || {});
    if (token) headers.set("Authorization", "Bearer " + token);
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const response = await fetch(apiBase + path, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      token = "";
      sessionStorage.removeItem(TOKEN_KEY);
      setStatus("Session expired. Connect again.");
    }
    if (!response.ok) throw new Error(data.error || "Cloud request failed (" + response.status + ").");
    return data;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function prettySize(bytes) {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  function renderFiles(files) {
    if (!files.length) {
      filesEl.className = "empty";
      filesEl.innerHTML = "<b>Your private cloud library is empty</b><p>Upload a song, beat, sample, or project export to get started.</p>";
      return;
    }
    filesEl.className = "cloud-file-list";
    filesEl.innerHTML = files.map(file => {
      const name = file.key.split("/").pop().replace(/^[0-9a-f-]{36}-/, "");
      return '<div class="cloud-file"><span class="cloud-file-icon">♫</span><div class="cloud-file-name"><b>' + escapeHtml(name) + '</b><small>' + prettySize(file.size) + (file.lastModified ? " · " + new Date(file.lastModified).toLocaleDateString() : "") + '</small></div><button class="secondary" data-cloud-download="' + escapeHtml(file.key) + '">Download</button></div>';
    }).join("");
  }

  async function refreshFiles() {
    if (!token) {
      filesEl.className = "empty";
      filesEl.innerHTML = "<b>Cloud storage not connected</b><p>Connect your private B2 bucket in Settings.</p>";
      return;
    }
    filesEl.className = "empty";
    filesEl.innerHTML = "<p>Loading your private cloud files…</p>";
    try {
      const data = await api("/api/files");
      renderFiles(data.files || []);
      if (data.truncated) notify("Showing the first 500 cloud files.");
    } catch (error) {
      filesEl.className = "empty";
      filesEl.innerHTML = "<b>Could not load cloud files</b><p>" + escapeHtml(error.message) + "</p>";
    }
  }

  async function connect() {
    try {
      apiBase = normalizeApi(apiInput.value);
      localStorage.setItem("kme.cloudApiUrl", apiBase);
      const password = passwordInput.value;
      if (!password) throw new Error("Enter your Keemail cloud password.");
      connectButton.disabled = true;
      connectButton.textContent = "Connecting…";
      const response = await fetch(apiBase + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Login failed.");
      token = data.token;
      sessionStorage.setItem(TOKEN_KEY, token);
      passwordInput.value = "";
      await api("/api/me");
      setStatus("Connected · private B2 storage ready", true);
      notify("Keemail cloud storage connected.");
      await refreshFiles();
    } catch (error) {
      token = "";
      sessionStorage.removeItem(TOKEN_KEY);
      setStatus(error.message);
      notify(error.message);
    } finally {
      connectButton.disabled = false;
      connectButton.textContent = "Connect";
    }
  }

  async function uploadFiles() {
    if (!token) return notify("Connect your cloud storage in Settings first.");
    const files = Array.from(uploadInput.files || []);
    if (!files.length) return;
    uploadButton.disabled = true;
    let completed = 0;
    try {
      for (const file of files) {
        uploadStatus.textContent = "Uploading " + file.name + " (" + (completed + 1) + "/" + files.length + ")…";
        const signed = await api("/api/uploads/sign", {
          method: "POST",
          body: JSON.stringify({
            filename: file.name,
            contentType: file.type || "application/octet-stream",
            size: file.size
          })
        });
        const result = await fetch(signed.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file
        });
        if (!result.ok) throw new Error("Backblaze upload failed for " + file.name + " (" + result.status + "). Check the bucket CORS policy and application-key permissions.");
        completed++;
      }
      notify(completed + " file(s) uploaded to your private cloud.");
      await refreshFiles();
    } catch (error) {
      notify(error.message);
      uploadStatus.textContent = error.message;
    } finally {
      uploadButton.disabled = false;
      uploadInput.value = "";
      if (token && completed === files.length) uploadStatus.textContent = "Upload complete · private B2 storage connected.";
    }
  }

  async function downloadFile(key) {
    try {
      const data = await api("/api/download?key=" + encodeURIComponent(key));
      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.download = key.split("/").pop();
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      notify(error.message);
    }
  }

  connectButton.addEventListener("click", connect);
  disconnectButton.addEventListener("click", () => {
    token = "";
    sessionStorage.removeItem(TOKEN_KEY);
    setStatus("Disconnected");
    refreshFiles();
    notify("Cloud session ended in this tab.");
  });
  refreshButton.addEventListener("click", refreshFiles);
  uploadButton.addEventListener("click", () => {
    if (!token) return notify("Connect your cloud storage in Settings first.");
    uploadInput.click();
  });
  uploadInput.addEventListener("change", uploadFiles);
  filesEl.addEventListener("click", event => {
    const button = event.target.closest("[data-cloud-download]");
    if (button) downloadFile(button.dataset.cloudDownload);
  });

  apiInput.value = apiBase;
  if (apiBase && token) {
    api(apiBase ? "/api/me" : "/api/me")
      .then(() => { setStatus("Connected · private B2 storage ready", true); refreshFiles(); })
      .catch(() => { token = ""; sessionStorage.removeItem(TOKEN_KEY); setStatus("Session expired. Connect again."); });
  } else {
    setStatus("Not connected");
  }

  window.KeemailCloud = {
    isConnected: () => Boolean(token),
    refresh: refreshFiles
  };
})();
