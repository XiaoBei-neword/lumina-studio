$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$binDir = Join-Path $root 'resources\bin'
$target = Join-Path $binDir 'ffmpeg.exe'

if (!(Test-Path $binDir)) {
    New-Item -ItemType Directory -Path $binDir -Force | Out-Null
}

if (Test-Path $target) {
    Write-Host "FFmpeg already present: $target"
    exit 0
}

$source = $null
try {
    $pyPath = python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())" 2>$null
    if ($pyPath -and (Test-Path $pyPath.Trim())) {
        $source = $pyPath.Trim()
    }
} catch {}

if (-not $source) {
    $cmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
    if ($cmd) {
        $source = $cmd.Source
    }
}

if (-not $source) {
    Write-Error "Could not locate ffmpeg.exe via imageio_ffmpeg or PATH."
    exit 1
}

Copy-Item -Path $source -Destination $target -Force
Write-Host "Copied FFmpeg to $target"
