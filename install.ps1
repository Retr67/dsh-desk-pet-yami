# DSH 桌宠（金色暗影 Yami）一键安装脚本
# 标准 dsh 插件一行命令安装到 web profile：
#   powershell -ExecutionPolicy Bypass -File .\install.ps1
$ErrorActionPreference = 'Stop'
$Repo = 'https://github.com/Retr67/dsh-desk-pet-yami.git'
Write-Host "==> 安装 dsh-desk-pet（金色暗影 Yami）到 web profile ..." -ForegroundColor Cyan
npx -y @deepseek-ai/dsh plugin --profile web add $Repo
Write-Host "==> 完成。请重启 dsh web，并刷新浏览器页面。" -ForegroundColor Green
