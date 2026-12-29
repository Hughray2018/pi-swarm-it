Option Explicit
Dim fso, shell, repoDir, ps1, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
repoDir = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = fso.BuildPath(repoDir, "scripts\swarm-manager.ps1")
If Not fso.FileExists(ps1) Then
    MsgBox "Manager script not found:" & vbCrLf & ps1, vbCritical, "SWARM IT Manager"
    WScript.Quit 1
End If
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File """ & ps1 & """"
shell.Run cmd, 0, False
