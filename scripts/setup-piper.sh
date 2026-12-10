#!/usr/bin/env bash
# Installs Piper (free, offline neural TTS) + voices into ./bin  (Linux x86_64 / macOS)
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p bin/voices
if [ ! -x bin/piper/piper ]; then
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) f=piper_linux_x86_64.tar.gz ;;
    Linux-aarch64) f=piper_linux_aarch64.tar.gz ;;
    Darwin-x86_64) f=piper_macos_x64.tar.gz ;;
    Darwin-arm64) f=piper_macos_aarch64.tar.gz ;;
    *) echo "Unsupported platform"; exit 1 ;;
  esac
  curl -L "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/$f" -o /tmp/piper.tgz
  tar -xzf /tmp/piper.tgz -C bin && rm /tmp/piper.tgz
fi
for v in en/en_US/lessac/medium/en_US-lessac-medium en/en_US/ryan/medium/en_US-ryan-medium en/en_US/amy/medium/en_US-amy-medium en/en_GB/alan/medium/en_GB-alan-medium ur/ur_PK/fasih/medium/ur_PK-fasih-medium ur/ur_PK/aegis_female/medium/ur_PK-aegis_female-medium; do
  n=$(basename "$v")
  [ -f "bin/voices/$n.onnx" ] || {
    curl -L "https://huggingface.co/rhasspy/piper-voices/resolve/main/$v.onnx?download=true" -o "bin/voices/$n.onnx"
    curl -L "https://huggingface.co/rhasspy/piper-voices/resolve/main/$v.onnx.json?download=true" -o "bin/voices/$n.onnx.json"
  }
done
echo "Piper ready: bin/piper/piper"
