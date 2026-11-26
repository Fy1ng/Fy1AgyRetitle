param(
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments
)
$ErrorActionPreference = 'Stop'
$node = (Get-Command node -CommandType Application -ErrorAction SilentlyContinue)?.Source
if (-not $node) { $node = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'Antigravity\bin\agy-node.cmd' }
& $node (Join-Path $PSScriptRoot 'scripts\uninstall.mjs') @Arguments
exit $LASTEXITCODE
