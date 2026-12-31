#define AppName "BABA QR Print Agent"
#define AppVersion "0.1.0"
[Setup]
AppId={{D8A6F7E0-9C9B-4B9E-8C2F-3D56D52C0B41}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=BABA'S CYBER CAFE
DefaultDirName={localappdata}\Programs\BabaPrint
DefaultGroupName=BABA QR Print
PrivilegesRequired=lowest
OutputDir=..\dist\installer
OutputBaseFilename=Baba-QR-Print-Setup-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64
UninstallDisplayIcon={app}\BabaPrintEngine.exe
DisableProgramGroupPage=yes

[Files]
Source: "..\dist\engine\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
Source: "..\dist\node\node.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\agent\windows-agent.mjs"; DestDir: "{app}\agent"; Flags: ignoreversion
Source: "..\agent\configure-agent.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\agent\start-agent.vbs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD-PARTY-NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Connect BABA QR Printer"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\configure-agent.ps1"""; WorkingDir: "{app}"
Name: "{group}\Start BABA QR Print Agent"; Filename: "wscript.exe"; Parameters: """{app}\start-agent.vbs"""; WorkingDir: "{app}"
Name: "{userstartup}\BABA QR Print Agent"; Filename: "wscript.exe"; Parameters: """{app}\start-agent.vbs"""; WorkingDir: "{app}"
Name: "{group}\Uninstall BABA QR Print"; Filename: "{uninstallexe}"

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\configure-agent.ps1"""; Description: "Connect this printer to your shop website now"; Flags: postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\BabaPrint"
