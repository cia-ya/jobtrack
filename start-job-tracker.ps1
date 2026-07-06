# 求职投递管理 Agent v3.1 - PowerShell 启动脚本
$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  求职投递管理 Agent v3.1" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if node_modules exists
if (-not (Test-Path "node_modules")) {
    Write-Host "[1/2] 检测到 node_modules 不存在，正在安装依赖..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] npm install 失败，请检查 Node.js 是否已安装。" -ForegroundColor Red
        Write-Host "下载地址：https://nodejs.org/" -ForegroundColor Red
        Read-Host "按 Enter 退出"
        exit 1
    }
    Write-Host "[1/2] 依赖安装完成" -ForegroundColor Green
} else {
    Write-Host "[1/2] 依赖已就绪" -ForegroundColor Green
}

# Check if port 3000 is in use
$portCheck = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Where-Object { $_.State -eq "Listen" }
if ($portCheck) {
    Write-Host ""
    Write-Host "[警告] 端口 3000 已被占用！" -ForegroundColor Red
    Write-Host "占用进程 PID: $($portCheck.OwningProcess)" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "请先关闭占用端口的程序，或执行以下命令释放端口：" -ForegroundColor Yellow
    Write-Host "  Stop-Process -Id $($portCheck.OwningProcess) -Force" -ForegroundColor Gray
    Write-Host ""
    Write-Host "或在 .env 中设置 PORT=其他端口" -ForegroundColor Yellow
    Read-Host "按 Enter 退出"
    exit 1
}

Write-Host "[2/2] 启动服务..." -ForegroundColor Green
Write-Host ""
Write-Host "  本地访问地址: http://localhost:3000" -ForegroundColor White
Write-Host "  按 Ctrl+C 停止服务" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

npm start
