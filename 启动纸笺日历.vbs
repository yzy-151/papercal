Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = dir
releaseExe = dir & "\release\win-unpacked\" & ChrW(&H65E5) & ChrW(&H8BB0) & ChrW(&H65E5) & ".exe"
If fso.FileExists(releaseExe) Then
  WshShell.Run """" & releaseExe & """", 0, False
Else
  electronExe = dir & "\node_modules\electron\dist\electron.exe"
  WshShell.Run """" & electronExe & """ .", 0, False
End If
