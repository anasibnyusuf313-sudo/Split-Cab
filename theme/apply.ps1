# Split-Cab theme v2: the taxi and night-road look for the landing page and the passenger, driver and admin apps.
# Put the "theme" folder directly inside C:\DCIM\Split-Cab and run (from Command Prompt):
#   powershell -ExecutionPolicy Bypass -File .\theme\apply.ps1
$root    = Split-Path -Parent $PSScriptRoot
$appCss  = Get-Content (Join-Path $PSScriptRoot 'theme.css') -Raw
$landCss = Get-Content (Join-Path $PSScriptRoot 'landing-theme.css') -Raw
$font    = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600&family=Barlow+Condensed:wght@600;700&display=swap">'
$pattern = '(?s)\r?\n?/\* ===== SPLIT-CAB THEME \(v2\) ===== \*/.*?/\* ===== END THEME ===== \*/'

function Apply-Theme($name, $cssRel, $htmlRel, $theme) {
  $css  = Join-Path $root $cssRel
  $html = Join-Path $root $htmlRel
  if (-not (Test-Path $css)) { Write-Host "SKIPPED $name (not found: $css)" -ForegroundColor Yellow; return }
  $text = Get-Content $css -Raw
  $text = [regex]::Replace($text, $pattern, '')          # re-running replaces the old theme
  Set-Content -Path $css -Value ($text.TrimEnd() + "`r`n`r`n" + $theme) -Encoding UTF8
  if (Test-Path $html) {
    $h = Get-Content $html -Raw
    if ($h -notmatch 'Barlow') { Set-Content -Path $html -Value ($h -replace '</head>', ($font + "`r`n</head>")) -Encoding UTF8 }
  }
  Write-Host "Themed $name" -ForegroundColor Green
}

Apply-Theme 'passenger-app' 'passenger-app\src\ui.css' 'passenger-app\index.html' $appCss
Apply-Theme 'driver-app'    'driver-app\src\ui.css'    'driver-app\index.html'    $appCss
Apply-Theme 'admin-panel'   'admin-panel\src\ui.css'   'admin-panel\index.html'   $appCss
Apply-Theme 'landing'       'landing\src\landing.css'  'landing\index.html'       $landCss
Write-Host "Done. Check on the dev servers, then: npm run build:site and push." -ForegroundColor Cyan
