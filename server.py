 """
DanceMirror Backend — server.py
Requires: pip install flask flask-cors yt-dlp
Run:       python server.py
"""

import os
import uuid
import threading
import time
from pathlib import Path
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import yt_dlp

app = Flask(__name__)
CORS(app)  # allow requests from your React Native / web frontend

DOWNLOAD_DIR = Path("./downloads")
DOWNLOAD_DIR.mkdir(exist_ok=True)

# ── auto-delete downloads after 1 hour to save disk space ──────────────────
def cleanup_old_files():
    while True:
        time.sleep(600)  # check every 10 minutes
        now = time.time()
        for f in DOWNLOAD_DIR.iterdir():
            if f.is_file() and (now - f.stat().st_mtime) > 3600:
                f.unlink(missing_ok=True)

threading.Thread(target=cleanup_old_files, daemon=True).start()


# ── helpers ────────────────────────────────────────────────────────────────
def extract_video_id(url: str) -> str | None:
    """Pull the video ID out of any YouTube / Shorts URL."""
    import re
    patterns = [
        r"youtu\.be/([^?&\s]+)",
        r"[?&]v=([^&\s]+)",
        r"youtube\.com/shorts/([^?/\s]+)",
        r"youtube\.com/embed/([^?/\s]+)",
    ]
    for p in patterns:
        m = re.search(p, url)
        if m:
            return m.group(1)
    return None


# ── routes ──────────────────────────────────────────────────────────────────

@app.route("/api/info", methods=["POST"])
def video_info():
    """
    POST { "url": "https://youtube.com/shorts/xxxx" }
    Returns title, thumbnail, duration so the frontend can show a preview
    before the user decides to download.
    """
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()

    if not url:
        return jsonify({"error": "No URL provided"}), 400
    if not extract_video_id(url):
        return jsonify({"error": "Not a valid YouTube URL"}), 400

    ydl_opts = {"quiet": True, "skip_download": True, "noplaylist": True}
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
        return jsonify({
            "title":     info.get("title", "Unknown"),
            "thumbnail": info.get("thumbnail", ""),
            "duration":  info.get("duration", 0),   # seconds
            "uploader":  info.get("uploader", ""),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/download", methods=["POST"])
def download_video():
    """
    POST { "url": "https://youtube.com/shorts/xxxx" }
    Downloads the video (best quality ≤ 1080p, mp4) and returns a
    signed /api/video/<token> URL the frontend can use as a <video src>.
    """
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()

    if not url:
        return jsonify({"error": "No URL provided"}), 400
    if not extract_video_id(url):
        return jsonify({"error": "Not a valid YouTube URL"}), 400

    token = uuid.uuid4().hex
    output_path = DOWNLOAD_DIR / f"{token}.mp4"

    ydl_opts = {
        "format": "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "outtmpl": str(output_path),
        "quiet": True,
        "noplaylist": True,
        "merge_output_format": "mp4",
    }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
    except Exception as e:
        return jsonify({"error": str(e)}), 500

    if not output_path.exists():
        return jsonify({"error": "Download failed — file not found"}), 500

    return jsonify({
        "token":    token,
        "videoUrl": f"/api/video/{token}",
        "size_mb":  round(output_path.stat().st_size / 1_000_000, 1),
    })


@app.route("/api/video/<token>", methods=["GET"])
def serve_video(token: str):
    """Stream the downloaded MP4 back to the client."""
    # sanitise: token is a hex uuid, nothing else
    if not all(c in "0123456789abcdef" for c in token):
        return jsonify({"error": "Invalid token"}), 400

    path = DOWNLOAD_DIR / f"{token}.mp4"
    if not path.exists():
        return jsonify({"error": "File not found or expired"}), 404

    return send_file(str(path), mimetype="video/mp4", conditional=True)


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
