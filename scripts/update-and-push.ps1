param([string]$Message = "update site")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$src = Join-Path $root "导图"
$docs = Join-Path $root "docs"
if (-not (Test-Path $src)) { throw "missing 导图/" }
if (Test-Path $docs) { Remove-Item $docs -Recurse -Force }
New-Item -ItemType Directory -Force -Path $docs | Out-Null
Copy-Item -Path (Join-Path $src "*") -Destination $docs -Recurse -Force
Write-Host "synced 导图 -> docs"
git add -A
$porcelain = git status --porcelain
if (-not $porcelain) {
  Write-Host "nothing to commit"
} else {
  git -c user.name="OctO328" -c user.email="octo328@users.noreply.github.com" commit -m $Message
  Write-Host "committed: $Message"
}
git push origin main
Write-Host "pushed origin/main"