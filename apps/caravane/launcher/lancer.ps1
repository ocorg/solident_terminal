# Caravane Solident : demarre le serveur local et ouvre l'ecran d'accueil.
# Lance par Demarrer-Caravane-Solident.bat (double-clic). Ne pas fermer la fenetre pendant la journee.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8080
$node = Join-Path $root 'node\node.exe'
$server = Join-Path $root 'app\apps\caravane\server.js'
$data = Join-Path $root 'data'
$keyFile = Join-Path $data 'ordinateur.key'

# Ouvre l'accueil en marquant ce navigateur comme "l'ordinateur" (cle secrete lue dans data, jamais vue par les telephones).
function Open-Accueil {
  $key = if (Test-Path $keyFile) { (Get-Content $keyFile -Raw).Trim() } else { '' }
  Start-Process "http://localhost:$port/ordinateur?cle=$key"
}

Write-Host ''
Write-Host '  CARAVANE SOLIDENT' -ForegroundColor Yellow
Write-Host '  Ne fermez pas cette fenetre pendant la journee.' -ForegroundColor Yellow
Write-Host ''

# 1. Port deja utilise ? Soit la caravane tourne deja (autre fenetre), soit un autre programme le prend.
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  $ours = $false
  try { $ours = (Invoke-WebRequest "http://localhost:$port/api/ping" -UseBasicParsing -TimeoutSec 3).Content -match 'dayId' } catch {}
  if ($ours) {
    Write-Host "  La Caravane Solident tourne deja (une autre fenetre noire est ouverte). Ouverture de l'accueil." -ForegroundColor Cyan
    Open-Accueil
    exit 0
  }
  Write-Host "  Le port $port est pris par un autre programme. Fermez-le (ou redemarrez l'ordinateur), puis relancez." -ForegroundColor Red
  exit 1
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
  Open-Accueil
} else {
  Write-Host '  Le serveur ne repond pas. Lisez les messages ci-dessus.' -ForegroundColor Red
}

Wait-Process -Id $proc.Id
[void][Caravane.Power]::SetThreadExecutionState([uint32]'0x80000000')
Write-Host '  Serveur arrete.' -ForegroundColor Yellow
