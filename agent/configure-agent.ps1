$ErrorActionPreference = "Stop"
$endpoint = "https://fmiqysvprfjasdonvvlh.supabase.co/functions/v1/print-control"
$engine = Join-Path $PSScriptRoot "BabaPrintEngine.exe"
if (-not (Test-Path -LiteralPath $engine)) { throw "BABA Print Engine is missing. Repair the installation." }
Write-Host ""
Write-Host "BABA'S CYBER CAFE — Secure Printer Pairing" -ForegroundColor Cyan
Write-Host "Generate a pairing code in Shop Dashboard > Printer Setup, then enter it below."
$pairingCode = (Read-Host "12-character one-time pairing code").Trim().ToLowerInvariant()
if ($pairingCode -notmatch '^[a-f0-9]{12}$') { throw "The pairing code must contain exactly 12 hexadecimal characters." }
Write-Host ""
Write-Host "Installed Windows printers:"
$printers = @(& $engine --list-printers)
if ($LASTEXITCODE -ne 0 -or $printers.Count -eq 0) { throw "No Windows printers were found. Install the official printer driver and reconnect the printer." }
for ($i=0; $i -lt $printers.Count; $i++) { Write-Host "[$($i+1)] $($printers[$i])" }
$selection = [int](Read-Host "Select the printer registered in the Shop Dashboard")
if ($selection -lt 1 -or $selection -gt $printers.Count) { throw "Invalid printer selection." }
$printerName = [string]$printers[$selection-1]
$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
try { $random.GetBytes($bytes) } finally { $random.Dispose() }
$token = ([BitConverter]::ToString($bytes)).Replace("-", "").ToLowerInvariant()
$headers = @{ "x-pairing-code" = $pairingCode; "x-agent-token" = $token }
$body = @{ action = "agent-pair"; printer_name = $printerName } | ConvertTo-Json -Compress
try {
  $paired = Invoke-RestMethod -Uri $endpoint -Method Post -Headers $headers -ContentType "application/json" -Body $body -TimeoutSec 30
} catch {
  throw "Website pairing failed. Check the code, printer name and internet connection, then generate a fresh code in the Shop Dashboard. $($_.Exception.Message)"
}
if ($paired.paired -ne $true) { throw "The website did not confirm printer pairing. Generate a new pairing code and try again." }
$secure = ConvertTo-SecureString -String $token -AsPlainText -Force
$encrypted = ConvertFrom-SecureString -SecureString $secure
$configDir = Join-Path $env:LOCALAPPDATA "BabaPrint"
New-Item -ItemType Directory -Force -Path $configDir | Out-Null
$config = [ordered]@{
  endpoint = $endpoint
  printerName = $printerName
  printEnginePath = $engine
  encryptedToken = $encrypted
  pollIntervalMs = 15000
  printProcessTimeoutMs = 600000
}
$configPath = Join-Path $configDir "agent.json"
$json = $config | ConvertTo-Json
[System.IO.File]::WriteAllText($configPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Host ""
Write-Host "Printer paired successfully with the website." -ForegroundColor Green
Write-Host "The device token is encrypted for this Windows user using DPAPI."
Write-Host "Start BABA QR Print Agent from the Start menu."
$token = $null
$secure.Dispose()
