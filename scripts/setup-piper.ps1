# Installs Piper (free, offline neural text-to-speech) + a few voices into ./bin
# Usage (from the project folder):  powershell -ExecutionPolicy Bypass -File scripts/setup-piper.ps1
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root "bin"
$voices = Join-Path $bin "voices"
New-Item -ItemType Directory -Force $bin, $voices | Out-Null

$piperExe = Join-Path $bin "piper\piper.exe"
if (-not (Test-Path $piperExe)) {
  Write-Host "Downloading Piper engine..."
  $zip = Join-Path $bin "piper.zip"
  Invoke-WebRequest "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip" -OutFile $zip
  Expand-Archive $zip -DestinationPath $bin -Force
  Remove-Item $zip
}

# name = path inside https://huggingface.co/rhasspy/piper-voices/tree/main
$list = @(
  "en/en_US/lessac/medium/en_US-lessac-medium",
  "en/en_US/ryan/medium/en_US-ryan-medium",
  "en/en_US/amy/medium/en_US-amy-medium",
  "en/en_GB/alan/medium/en_GB-alan-medium",
  # Urdu (Pakistan), MIT licence – free for commercial use
  "ur/ur_PK/fasih/medium/ur_PK-fasih-medium",
  "ur/ur_PK/aegis_female/medium/ur_PK-aegis_female-medium"
)
foreach ($v in $list) {
  $name = Split-Path $v -Leaf
  $onnx = Join-Path $voices "$name.onnx"
  if (-not (Test-Path $onnx)) {
    Write-Host "Downloading voice $name ..."
    Invoke-WebRequest "https://huggingface.co/rhasspy/piper-voices/resolve/main/$v.onnx?download=true" -OutFile $onnx
    Invoke-WebRequest "https://huggingface.co/rhasspy/piper-voices/resolve/main/$v.onnx.json?download=true" -OutFile "$onnx.json"
  }
}
# Newer voices (Urdu) need a newer ONNX Runtime than the one bundled with Piper 2023.
# The C API is backward compatible, so use the runtime that ships with onnxruntime-node (npm install).
$ort = Get-ChildItem (Join-Path $root "node_modules\onnxruntime-node\bin") -Recurse -Filter onnxruntime.dll -ErrorAction SilentlyContinue | Where-Object { $_.FullName -like "*win32\x64*" } | Select-Object -First 1
$bundled = Join-Path $bin "piper\onnxruntime.dll"
if ($ort -and (Test-Path $bundled) -and ((Get-Item $bundled).Length -ne $ort.Length)) {
  if (-not (Test-Path "$bundled.orig")) { Copy-Item $bundled "$bundled.orig" }
  Copy-Item $ort.FullName $bundled -Force
  Write-Host "Updated Piper ONNX Runtime for the Urdu voices"
}
Write-Host "Piper ready: $piperExe"
Write-Host "Add more voices by dropping <voice>.onnx + <voice>.onnx.json files into $voices"
