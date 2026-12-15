# Run from the project root:  .\polish\apply.ps1
$root = Split-Path -Parent $PSScriptRoot
$css = Get-Content "$PSScriptRoot\polish.css" -Raw
foreach ($app in 'passenger-app','driver-app','admin-panel') {
  $file = Join-Path $root "$app\src\ui.css"
  if (-not (Test-Path $file)) { Write-Host "Skipped $app (ui.css not found)"; continue }
  $text = Get-Content $file -Raw
  # remove an older polish block so this can be run again safely
  $text = [regex]::Replace($text, '(?s)\r?\n/\* ===== SPLIT-CAB POLISH.*?===== END POLISH ===== \*/\r?\n?', '')
  Set-Content -Path $file -Value ($text + $css) -Encoding UTF8
  Write-Host "Polished $app"
}
Write-Host "`nDone. Run:  npm run dev   (or git add . ; git commit ; git push)"
