# Installs a copy of dist/twitchclanhub-store.appx signed with a throwaway certificate, starts it and
# checks its log. For a disposable Windows machine (store.yml): it makes the machine trust that certificate.
$ErrorActionPreference = 'Stop'
$appx = (Get-Content package.json -Raw | ConvertFrom-Json).build.appx
$copy = Join-Path $env:TEMP 'twitchclanhub-try.appx'
Copy-Item dist/twitchclanhub-store.appx $copy -Force

$cert = New-SelfSignedCertificate -Type Custom -Subject $appx.publisher -KeyUsage DigitalSignature -FriendlyName 'twitchclanhub try' `
	-CertStoreLocation Cert:\CurrentUser\My -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$cer = Join-Path $env:TEMP 'twitchclanhub-try.cer'
Export-Certificate -Cert $cert -FilePath $cer | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Sort-Object FullName | Select-Object -Last 1
& $signtool.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $copy
if ($LASTEXITCODE) { throw 'signtool failed' }

Add-AppxPackage -Path $copy
$package = Get-AppxPackage -Name $appx.identityName
Write-Host "installed $($package.PackageFullName)"
Start-Process "shell:AppsFolder\$($package.PackageFamilyName)!$($appx.applicationId)"

# The folder store.js opens for «Відкрити папку з логами».
$roaming = Join-Path $env:LOCALAPPDATA "Packages\$($package.PackageFamilyName)\LocalCache\Roaming"
$started = $null
foreach ($i in 1..30) {
	Start-Sleep -Seconds 2
	$started = Get-ChildItem $roaming -Recurse -Filter *.log -ErrorAction SilentlyContinue | Select-String -Pattern 'started .*Microsoft Store' | Select-Object -First 1
	if ($started) { break }
}
if (-not $started) {
	Get-ChildItem $roaming -Recurse -ErrorAction SilentlyContinue | Select-Object FullName
	throw 'the installed app did not log that it started as a Store app'
}
Write-Host "$($started.Path): $($started.Line)"
if (-not (Get-Process twitchclanhub -ErrorAction SilentlyContinue)) { throw 'the app started and then quit' }
Get-Process twitchclanhub | Stop-Process -Force
Remove-AppxPackage $package.PackageFullName

# The website's installer is tried in the same run until it has a workflow of its own.
if (-not (Test-Path .github/workflows/installer.yml)) {
	npm run try:win
	if ($LASTEXITCODE) { throw 'the website installer failed its checks' }
}
