Option Explicit
Dim shell, fso, root, node, agent, command
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
node = fso.BuildPath(root, "node.exe")
agent = fso.BuildPath(root, "agent\windows-agent.mjs")
command = """" & node & """ """ & agent & """"
shell.Run command, 0, False
