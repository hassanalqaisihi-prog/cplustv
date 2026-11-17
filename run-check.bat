@echo off
cd /d "%~dp0"
echo ==== CPlus TV: install / check / build ==== > check-log.txt
where node >> check-log.txt 2>&1
if errorlevel 1 (echo Node.js is not installed. Install it from nodejs.org then run again. & echo NODE_MISSING >> check-log.txt & pause & exit /b 1)
echo [1/4] Installing dependencies...
call npx --yes pnpm@10.4.1 install --frozen-lockfile >> check-log.txt 2>&1
echo INSTALL_EXIT=%errorlevel% >> check-log.txt
echo [2/4] Type check...
call npx --yes pnpm@10.4.1 check > check-types.txt 2>&1
echo CHECK_EXIT=%errorlevel% >> check-log.txt
echo [3/4] Unit tests (no database needed)...
call npx --yes pnpm@10.4.1 vitest run shared client/src > check-tests.txt 2>&1
echo TEST_EXIT=%errorlevel% >> check-log.txt
echo [4/4] Build...
call npx --yes pnpm@10.4.1 build > check-build.txt 2>&1
echo BUILD_EXIT=%errorlevel% >> check-log.txt
echo DONE >> check-log.txt
echo.
echo Finished. Results: check-log.txt, check-types.txt, check-tests.txt, check-build.txt
pause
