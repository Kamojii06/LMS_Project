@echo off
chcp 65001 >nul
echo ==========================================
echo    SYNCING ALL CHANGES TO GITHUB
echo ==========================================
echo.

set "msgfile=%TEMP%\lms_commit_msg.txt"

:readtitle
set "msg="
set /p msg="Enter commit title: "
if not defined msg goto readtitle
> "%msgfile%" echo %msg%
>> "%msgfile%" echo.

echo Enter commit description (one line at a time, press Enter on an empty line to finish):
:readdesc
set "line="
set /p line="> "
if not defined line goto donedesc
>> "%msgfile%" echo %line%
goto readdesc
:donedesc

echo.
echo [1/2] Committing and pushing Admin Submodule (Private Repo)...
pushd app\admin
if errorlevel 1 goto fail

git add .
git diff --cached --quiet
if errorlevel 1 (
    git commit -F "%msgfile%"
    if errorlevel 1 (
        popd
        goto fail
    )
)

git checkout -B main >nul 2>&1
git push origin HEAD:main
if errorlevel 1 (
    echo [ERROR] Failed to push app/admin to origin/main! Aborting root push so Vercel stays in sync.
    popd
    goto fail
)
popd

echo.
echo [2/2] Committing and pushing Main Repository (Public Repo)...
git add .
git diff --cached --quiet
if errorlevel 1 (
    git commit -F "%msgfile%"
    if errorlevel 1 goto fail
)

git push origin HEAD:main
if errorlevel 1 (
    echo [ERROR] Failed to push root repository to origin/main!
    goto fail
)

if exist "%msgfile%" del "%msgfile%"

echo.
echo ==========================================
echo    SUCCESS! ALL CHANGES HAVE BEEN PUSHED.
echo ==========================================
pause
exit /b 0

:fail
if exist "%msgfile%" del "%msgfile%"
echo.
echo ==========================================
echo    ABORTED DUE TO GIT ERROR ABOVE.
echo ==========================================
pause
exit /b 1
