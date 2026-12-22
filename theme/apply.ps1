# Split-Cab theme v2: adds the taxi and night-road look to passenger, driver and admin apps.
# Put the "theme" folder directly inside C:\DCIM\Split-Cab and run:  .\theme\apply.ps1
$root  = Split-Path -Parent $PSScriptRoot
$theme = Get-Content (Join-Path $PSScriptRoot 'theme.css') -Raw
$font  = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600&family=Barlow+Condensed:wght@600;700&display=swap">'
$pattern = '(?s)\r?\n?/\* ===== SPLIT-CAB THEME \(v2\) ===== \*/.*?/\* ===== END THEME ===== \*/'

foreach ($app in 'passenger-app','driver-app','admin-panel') {
  $css  = Join-Path $root "$app\src\ui.css"
  $html = Join-Path $root "$app\index.html"
  if (-not (Test-Path $css)) { Write-Host "SKIPPED $app (no src\ui.css at $css)" -ForegroundColor Yellow; continue }

  $text = Get-Content $css -Raw
  $text = [regex]::Replace($text, $pattern, '')          # re-running replaces the old theme
  Set-Content -Path $css -Value ($text.TrimEnd() + "`r`n`r`n" + $theme) -Encoding UTF8

  if (Test-Path $html) {
    $h = Get-Content $html -Raw
    if ($h -notmatch 'Barlow') {
      $h = $h -replace '</head>', ($font + "`r`n</head>")
      Set-Content -Path $html -Value $h -Encoding UTF8
    }
  }
  Write-Host "Themed $app" -ForegroundColor Green
}
Write-Host "Done. Run: npm run build:site   then push." -ForegroundColor Cyan
