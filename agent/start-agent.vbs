Option Explicit
Dim shell, fso, root, node, agent, engine, configDir, configPath, command
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

root = fso.GetParentFolderName(WScript.ScriptFullName)
node = fso.BuildPath(root, "node.exe")
agent = fso.BuildPath(root, "agent\windows-agent.mjs")
engine = fso.BuildPath(root, "BabaPrintEngine.exe")
configDir = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%")
configPath = fso.BuildPath(configDir, "BabaPrint\agent.json")

If Not fso.FileExists(node) Then
  MsgBox "BABA QR Print cannot start because the bundled Node.js runtime is missing." & vbCrLf & _
    "Repair or reinstall BABA QR Print using the latest installer.", vbCritical, "BABA QR Print"
  WScript.Quit 2
End If

If Not fso.FileExists(agent) Then
  MsgBox "BABA QR Print cannot start because agent\windows-agent.mjs is missing." & vbCrLf & _
    "Do not rename the file. Repair or reinstall the latest BABA QR Print installer.", vbCritical, "BABA QR Print"
  WScript.Quit 2
End If

If Not fso.FileExists(engine) Then
  MsgBox "BABA QR Print cannot start because BabaPrintEngine.exe is missing." & vbCrLf & _
    "Repair or reinstall BABA QR Print using the latest installer.", vbCritical, "BABA QR Print"
  WScript.Quit 2
End If

If Not fso.FileExists(configPath) Then
  MsgBox "This printer has not been connected yet." & vbCrLf & _
    "Open Connect BABA QR Printer from the Start menu and complete website pairing first.", vbInformation, "BABA QR Print"
  WScript.Quit 2
End If

shell.CurrentDirectory = root
command = """" & node & """ """ & agent & """"
shell.Run command, 0, False
