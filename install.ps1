# LombreScripts installer for the Kute Krunker client (https://github.com/NullDev/Kute)
# Puts the scripts in Documents\kute\scripts. Running it again updates them.
#   One-liner: irm https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/install.ps1 | iex

& {
    $source = 'https://raw.githubusercontent.com/LombreBlanche34/LombreScripts/main/scripts'
    $files  = 'lombreModules.js', 'kovaaks.js', 'noCustomWeaponSounds.js', 'noSkins.js', 'spawnAlert.js', 'soundMixer.js'
    # Older single-file versions of the same scripts: they would run twice next to the new ones
    $legacy = 'kovaaks_simulator.js', 'no_custom-weapon-sounds.js', 'no_custom_weapon_sounds.js'
    $kute   = Join-Path $env:USERPROFILE 'Documents\kute'
    $target = Join-Path $kute 'scripts'
    # Run from a downloaded ZIP: use the files next to this script instead of downloading them
    $local  = if ($PSScriptRoot) { Join-Path $PSScriptRoot 'scripts' } else { $null }

    Write-Host ''
    Write-Host '  LombreScripts installer for Kute' -ForegroundColor Cyan
    Write-Host '  --------------------------------' -ForegroundColor Cyan

    if (-not (Test-Path $kute)) {
        Write-Host "  Kute was not found ($kute)." -ForegroundColor Red
        Write-Host '  Install Kute, open it once, then run this installer again.' -ForegroundColor Red
        return
    }

    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        New-Item -ItemType Directory -Force -Path $target | Out-Null

        foreach ($file in $files) {
            $dest = Join-Path $target $file
            if ($local -and (Test-Path (Join-Path $local $file))) {
                Copy-Item -Force (Join-Path $local $file) $dest
            } else {
                $tmp = "$dest.download"
                Invoke-WebRequest -UseBasicParsing -Uri "$source/$file" -OutFile $tmp
                Move-Item -Force $tmp $dest
            }
            Write-Host "  [OK] $file" -ForegroundColor Green
        }

        foreach ($file in $legacy) {
            $old = Join-Path $target $file
            if (Test-Path $old) {
                Move-Item -Force $old "$old.old"
                Write-Host "  Old version turned off: $file (renamed to $file.old)" -ForegroundColor Yellow
            }
        }

        Write-Host ''
        Write-Host '  Done! Restart Kute to load the scripts.' -ForegroundColor Green
        Write-Host '  Settings: open the Krunker menu and click "Modules".'
    } catch {
        Write-Host ''
        Write-Host "  Install failed: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host '  Check your internet connection and try again.' -ForegroundColor Red
    }
    Write-Host ''
}
