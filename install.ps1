param(
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments
)
$ErrorActionPreference = 'Stop'
$candidates = @()
$cmd = Get-Command node -CommandType Application -ErrorAction SilentlyContinue
if ($cmd) { $candidates += $cmd.Source }
$appData = [Environment]::GetFolderPath('ApplicationData')
$candidates += (Join-Path $appData 'Antigravity\bin\agy-node.cmd')

$runtime = $null
foreach ($candidate in $candidates) {
  if (-not (Test-Path -LiteralPath $candidate)) { continue }
  $ok = & $candidate -p "const [a,b]=process.versions.node.split('.').map(Number); a>22||(a===22&&b>=13)" 2>$null
  if ($LASTEXITCODE -eq 0 -and "$ok".Trim() -eq 'true') { $runtime = $candidate; break }
}
if (-not $runtime) {
  throw 'Node.js >= 22.13 not found. Please install Node.js 22.13+ or launch Antigravity once.'
}
& $runtime (Join-Path $PSScriptRoot 'scripts\install.mjs') @Arguments
exit $LASTEXITCODE
