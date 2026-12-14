# Makes Goo Galaxy thumbnails in every common aspect ratio.
# 1. Start the local server in the project folder:  python -m http.server 8765
# 2. Run:  .\tools\make-thumbnails.ps1
# Output goes to the thumbnails\ folder.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'thumbnails'
New-Item -ItemType Directory -Force $out | Out-Null

$browser = @(
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Google\Chrome\Application\chrome.exe'
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Edge or Chrome not found' }

$profileDir = Join-Path $env:TEMP 'goo-galaxy-thumb-profile'
$sizes = @(
  @{ Name = '16x9'; W = 1920; H = 1080 },
  @{ Name = '9x16'; W = 1080; H = 1920 },
  @{ Name = '1x1';  W = 1080; H = 1080 },
  @{ Name = '4x3';  W = 1440; H = 1080 },
  @{ Name = '3x4';  W = 1080; H = 1440 }
)

foreach ($s in $sizes) {
  $file = Join-Path $out ("goo-galaxy-{0}-{1}x{2}.png" -f $s.Name, $s.W, $s.H)
  $args = @(
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    "--user-data-dir=$profileDir", "--window-size=$($s.W),$($s.H)",
    '--virtual-time-budget=2000', "--screenshot=$file",
    "http://localhost:8765/tools/thumbnail.html?w=$($s.W)&h=$($s.H)"
  )
  Start-Process -FilePath $browser -ArgumentList $args -Wait -NoNewWindow
  Write-Output ("{0}  {1} KB" -f (Split-Path $file -Leaf), [math]::Round((Get-Item $file).Length / 1KB))
}
