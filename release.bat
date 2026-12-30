@echo off
rem Run after changing the files: uploads them and releases a new version.
cd /d "%~dp0"
if not exist .git (echo Run publish.bat first. & goto end)
set /p V=New version number, higher than the last one (for example 2.1.0): 
if /i "%V:~0,1%"=="v" set V=%V:~1%
set /p HELPED=Did Claude help with these changes? (y/n): 
git add -A
if /i "%HELPED%"=="y" (
  git commit --allow-empty -m "Algae %V%" --trailer "Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>"
) else (
  git commit --allow-empty -m "Algae %V%"
)
git push || (echo The upload failed. Copy the lines above and send them to Claude. & goto end)
git tag v%V% || goto end
git push origin v%V%
echo.
echo Done. Check the Actions tab of your repository.
:end
pause
