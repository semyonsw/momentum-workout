<#
  build-apk.ps1 - the release build from CLAUDE.md, on the Windows box, as one command.

  Pulls nothing and commits nothing: it builds what is checked out. Run it from
  the repo root (the one-liner in the release notes does `git pull` first):

      powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1

  Five steps, each announced as [n/5] with an overall percentage; the long one,
  Gradle, also draws its own live progress bar (`--console=rich`, e.g.
  `<=====--------> 41% EXECUTING [3m 12s]`). It stops at the first step that
  fails, and says which.

  Why a script and not a pasted line: the build needs JAVA_HOME and the SDK set
  per command (neither is on this machine's PATH), the signing flags, a prebuild
  because app.json changed, and the copy to `momentum-workout-<version>.apk` -
  six things a one-liner gets subtly wrong, and this file can be tested.

  JDK: CLAUDE.md names 17, this box has had 21 since; both build. The newest
  `jdk-*` under C:\Program Files\Microsoft wins unless JAVA_HOME is already set.

  Long paths: Gradle's C++ steps fail with `CreateProcess error=2` when the repo
  sits under a very deep folder (the full path to `prefab_command.bat` passes
  260 characters). A subst drive does not help - Gradle resolves it back. Build
  from a shorter path instead; the script warns when the repo path looks long.
#>

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $repo

$steps = 5
function Step([int]$n, [string]$what) {
  $pct = [int](($n - 1) * 100 / $steps)
  Write-Host ''
  Write-Host ("[{0}/{1}] {2,3}%  {3}" -f $n, $steps, $pct, $what) -ForegroundColor Cyan
  Write-Progress -Activity 'Building Momentum Workout APK' -Status $what -PercentComplete $pct
}
function Check([string]$what) {
  if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)." }
}

$version = (Get-Content (Join-Path $repo 'app.json') -Raw | ConvertFrom-Json).expo.version
$apk = "momentum-workout-$version.apk"
Write-Host "Momentum Workout $version -> $apk" -ForegroundColor Green
if ($repo.Length -gt 120) {
  Write-Warning "The repo path is $($repo.Length) characters long. If Gradle fails with 'CreateProcess error=2', build from a shorter folder."
}

if (-not $env:JAVA_HOME -or -not (Test-Path $env:JAVA_HOME)) {
  $jdk = Get-ChildItem 'C:\Program Files\Microsoft' -Directory -Filter 'jdk-*' -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending | Select-Object -First 1
  if (-not $jdk) { throw 'No JDK found under C:\Program Files\Microsoft. Install JDK 17 or 21.' }
  $env:JAVA_HOME = $jdk.FullName
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = 'E:\android-sdk' }
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
if (-not (Test-Path $env:ANDROID_HOME)) { throw "Android SDK not found at $env:ANDROID_HOME." }
Write-Host "JDK  $env:JAVA_HOME"
Write-Host "SDK  $env:ANDROID_HOME"

Step 1 'Installing packages (npm install)'
npm install --no-audit --no-fund
Check 'npm install'

Step 2 'Regenerating the Android project (expo prebuild)'
$env:CI = '1'
npx expo prebuild -p android
Check 'expo prebuild'
$props = Join-Path $repo 'android\local.properties'
# Java-properties escaping: E\:\\android-sdk is a real double backslash in the file.
$sdkLine = 'sdk.dir=' + ($env:ANDROID_HOME -replace '\\', '\\' -replace ':', '\:')
Set-Content -Path $props -Value $sdkLine -Encoding ascii

Step 3 'Building the release APK (Gradle, about 6-10 minutes)'
Push-Location (Join-Path $repo 'android')
try {
  $keystore = Join-Path $repo 'android\app\debug.keystore'
  & .\gradlew.bat assembleRelease --console=rich `
    -PreactNativeArchitectures=arm64-v8a `
    "-PWT_STORE_FILE=$keystore" -PWT_STORE_PASSWORD=android `
    -PWT_KEY_ALIAS=androiddebugkey -PWT_KEY_PASSWORD=android
  Check 'Gradle assembleRelease'
} finally {
  Pop-Location
}

Step 4 "Copying to $apk"
Copy-Item (Join-Path $repo 'android\app\build\outputs\apk\release\app-release.apk') (Join-Path $repo $apk) -Force

Step 5 'Verifying the APK (signer, version, no microphone)'
$bt = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory | Sort-Object Name -Descending | Select-Object -First 1
$signer = & (Join-Path $bt.FullName 'apksigner.bat') verify --print-certs $apk | Select-String 'certificate DN'
$badging = & (Join-Path $bt.FullName 'aapt2.exe') dump badging $apk
Write-Host "  $signer"
Write-Host "  $($badging | Select-Object -First 1)"
if ("$signer" -notmatch 'CN=Android Debug') { throw 'Signed with the wrong key: this APK would not update the phone.' }
if ($badging -match 'RECORD_AUDIO') { throw 'The APK asks for the microphone (RECORD_AUDIO).' }

Write-Progress -Activity 'Building Momentum Workout APK' -Completed
Write-Host ''
Write-Host "[done] 100%  $apk is ready in the repo root. Copy it to the phone and install it over the old app." -ForegroundColor Green
