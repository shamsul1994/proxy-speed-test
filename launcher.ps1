# PowerShell launcher for proxy-tester
$P = Split-Path -Parent $MyInvocation.MyCommand.Definition
$exe = Join-Path $P "dist\proxy-tester.exe"
$proxies = Join-Path $P "examples\proxies.txt"
if (Test-Path $exe) {
  Start-Process -FilePath $exe -ArgumentList "--serve --loop --proxies '$proxies'"
} else {
  Write-Host "dist\proxy-tester.exe not found, falling back to node"
  Start-Process -FilePath "node" -ArgumentList "'$P\bin\proxy-tester.js' --serve --loop --proxies '$proxies'"
}
Start-Process "http://127.0.0.1:8787"
