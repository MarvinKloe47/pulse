# Run interactively on the same Windows account that created the encrypted file.
# No password is printed or stored in a public/configuration file.
$credentialPath = Join-Path $PSScriptRoot '../.pulse-runtime/signup-credentials.xml'
$credential = Import-Clixml -LiteralPath $credentialPath
$credential.GetNetworkCredential().Password | Set-Clipboard
Write-Output 'Testpasswort in die lokale Zwischenablage kopiert. In Pulse einfügen, nicht in Chat oder Git.'
