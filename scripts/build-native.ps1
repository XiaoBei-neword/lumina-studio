$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$binDir = Join-Path $root 'resources\bin'
$outExe = Join-Path $binDir 'win-helper.exe'
$srcFile = Join-Path $root 'native\WinHelper.cs'
$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (!(Test-Path $binDir)) {
    New-Item -ItemType Directory -Path $binDir -Force | Out-Null
}

if (!(Test-Path $csc)) {
    Write-Error "csc.exe not found at $csc"
    exit 1
}

& $csc /nologo /optimize+ /platform:x64 /target:exe "/out:$outExe" /r:System.Windows.Forms.dll /r:System.Drawing.dll $srcFile
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to compile WinHelper.cs (exit $LASTEXITCODE)"
    exit $LASTEXITCODE
}

Write-Host "Compiled WinHelper successfully: $outExe"
