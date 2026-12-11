# Construit EN UNE FOIS l'APK (site / membres) et le .aab (Google Play) a partir du MEME code, avec verifications.
# Usage, depuis le dossier de l'app :  .\scripts\construire-android.ps1
# Ensuite : publier-membres.ps1 (APK) et envoi du .aab sur la Play Console, LE MEME JOUR (voir README).
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$debut = Get-Date

# 1. Bonne branche, rien d'oublie
$branche = (git branch --show-current).Trim()
if ($branche -ne 'android-16') { throw "ARRET : branche '$branche'. Faire : git switch android-16" }
$modifs = git status --porcelain --untracked-files=no
if ($modifs) { throw "ARRET : modifications non commitees (faire le commit d'abord) :`n$modifs" }

# 2. L'app doit parler au serveur api.chay.fr (jamais a l'ancien Base44)
if (-not (Select-String -Path 'src\api\backendConfig.js' -Pattern "VITE_BACKEND \|\| 'pocketbase'" -Quiet)) {
  throw "ARRET : src\api\backendConfig.js ne vise plus PocketBase (api.chay.fr) par defaut."
}
$env:VITE_BACKEND = 'pocketbase'
# 1.4.16 : les variables du PC (.env.local, faite pour les essais en local) ne doivent pas entrer dans l'app publiee :
# sans ces deux lignes, l'app visait http://127.0.0.1:8090 (refuse par publier-membres, heureusement).
$env:VITE_PB_URL = 'https://api.chay.fr'
$env:VITE_PUBLIC_APP_URL = 'https://membres.chay.fr'

# 3. Version : build.gradle = premiere entree de src\lib\nouveautes.js
$gradle = Get-Content 'android\app\build.gradle' -Raw
$code = [regex]::Match($gradle, 'versionCode (\d+)').Groups[1].Value
$nom = [regex]::Match($gradle, 'versionName "([^"]+)"').Groups[1].Value
$premiere = [regex]::Match((Get-Content 'src\lib\nouveautes.js' -Raw), 'version: "([^"]+)"').Groups[1].Value
if ($premiere -ne $nom) { throw "ARRET : build.gradle dit $nom mais nouveautes.js commence par $premiere." }

# 4. Un seul site construit, puis les deux paquets Android
npm run android:sync
if ($LASTEXITCODE -ne 0) { throw "ARRET : echec de la construction du site de l'app." }
Push-Location android
try {
  .\gradlew.bat assembleRelease bundlePlay
  if ($LASTEXITCODE -ne 0) { throw "ARRET : echec de Gradle." }
} finally { Pop-Location }

# 5. Aucune adresse de test dans le site de l'app (meme controle que publier-membres)
$test = Get-ChildItem 'android\app\src\main\assets\public' -Recurse -Include *.js,*.html,*.json |
  Select-String -Pattern 'https?://127\.0\.0\.1|:8090\b|:8092\b' -List
if ($test) { throw "ARRET : adresse de test dans l'app : $($test[0].Path). Rien n'est a publier." }

# 6. Les deux fichiers doivent etre neufs
$apk = 'android\app\build\outputs\apk\release\app-release.apk'
$aab = 'android\app\build\outputs\bundle\play\app-play.aab'
foreach ($f in @($apk, $aab)) {
  if (-not (Test-Path $f)) { throw "ARRET : $f absent." }
  if ((Get-Item $f).LastWriteTime -lt $debut) { throw "ARRET : $f n'a pas ete reconstruit." }
}

Write-Host ""
Write-Host "Version $nom (code $code), commit $((git rev-parse --short HEAD).Trim())"
Write-Host "APK (membres)       : $apk"
Write-Host "  sha256 $((Get-FileHash $apk -Algorithm SHA256).Hash.ToLower())"
Write-Host "AAB (Google Play)   : $aab"
Write-Host "A FAIRE LE MEME JOUR : publier-membres.ps1, puis envoyer le .aab (code $code) sur la Play Console."
Write-Host "CONSTRUIT_version_${nom}_code_$code" -ForegroundColor Green
