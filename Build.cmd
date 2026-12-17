@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "CSC=%SystemRoot%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo Windows x64 with .NET Framework 4.8 is required.
  popd
  exit /b 1
)
if not exist dist mkdir dist
"%CSC%" /nologo /codepage:65001 /optimize+ /target:winexe /platform:x64 /out:dist\AxolotlSkin-Setup.exe /win32icon:src\axolotl.ico /resource:src\pet.json,pet.json /resource:src\PET.md,PET.md /resource:LICENSE,license.txt /resource:THIRD_PARTY_NOTICES.txt,notices.txt /resource:src\overlay.js,overlay.js /resource:src\activity.js,activity.js /resource:src\desktop.ps1,desktop.ps1 /reference:System.Web.Extensions.dll /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll src\Desktop.cs src\Setup.cs src\Activity.cs src\Pet.cs
set "result=%errorlevel%"
popd
exit /b %result%
