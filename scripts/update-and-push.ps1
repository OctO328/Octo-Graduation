param([string]$Message = "update site")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$src = Join-Path $root "导图"
if (-not (Test-Path $src)) { throw "missing 导图/" }

# sync to root (Pages /)
foreach ($name in @("index.html","css","js","pages","data","assets")) {
  $from = Join-Path $src $name
  $to = Join-Path $root $name
  if (-not (Test-Path $from)) { continue }
  if (Test-Path $to) { Remove-Item $to -Recurse -Force }
  Copy-Item $from $to -Recurse -Force
}
Set-Content -Path (Join-Path $root ".nojekyll") -Value "" -Encoding ascii
Write-Host "synced 导图 -> repo root (Pages)"

git add -A
$porcelain = git status --porcelain
if (-not $porcelain) {
  Write-Host "nothing to commit"
} else {
  git -c user.name="OctO328" -c user.email="octo328@users.noreply.github.com" commit -m $Message
}
git push origin main
Write-Host "pushed. Site: https://octo328.github.io/Octo-Graduation/"