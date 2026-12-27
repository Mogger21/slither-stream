@echo off
setlocal
cd /d "%~dp0"

if not defined TWITCH_CHANNEL (
  set /p "TWITCH_CHANNEL=Twitch channel for direct chat (leave blank to skip): "
)

rem Single-file setup: ChatSnake.exe is the relay itself. No Bun or Node.js needed.
if exist "%~dp0ChatSnake.exe" (
  "%~dp0ChatSnake.exe" %*
  goto :done
)

if defined FREEBUFF_BUN (
  if exist "%FREEBUFF_BUN%" (
    "%FREEBUFF_BUN%" relay.mjs
    goto :done
  )
)

where bun >nul 2>nul
if not errorlevel 1 (
  bun relay.mjs
  goto :done
)

if exist "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" (
  "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" relay.mjs
  goto :done
)

where node >nul 2>nul
if not errorlevel 1 (
  node relay.mjs
  goto :done
)

echo Could not find ChatSnake.exe, Bun, or Node.js.
echo Keep ChatSnake.exe next to this file, or install Bun from https://bun.sh or Node.js 18+ and try again.
pause
exit /b 1

:done
set "CODE=%ERRORLEVEL%"
if not "%CODE%"=="0" pause
exit /b %CODE%
