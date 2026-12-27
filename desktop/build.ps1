$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try {
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'Web build failed.' }
    [void][IO.Directory]::CreateDirectory((Join-Path $root 'out'))
    $archive = Join-Path $root 'out\desktop-assets.zip'
    Compress-Archive -Path public/* -DestinationPath $archive -Force
    dotnet publish desktop/EditMii.csproj -c Release -o out/desktop
    if ($LASTEXITCODE) { throw 'Desktop build failed.' }
    $exe = Get-Item -LiteralPath 'out/desktop/EditMii.exe'
    Write-Output $exe.FullName
} finally {
    Pop-Location
}
