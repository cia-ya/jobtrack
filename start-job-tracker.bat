@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================
echo   求职投递管理 Agent v3.1
echo ========================================
echo.

:: Check if node_modules exists
if not exist "node_modules\" (
    echo [1/2] 检测到 node_modules 不存在，正在安装依赖...
    call npm install
    if %errorlevel% neq 0 (
        echo [错误] npm install 失败，请检查 Node.js 是否已安装。
        echo 下载地址：https://nodejs.org/
        pause
        exit /b 1
    )
    echo [1/2] 依赖安装完成
) else (
    echo [1/2] 依赖已就绪
)

:: Check if port 3000 is in use
netstat -ano | findstr ":3000.*LISTENING" >nul
if %errorlevel% equ 0 (
    echo.
    echo [警告] 端口 3000 已被占用！
    echo 请先关闭占用端口的程序，或在 .env 中设置 PORT=其他端口
    echo.
    echo 查看占用端口的进程：
    echo   netstat -ano ^| findstr ":3000"
    echo.
    pause
    exit /b 1
)

echo [2/2] 启动服务...
echo.
echo   本地访问地址: http://localhost:3000
echo   按 Ctrl+C 停止服务
echo ========================================
echo.

npm start
pause
