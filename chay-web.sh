#!/usr/bin/env sh
# Chạy web trên máy (Linux / macOS / Android Termux). Dữ liệu lưu trong ./data
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Chưa cài Node.js (bản 22 trở lên): https://nodejs.org"; exit 1; }
[ -d node_modules ] || { echo "Đang cài thư viện lần đầu..."; npm install --omit=dev || exit 1; }
echo "Web đang chạy: http://localhost:${PORT:-3000}  — dữ liệu ở ${DATA_DIR:-$(pwd)/data} — bấm Ctrl+C để tắt"
exec npm start
