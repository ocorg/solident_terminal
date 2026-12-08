# Caravane Solident : demarre le serveur local et ouvre l'ecran d'accueil.
# Lance par start-caravane.bat (double-clic). Ne pas fermer la fenetre pendant la journee.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8080
$node = Join-Path $root 'node\node.exe'
$server = Join-Path $root 'app\apps\caravane\server.js'
$data = Join-Path $root 'data'

Write-Host ''
Write-Host '  CARAVANE SOLIDENT' -ForegroundColor Yellow
Write-Host '  Ne fermez pas cette fenetre pendant la journee.' -ForegroundColor Yellow
Write-Host ''

# 1. Port deja utilise ? (une autre fenetre de la caravane est peut-etre deja ouverte)
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  Write-Host "  Le port $port est deja utilise : la caravane tourne peut-etre deja. Ouverture de l'accueil." -ForegroundColor Cyan
  Start-Process "http://localhost:$port/accueil"
  exit 0
}

# 2. Pare-feu : autoriser les telephones a joindre l'ordinateur (une seule fois, demande une autorisation Windows).
$rule = Get-NetFirewallRule -DisplayName 'Caravane Solident' -ErrorAction SilentlyContinue
if (-not $rule) {
  Write-Host '  Premiere utilisation : ouverture du pare-feu (Windows va demander une autorisation, cliquez Oui).' -ForegroundColor Cyan
  $cmd = "New-NetFirewallRule -DisplayName 'Caravane Solident' -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow -Profile Any | Out-Null"
  try {
    Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList "-NoProfile -Command $cmd"
  } catch {
    Write-Host '  Autorisation refusee : les telephones ne pourront pas se connecter. Relancez et cliquez Oui.' -ForegroundColor Red
  }
}

# 3. Empecher la mise en veille tant que le serveur tourne (l'ecran peut s'eteindre, pas l'ordinateur).
Add-Type -Namespace Caravane -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);'
[void][Caravane.Power]::SetThreadExecutionState([uint32]'0x80000001')  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED

# 4. Demarrer le serveur.
$env:PORT = "$port"
$env:HOSTNAME = '0.0.0.0'
$env:NODE_ENV = 'production'
$env:CARAVANE_DATA_DIR = $data
$env:NODE_OPTIONS = '--no-warnings'
$proc = Start-Process -FilePath $node -ArgumentList "`"$server`"" -NoNewWindow -PassThru

# 5. Attendre qu'il reponde, puis ouvrir l'accueil sur cet ordinateur.
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
  try {
    Invoke-WebRequest "http://localhost:$port/api/ping" -UseBasicParsing -TimeoutSec 2 | Out-Null
    $ready = $true
    break
  } catch { Start-Sleep -Milliseconds 500 }
}
if ($ready) {
  Write-Host "  Pret. Ecran d'accueil : http://localhost:$port/accueil" -ForegroundColor Green
  Start-Process "http://localhost:$port/accueil"
} else {
  Write-Host '  Le serveur ne repond pas. Lisez les messages ci-dessus.' -ForegroundColor Red
}

Wait-Process -Id $proc.Id
[void][Caravane.Power]::SetThreadExecutionState([uint32]'0x80000000')
Write-Host '  Serveur arrete.' -ForegroundColor Yellow
