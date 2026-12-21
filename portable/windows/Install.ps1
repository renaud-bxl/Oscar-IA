# Per-user installer. Uses the current PowerShell execution policy.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
try {
    $node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $hint = 'Installe Node.js 22+ LTS puis relance Install.cmd. Install Node.js 22+ LTS and restart Install.cmd. https://nodejs.org/'
    if (-not $node) { throw $hint }
    $version = & $node.Source --version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22) { throw $hint }

    $dest = Join-Path $env:LOCALAPPDATA 'Oscar-IA'
    $programs = [Environment]::GetFolderPath([Environment+SpecialFolder]::Programs)
    if (-not $programs) { throw 'Menu non disponible. Start menu unavailable.' }
    $link = Join-Path $programs 'Oscar IA.lnk'
    if ((Test-Path -LiteralPath $dest) -or (Test-Path -LiteralPath $link)) {
        throw 'Dossier ou raccourci existant. Aucun remplacement. Existing folder or shortcut left untouched.'
    }
    $shell = New-Object -ComObject WScript.Shell
    & $node.Source (Join-Path $PSScriptRoot 'copy.mjs') $dest
    if ($LASTEXITCODE -ne 0) { throw 'Copie impossible. Copy failed.' }
    [void][IO.Directory]::CreateDirectory($programs)
    $temp = Join-Path $programs ('Oscar-' + [Guid]::NewGuid().ToString('N') + '.lnk')
    $shortcut = $shell.CreateShortcut($temp)
    $shortcut.TargetPath = $node.Source
    $shortcut.Arguments = '--import ./portable-profile.mjs bridge.mjs --web'
    $shortcut.WorkingDirectory = Join-Path $dest 'app'
    $shortcut.IconLocation = (Join-Path $dest 'icon.ico') + ',0'
    $shortcut.Description = 'Oscar IA'
    $shortcut.Save()
    [IO.File]::Move($temp, $link)
    Write-Host "Oscar IA est disponible dans le menu Demarrer."
    Write-Host "Oscar IA is available in the Start menu."
    Write-Host $dest
    exit 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
