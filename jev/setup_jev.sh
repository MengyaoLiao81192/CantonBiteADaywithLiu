#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_DIR="${ROOT_DIR}/.venv-jev"
PYTHON_BIN="${PYTHON_BIN:-python3}"

echo "[jev-setup] Creating virtual environment at ${VENV_DIR}..."
"${PYTHON_BIN}" -m venv "${VENV_DIR}"

echo "[jev-setup] Upgrading pip & installing Jev dependencies..."
"${VENV_DIR}/bin/pip" install --upgrade pip
"${VENV_DIR}/bin/pip" install -r "${ROOT_DIR}/jev/requirements.txt"

echo "[jev-setup] Installing vendored Qwen-Audio-Jev runtime in editable mode..."
"${VENV_DIR}/bin/pip" install -e "${ROOT_DIR}/jev/Qwen-Audio-Jev" --no-deps

echo "[jev-setup] Pre-downloading FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny from HuggingFace..."
"${VENV_DIR}/bin/python" -c "from huggingface_hub import snapshot_download; print(snapshot_download('FunAudioLLM/Qwen-Audio-3.1-Jev-Tiny'))"

echo "[jev-setup] Done! Start the local Jev sidecar with:"
echo "  npm run start:jev"
