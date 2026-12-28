Unicode true
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!include "MUI2.nsh"
!include "x64.nsh"
Name "Ontos"
OutFile "dist/Ontos-Setup.exe"
InstallDir "$PROGRAMFILES64\Ontos"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
!define MUI_ICON "app/icon.ico"
!define MUI_UNICON "app/icon.ico"
!define ELECTRON_URL "https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip"
!define ELECTRON_SHA256 "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
!define OLDDIR "$PROGRAMFILES64\Islet"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ontos"

!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Start Ontos"
!define MUI_FINISHPAGE_RUN_FUNCTION Launch
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; Start through Explorer so the app does not inherit the installer's admin rights.
Function Launch
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\Ontos.exe"'
FunctionEnd

!macro StopOld
  nsExec::Exec 'taskkill /F /IM Islet.exe'
  Sleep 1000
  ${If} ${FileExists} "${OLDDIR}\resources\bin\IsletHelper.exe"
    nsExec::Exec '"${OLDDIR}\resources\bin\IsletHelper.exe" restore'
  ${EndIf}
  nsExec::Exec 'taskkill /F /IM IsletHelper.exe'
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
  nsExec::Exec 'taskkill /F /IM Ontos.exe'
  Sleep 1500
  ${If} ${FileExists} "$INSTDIR\resources\bin\OntosHelper.exe"
    nsExec::Exec '"$INSTDIR\resources\bin\OntosHelper.exe" restore'
  ${EndIf}
  nsExec::Exec 'taskkill /F /IM OntosHelper.exe'
  Sleep 500
!macroend

Section "Ontos (required)" SecApp
  SectionIn RO
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Ontos needs 64-bit Windows."
    Abort
  ${EndIf}
  ; the app used to be called Islet: take over its runtime so nothing needs downloading again
  ${IfNot} ${FileExists} "$INSTDIR\Ontos.exe"
  ${AndIf} ${FileExists} "${OLDDIR}\Islet.exe"
  ${AndIf} ${FileExists} "${OLDDIR}\version"
    FileOpen $2 "${OLDDIR}\version" r
    FileRead $2 $1
    FileClose $2
    ${If} $1 == "45.8.2"
      !insertmacro StopApp
      CreateDirectory "$INSTDIR"
      CopyFiles /SILENT "${OLDDIR}\*.*" "$INSTDIR"
      Rename "$INSTDIR\Islet.exe" "$INSTDIR\Ontos.exe"
      RMDir /r "$INSTDIR\resources"
      ${If} ${FileExists} "$INSTDIR\Ontos.exe"
      ${AndIf} ${FileExists} "$INSTDIR\version"
        Goto payload
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ; updating an existing install: the runtime is already there, so nothing needs downloading
  StrCpy $1 ""
  ${If} ${FileExists} "$INSTDIR\Ontos.exe"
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
  System::Call 'Kernel32::SetEnvironmentVariable(t "ONTOS_ZIP", t "$PLUGINSDIR\electron.zip")'
  DetailPrint "Downloading the app runtime from GitHub (about 160 MB)..."
  StrCpy $0 1
  ExecWait '"$WINDIR\Sysnative\curl.exe" --location --fail --retry 3 --progress-bar --output "$PLUGINSDIR\electron.zip" "${ELECTRON_URL}"' $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "The download failed. Check your internet connection and run setup again." /SD IDOK
    Abort
  ${EndIf}
  DetailPrint "Checking the download..."
  nsExec::Exec `"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "if ((Get-FileHash -LiteralPath $$env:ONTOS_ZIP -Algorithm SHA256).Hash -ne '${ELECTRON_SHA256}') { exit 1 }"`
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
  Delete "$INSTDIR\Ontos.exe"
  Rename "$INSTDIR\electron.exe" "$INSTDIR\Ontos.exe"
  payload:
  SetOutPath "$INSTDIR"
  File /r "dist/payload/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Ontos.lnk" "$INSTDIR\Ontos.exe" "" "$INSTDIR\resources\app\icon.ico"
  SetRegView 64
  WriteRegStr HKLM "${UNKEY}" "DisplayName" "Ontos"
  WriteRegStr HKLM "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNKEY}" "DisplayIcon" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKLM "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKLM "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNKEY}" "NoRepair" 1

  ; remove the old Islet install (settings are copied over by the app on first start)
  ReadRegStr $3 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Islet"
  ${If} $3 != ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Ontos" '"$INSTDIR\Ontos.exe"'
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Islet"
  ${EndIf}
  Delete "$SMPROGRAMS\Islet.lnk"
  Delete "$DESKTOP\Islet.lnk"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Islet"
  !insertmacro RemoveFiles "${OLDDIR}" "Islet.exe"
SectionEnd

Section "Desktop shortcut" SecDesk
  CreateShortcut "$DESKTOP\Ontos.lnk" "$INSTDIR\Ontos.exe" "" "$INSTDIR\resources\app\icon.ico"
SectionEnd

Section "FPS counter permission (adds you to Performance Log Users)" SecFps
  nsExec::Exec `"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "Add-LocalGroupMember -SID S-1-5-32-559 -Member ([Security.Principal.WindowsIdentity]::GetCurrent().Name)"`
SectionEnd

Section "Uninstall"
  !insertmacro StopApp
  Delete "$SMPROGRAMS\Ontos.lnk"
  Delete "$DESKTOP\Ontos.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Ontos"
  SetRegView 64
  DeleteRegKey HKLM "${UNKEY}"
  !insertmacro RemoveFiles "$INSTDIR" "Ontos.exe"
SectionEnd
