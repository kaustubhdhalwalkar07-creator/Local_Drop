
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const dropzone = document.getElementById("dropzone");
const fileList = document.getElementById("fileList");
const sendBtn = document.getElementById("sendBtn");

const uploadProgress = document.getElementById("uploadProgress");
const progressLabel = document.getElementById("progressLabel");
const progressValue = document.getElementById("progressValue");
const progressFill = document.getElementById("progressFill");

const errorBox = document.getElementById("errorBox");
const results = document.getElementById("results");
const qrGrid = document.getElementById("qrGrid");
const resetBtn = document.getElementById("resetBtn");

const MAX_SIZE = 500 * 1024 * 1024;

let selectedFiles = [];
let uploading = false;

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function getExtension(filename) {
    const parts = filename.split(".");
    return parts.length > 1
        ? parts.pop().substring(0, 5).toUpperCase()
        : "FILE";
}

function showError(message) {
    errorBox.textContent = message;
    errorBox.style.display = "block";
}

function clearError() {
    errorBox.textContent = "";
    errorBox.style.display = "none";
}

function selectFiles(fileCollection) {
    if (uploading) return;

    clearError();

    const incoming = Array.from(fileCollection);

    if (!incoming.length) return;

    const oversized = incoming.find(file => file.size > MAX_SIZE);

    if (oversized) {
        showError(`${oversized.name} exceeds the 500 MB file limit.`);
        return;
    }

    selectedFiles = incoming;

    renderFiles();

    sendBtn.disabled = selectedFiles.length === 0;
    sendBtn.querySelector("span:first-child").textContent =
        `Generate QR codes · ${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"}`;

    results.style.display = "none";
}

function renderFiles() {
    fileList.innerHTML = "";
    fileList.style.display = selectedFiles.length ? "block" : "none";

    selectedFiles.forEach((file, index) => {
        const row = document.createElement("div");
        row.className = "file-item";

        const icon = document.createElement("div");
        icon.className = "file-icon";
        icon.textContent = getExtension(file.name);

        const info = document.createElement("div");
        info.className = "file-info";

        const name = document.createElement("strong");
        name.textContent = file.name;

        const size = document.createElement("span");
        size.textContent = formatSize(file.size);

        info.append(name, size);

        const remove = document.createElement("button");
        remove.className = "remove-file";
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Remove file");

        remove.addEventListener("click", () => {
            if (uploading) return;

            selectedFiles.splice(index, 1);
            renderFiles();

            sendBtn.disabled = selectedFiles.length === 0;
            sendBtn.querySelector("span:first-child").textContent =
                selectedFiles.length
                    ? `Generate QR codes · ${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"}`
                    : "Generate QR codes";
        });

        row.append(icon, info, remove);
        fileList.appendChild(row);
    });
}

browseBtn.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
    selectFiles(fileInput.files);
    fileInput.value = "";
});

dropzone.addEventListener("dragover", event => {
    event.preventDefault();
    dropzone.classList.add("dragging");
});

dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragging");
});

dropzone.addEventListener("drop", event => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
    selectFiles(event.dataTransfer.files);
});

function uploadFile(file, progressCallback) {
    return new Promise((resolve, reject) => {
        const data = new FormData();
        data.append("file", file);

        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload");

        xhr.upload.addEventListener("progress", event => {
            if (event.lengthComputable) {
                progressCallback(event.loaded / event.total);
            }
        });

        xhr.onload = () => {
            let response;

            try {
                response = JSON.parse(xhr.responseText);
            } catch {
                reject(new Error("Server returned an invalid response."));
                return;
            }

            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(response);
            } else {
                reject(new Error(response.error || "Upload failed."));
            }
        };

        xhr.onerror = () => {
            reject(new Error("Network error. Check your Wi-Fi connection."));
        };

        xhr.send(data);
    });
}

function createQRCard(fileResult) {
    const card = document.createElement("article");
    card.className = "qr-result-card";

    const title = document.createElement("h3");
    title.textContent = fileResult.filename;

    const imageFrame = document.createElement("div");
    imageFrame.className = "qr-image-frame";

    const image = document.createElement("img");
    image.src = fileResult.qr_code;
    image.alt = `QR code for ${fileResult.filename}`;

    imageFrame.appendChild(image);

    const size = document.createElement("p");
    size.className = "qr-file-size";
    size.textContent = formatSize(fileResult.size);

    const linkRow = document.createElement("div");
    linkRow.className = "qr-link-row";

    const link = document.createElement("span");
    link.textContent = fileResult.download_url;

    const copy = document.createElement("button");
    copy.className = "copy-btn";
    copy.type = "button";
    copy.textContent = "Copy";

    copy.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(fileResult.download_url);
        } catch {
            const field = document.createElement("textarea");
            field.value = fileResult.download_url;
            document.body.appendChild(field);
            field.select();
            document.execCommand("copy");
            field.remove();
        }

        copy.textContent = "Copied";

        setTimeout(() => {
            copy.textContent = "Copy";
        }, 1500);
    });

    linkRow.append(link, copy);
    card.append(title, imageFrame, size, linkRow);

    return card;
}

function setProgress(percent, label) {
    const value = Math.max(0, Math.min(100, percent));

    progressFill.style.width = `${value}%`;
    progressValue.textContent = `${Math.round(value)}%`;

    if (label) {
        progressLabel.textContent = label;
    }
}

sendBtn.addEventListener("click", async () => {
    if (!selectedFiles.length || uploading) return;

    uploading = true;
    clearError();

    sendBtn.disabled = true;
    sendBtn.querySelector("span:first-child").textContent = "Uploading files...";

    uploadProgress.style.display = "block";
    results.style.display = "block";
    qrGrid.innerHTML = "";

    let completed = 0;
    const total = selectedFiles.length;

    try {
        for (const file of selectedFiles) {
            setProgress(
                (completed / total) * 100,
                `Uploading ${file.name}`
            );

            const result = await uploadFile(file, fraction => {
                const overall =
                    ((completed + fraction) / total) * 100;

                setProgress(overall);
            });

            qrGrid.appendChild(createQRCard(result));
            completed++;

            setProgress(
                (completed / total) * 100,
                `Uploaded ${completed} of ${total} files`
            );
        }

        setProgress(100, "Transfer links created successfully");
        sendBtn.querySelector("span:first-child").textContent = "QR codes generated";

    } catch (error) {
        showError(error.message);
        sendBtn.querySelector("span:first-child").textContent = "Retry upload";
    } finally {
        uploading = false;
        sendBtn.disabled = false;
    }
});

resetBtn.addEventListener("click", () => {
    selectedFiles = [];

    fileList.innerHTML = "";
    fileList.style.display = "none";

    qrGrid.innerHTML = "";
    results.style.display = "none";

    uploadProgress.style.display = "none";
    setProgress(0, "Preparing transfer");

    sendBtn.disabled = true;
    sendBtn.querySelector("span:first-child").textContent = "Generate QR codes";

    clearError();
});

sendBtn.disabled = true;
