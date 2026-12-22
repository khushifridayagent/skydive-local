# Desktop launch and stop controls

This is an opt-in convenience for the **supervised Windows fixture pilot**, not a claim of full desktop-agent capability.

## Install the desktop icon

Extract the project folder to a stable location first. Open Windows PowerShell 5.1 in that folder and run:

\`\`\`powershell
powershell.exe -NoLogo -NoProfile -File .\windows-pilot\Install-Desktop-Shortcut.ps1
\`\`\`

The script creates exactly one **Skydive Local** shortcut on the current user's Desktop. It does not install a service, add a startup task, request administrator access, change execution policy, download dependencies, or start the app. Double-click the icon to launch the controller.

If the project folder is moved, remove the old shortcut and run the installer again from the new location.

## Turn it off

- While a task is armed or running, use the in-app **Stop** button or Esc to disarm it.
- To turn the pilot fully off, close the controller window. Its owned fixture closes with it; no background service remains.
- Double-click the Desktop icon to start a fresh session. The pilot does not auto-resume or restore an old fixture.

## Remove the desktop icon

\`\`\`powershell
powershell.exe -NoLogo -NoProfile -File .\windows-pilot\Remove-Desktop-Shortcut.ps1
\`\`\`

Removal verifies that the shortcut points to this exact project launcher. A same-named shortcut for another program is left untouched.

## Current capability boundary

The shortcut launches the existing owned-fixture pilot only. It does not add screen capture, arbitrary application control, OpenAI connectivity, voice, overlays, or cross-process writes. Those require separate implementations and acceptance tests; do not infer them from a working desktop icon.
