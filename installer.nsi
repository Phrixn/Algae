Unicode true
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!include "MUI2.nsh"
!include "x64.nsh"
Name "Algae"
OutFile "dist/algae-Setup.exe"
InstallDir "$PROGRAMFILES64\algae"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
!define MUI_ICON "app/icon.ico"
!define MUI_UNICON "app/icon.ico"
!define ELECTRON_URL "https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip"
!define ELECTRON_SHA256 "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\algae"

!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Start Algae"
!define MUI_FINISHPAGE_RUN_FUNCTION Launch
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Start through Explorer so the app does not inherit the installer's admin rights.
Function Launch
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\algae.exe"'
FunctionEnd

; the app was called Islet, then Ontos
!macro StopNamed NAME
  nsExec::Exec 'taskkill /F /IM ${NAME}.exe'
  Sleep 1000
  ${If} ${FileExists} "$PROGRAMFILES64\${NAME}\resources\bin\${NAME}Helper.exe"
    nsExec::Exec '"$PROGRAMFILES64\${NAME}\resources\bin\${NAME}Helper.exe" restore'
  ${EndIf}
  nsExec::Exec 'taskkill /F /IM ${NAME}Helper.exe'
!macroend
!macro StopOld
  !insertmacro StopNamed "Ontos"
  !insertmacro StopNamed "Islet"
!macroend

; only remove what was installed, never the whole folder
!macro RemoveFiles DIR EXE
  RMDir /r "${DIR}\resources"
  RMDir /r "${DIR}\locales"
  Delete "${DIR}\*.pak"
  Delete "${DIR}\*.dll"
  Delete "${DIR}\*.bin"
  Delete "${DIR}\*.dat"
  Delete "${DIR}\vk_swiftshader_icd.json"
  Delete "${DIR}\version"
  Delete "${DIR}\LICENSE"
  Delete "${DIR}\LICENSES.chromium.html"
  Delete "${DIR}\${EXE}"
  Delete "${DIR}\Uninstall.exe"
  RMDir "${DIR}"
!macroend

!macro StopApp
  !insertmacro StopOld
  nsExec::Exec 'taskkill /F /IM algae.exe'
  Sleep 1500
  ${If} ${FileExists} "$INSTDIR\resources\bin\algaeHelper.exe"
    nsExec::Exec '"$INSTDIR\resources\bin\algaeHelper.exe" restore'
  ${EndIf}
  nsExec::Exec 'taskkill /F /IM algaeHelper.exe'
  Sleep 500
!macroend

!macro TakeOver NAME
  ${IfNot} ${FileExists} "$INSTDIR\algae.exe"
  ${AndIf} ${FileExists} "$PROGRAMFILES64\${NAME}\${NAME}.exe"
  ${AndIf} ${FileExists} "$PROGRAMFILES64\${NAME}\version"
    FileOpen $2 "$PROGRAMFILES64\${NAME}\version" r
    FileRead $2 $1
    FileClose $2
    ${If} $1 == "45.8.2"
      !insertmacro StopApp
      CreateDirectory "$INSTDIR"
      CopyFiles /SILENT "$PROGRAMFILES64\${NAME}\*.*" "$INSTDIR"
      Rename "$INSTDIR\${NAME}.exe" "$INSTDIR\algae.exe"
      RMDir /r "$INSTDIR\resources"
      ${If} ${FileExists} "$INSTDIR\algae.exe"
      ${AndIf} ${FileExists} "$INSTDIR\version"
        Goto payload
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro Forget NAME
  ReadRegStr $3 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  ${If} $3 != ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "algae" '"$INSTDIR\algae.exe"'
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  ${EndIf}
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  SetRegView 64
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${NAME}"
  !insertmacro RemoveFiles "$PROGRAMFILES64\${NAME}" "${NAME}.exe"
!macroend

Section "Algae (required)" SecApp
  SectionIn RO
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Algae needs 64-bit Windows."
    Abort
  ${EndIf}
  ; installed under an earlier name: take over its runtime so nothing needs downloading again
  !insertmacro TakeOver "Ontos"
  !insertmacro TakeOver "Islet"
  ; updating an existing install: the runtime is already there, so nothing needs downloading
  StrCpy $1 ""
  ${If} ${FileExists} "$INSTDIR\algae.exe"
  ${AndIf} ${FileExists} "$INSTDIR\version"
    FileOpen $2 "$INSTDIR\version" r
    FileRead $2 $1
    FileClose $2
  ${EndIf}
  ${If} $1 == "45.8.2"
    !insertmacro StopApp
    RMDir /r "$INSTDIR\resources"
    Goto payload
  ${EndIf}

  ; download and verify before touching anything, so a failure leaves the PC as it was
  InitPluginsDir
  System::Call 'Kernel32::SetEnvironmentVariable(t "ALGAE_ZIP", t "$PLUGINSDIR\electron.zip")'
  DetailPrint "Downloading the app runtime from GitHub (about 160 MB)..."
  StrCpy $0 1
  ExecWait '"$WINDIR\Sysnative\curl.exe" --location --fail --retry 3 --progress-bar --output "$PLUGINSDIR\electron.zip" "${ELECTRON_URL}"' $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "The download failed. Check your internet connection and run setup again." /SD IDOK
    Abort
  ${EndIf}
  DetailPrint "Checking the download..."
  nsExec::Exec `"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "if ((Get-FileHash -LiteralPath $$env:ALGAE_ZIP -Algorithm SHA256).Hash -ne '${ELECTRON_SHA256}') { exit 1 }"`
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "The downloaded file did not match the expected checksum, so setup stopped." /SD IDOK
    Abort
  ${EndIf}

  !insertmacro StopApp
  RMDir /r "$INSTDIR\resources"
  SetOutPath "$INSTDIR"
  DetailPrint "Unpacking..."
  nsExec::Exec '"$WINDIR\Sysnative\tar.exe" -xf "$PLUGINSDIR\electron.zip" -C "$INSTDIR"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Could not unpack the runtime." /SD IDOK
    Abort
  ${EndIf}
  Delete "$INSTDIR\resources\default_app.asar"
  Delete "$INSTDIR\algae.exe"
  Rename "$INSTDIR\electron.exe" "$INSTDIR\algae.exe"
  payload:
  SetOutPath "$INSTDIR"
  File /r "dist/payload/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  Delete "$SMPROGRAMS\Algae.lnk" ; an older shortcut would keep its small "a"
  CreateShortcut "$SMPROGRAMS\Algae.lnk" "$INSTDIR\algae.exe" "" "$INSTDIR\resources\app\icon.ico"
  SetRegView 64
  WriteRegStr HKLM "${UNKEY}" "DisplayName" "Algae"
  WriteRegStr HKLM "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNKEY}" "DisplayIcon" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKLM "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKLM "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNKEY}" "NoRepair" 1

  ; remove installs under earlier names (settings are copied over by the app on first start)
  !insertmacro Forget "Ontos"
  !insertmacro Forget "Islet"
SectionEnd

Section "Desktop shortcut" SecDesk
  Delete "$DESKTOP\Algae.lnk" ; an older shortcut would keep its small "a"
  CreateShortcut "$DESKTOP\Algae.lnk" "$INSTDIR\algae.exe" "" "$INSTDIR\resources\app\icon.ico"
SectionEnd

Section "FPS counter permission (adds you to Performance Log Users)" SecFps
  nsExec::Exec `"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "Add-LocalGroupMember -SID S-1-5-32-559 -Member ([Security.Principal.WindowsIdentity]::GetCurrent().Name)"`
SectionEnd

Section "Uninstall"
  !insertmacro StopApp
  Delete "$SMPROGRAMS\Algae.lnk"
  Delete "$DESKTOP\Algae.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "algae"
  SetRegView 64
  DeleteRegKey HKLM "${UNKEY}"
  !insertmacro RemoveFiles "$INSTDIR" "algae.exe"
SectionEnd
