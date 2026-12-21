$ErrorActionPreference = "Continue"


$BackendDir = "C:\Users\lover\Downloads\test-app\backend"
$PythonExe  = Join-Path $BackendDir ".venv\Scripts\python.exe"
$LogDir     = Join-Path $BackendDir "logs"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$LogFile = Join-Path $LogDir ("reconciler_" + (Get-Date -Format "yyyy-MM-dd") + ".log")
Set-Location $BackendDir
"[$(Get-Date -Format o)] Starting reconciler" | Out-File -FilePath $LogFile -Append -Encoding utf8
& $PythonExe -u -m app.workers.subscription_reconciler 2>&1 | Out-File -FilePath $LogFile -Append -Encoding utf8
$exitCode = $LASTEXITCODE
"[$(Get-Date -Format o)] Exit code: $exitCode" | Out-File -FilePath $LogFile -Append -Encoding utf8
exit $exitCode