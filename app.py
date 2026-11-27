
import os
import socket
import uuid
import base64
import threading
import time
from io import BytesIO
from pathlib import Path

import qrcode
from flask import Flask, request, jsonify, send_file, send_from_directory
from werkzeug.utils import secure_filename

app = Flask(__name__)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

MAX_FILE_SIZE = 500 * 1024 * 1024
FILE_EXPIRY_SECONDS = 60 * 60

app.config["MAX_CONTENT_LENGTH"] = MAX_FILE_SIZE

shared_files = {}
file_lock = threading.Lock()


def get_local_ip():
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        return ip
    except OSError:
        return "127.0.0.1"


def cleanup_expired_files():
    now = time.time()

    with file_lock:
        expired_tokens = [
            token
            for token, info in shared_files.items()
            if now - info["created_at"] > FILE_EXPIRY_SECONDS
        ]

        for token in expired_tokens:
            info = shared_files.pop(token, None)

            if info:
                try:
                    info["path"].unlink(missing_ok=True)
                except OSError:
                    pass


def create_qr_code(url):
    qr = qrcode.QRCode(
        version=None,
        box_size=10,
        border=4
    )

    qr.add_data(url)
    qr.make(fit=True)

    image = qr.make_image(
        fill_color="black",
        back_color="white"
    )

    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)

    encoded = base64.b64encode(
        buffer.getvalue()
    ).decode("utf-8")

    return "data:image/png;base64," + encoded


@app.after_request
def add_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.route("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/style.css")
def stylesheet():
    return send_from_directory(BASE_DIR, "style.css")


@app.route("/script.js")
def javascript():
    return send_from_directory(BASE_DIR, "script.js")


@app.route("/api/upload", methods=["POST"])
def upload_file():
    cleanup_expired_files()

    uploaded = request.files.get("file")

    if not uploaded or not uploaded.filename:
        return jsonify({"error": "Please select a file."}), 400

    filename = secure_filename(uploaded.filename)

    if not filename:
        return jsonify({"error": "Invalid filename."}), 400

    token = uuid.uuid4().hex
    saved_path = UPLOAD_DIR / f"{token}_{filename}"

    try:
        uploaded.save(saved_path)

        file_size = saved_path.stat().st_size

        with file_lock:
            shared_files[token] = {
                "path": saved_path,
                "filename": filename,
                "size": file_size,
                "created_at": time.time()
            }

        ip = get_local_ip()
        download_url = f"http://{ip}:5000/download/{token}"

        return jsonify({
            "success": True,
            "filename": filename,
            "size": file_size,
            "download_url": download_url,
            "qr_code": create_qr_code(download_url),
            "expires_in": FILE_EXPIRY_SECONDS
        })

    except Exception:
        saved_path.unlink(missing_ok=True)
        return jsonify({"error": "Could not process this file."}), 500


@app.route("/download/<token>")
def download_file(token):
    cleanup_expired_files()

    with file_lock:
        info = shared_files.get(token)

    if not info:
        return (
            "This file link has expired or is invalid. "
            "Please generate a new QR code.",
            404
        )

    if not info["path"].is_file():
        return "File is no longer available.", 404

    return send_file(
        info["path"],
        as_attachment=True,
        download_name=info["filename"],
        conditional=True
    )


@app.errorhandler(413)
def file_too_large(error):
    return jsonify({
        "error": "File exceeds the 500 MB limit."
    }), 413


if __name__ == "__main__":
    print("\n================================")
    print("       LOCALDROP PRO")
    print("================================")
    print("Laptop: http://localhost:5000")
    print(f"Phone:  http://{get_local_ip()}:5000")
    print("Shared files expire after 1 hour.")
    print("Keep this terminal open.")
    print("================================\n")

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False,
        threaded=True
    )
