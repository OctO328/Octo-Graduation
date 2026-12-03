param([string]$Message = "update site")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Root is the publish source. Never copy 导图/ over it.

git add -A
$porcelain = git status --porcelain
if (-not $porcelain) {
  Write-Host "nothing to commit"
} else {
  git -c user.name="OctO328" -c user.email="octo328@users.noreply.github.com" commit -m $Message
}
git push origin main
Write-Host "pushed. Site: https://octo328.github.io/Octo-Graduation/"
