$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$index = Get-Content -Raw (Join-Path $PSScriptRoot '..\index.html')
$css = Get-Content -Raw (Join-Path $PSScriptRoot '..\desk.css')
$logoPath = Join-Path $PSScriptRoot '..\assets\skydive-local-crest.svg'
if ($index -notmatch '<img class="brand-mark" src="assets/skydive-local-crest\.svg"') {
    throw 'Masthead does not reference the local crest'
}
if ($index -notmatch 'rel="icon" type="image/svg\+xml" href="assets/skydive-local-crest\.svg"') {
    throw 'Favicon does not reference the local crest'
}
if (-not (Test-Path -LiteralPath $logoPath -PathType Leaf)) {
    throw 'Local crest asset is missing'
}
$svg = Get-Content -Raw $logoPath
if ($svg -notmatch '<svg\b' -or $svg -notmatch '</svg>') {
    throw 'Crest is not a complete SVG document'
}
if ($svg -match '<script\b|<foreignObject\b|\bhref\s*=') {
    throw 'Crest must not contain script, foreign content, or external references'
}
if ($css -notmatch '\.brand-mark\s*\{[^}]*width:\s*42px' -or
    $css -notmatch '\.brand-mark\s*\{[^}]*height:\s*42px') {
    throw 'Masthead crest sizing is missing'
}
Write-Host 'PASS: local crest referenced by masthead and favicon'
Write-Host 'PASS: SVG is present and contains no script or external references'
Write-Host 'PASS: masthead crest dimensions are defined'
