$ErrorActionPreference = "Stop"
$engine = Join-Path $PSScriptRoot "BabaPrintEngine.exe"
if (-not (Test-Path -LiteralPath $engine)) { throw "BABA Print Engine is missing. Repair the installation." }

Write-Host ""
Write-Host "BABA'S CYBER CAFE — Printer Agent Setup" -ForegroundColor Cyan
Write-Host "Register a printer in the Shop Portal first. Paste the one-time device token shown there."
$endpoint = Read-Host "Print Control HTTPS URL (example: https://PROJECT.supabase.co/functions/v1/print-control)"
if ($endpoint -notmatch '^https://[^/]+/functions/v1/print-control$') { throw "Enter the exact HTTPS print-control function URL." }
$tokenSecure = Read-Host "One-time printer agent token" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($tokenSecure)
try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
if ($token -notmatch '^[a-fA-F0-9]{64}$') { throw "The device token must be exactly 64 hexadecimal characters." }

Write-Host ""
Write-Host "Installed Windows printers:"
$printers = @(& $engine --list-printers)
if ($LASTEXITCODE -ne 0 -or $printers.Count -eq 0) { throw "No Windows printers were found. Install the printer's official Windows driver and reconnect it." }
for ($i=0; $i -lt $printers.Count; $i++) { Write-Host "[$($i+1)] $($printers[$i])" }
$selection = [int](Read-Host "Select printer number")
if ($selection -lt 1 -or $selection -gt $printers.Count) { throw "Invalid printer selection." }
$printerName = $printers[$selection-1]

$secure = ConvertTo-SecureString -String $token -AsPlainText -Force
$encrypted = ConvertFrom-SecureString -SecureString $secure
$installRoot = $PSScriptRoot
$configDir = Join-Path $env:LOCALAPPDATA "BabaPrint"
New-Item -ItemType Directory -Force -Path $configDir | Out-Null
$config = [ordered]@{
  endpoint = $endpoint
  printerName = $printerName
  printEnginePath = $engine
  encryptedToken = $encrypted
  pollIntervalMs = 4000
  printProcessTimeoutMs = 600000
}
$configPath = Join-Path $configDir "agent.json"
$json = $config | ConvertTo-Json\n[System.IO.File]::WriteAllText($configPath, $json, [System.Text.UTF8Encoding]::new($false))
Write-Host ""
Write-Host "Setup saved. The token is encrypted for this Windows user with DPAPI." -ForegroundColor Green
Write-Host "Start BABA QR Print Agent from the Start menu. Do not share the config file."
$token = $null
$secure.Dispose()
