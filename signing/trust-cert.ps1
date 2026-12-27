# Trust the ChatSnake self-signed certificate on THIS Windows account.
# Run it once from the signing folder:  powershell -ExecutionPolicy Bypass -File .\trust-cert.ps1
# Windows may show a security warning dialog: click Yes.
# No admin rights are needed (CurrentUser certificate stores only).
$ErrorActionPreference = 'Stop'
$cert = Join-Path $PSScriptRoot 'ChatSnake-CodeSigning.cer'
if (-not (Test-Path $cert)) {
  Write-Host "Cannot find $cert"
  Write-Host 'Keep trust-cert.ps1 and ChatSnake-CodeSigning.cer in the same folder.'
  exit 1
}
Write-Host "Trusting certificate: $cert"
Import-Certificate -FilePath $cert -CertStoreLocation 'Cert:\CurrentUser\Root' | Out-Null
Import-Certificate -FilePath $cert -CertStoreLocation 'Cert:\CurrentUser\TrustedPublisher' | Out-Null
Write-Host 'Done. Windows now trusts files signed with this ChatSnake certificate.'
Write-Host 'Check the exe with: Get-AuthenticodeSignature .\ChatSnake.exe'
Write-Host 'Remove it later with: Get-ChildItem Cert:\CurrentUser\Root, Cert:\CurrentUser\TrustedPublisher | Where-Object Subject -like "*ChatSnake Self-Signed*" | Remove-Item'
