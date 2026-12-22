# AI Silicon Empire - working rules for Claude

## Always check the latest screenshot

Before acting on any prompt, find the newest image in `C:\Users\George\Pictures\Screenshots` (sort by LastWriteTime)
and Read it. If it relates to the prompt (it shows this game, or the screen or problem the user describes), use it as
context: work out which screen it shows and fix what looks wrong there. If it is unrelated, ignore it and carry on.
Whether it relates decides, not its age: here this replaces the 10-minute limit in the parent folder's CLAUDE.md.

```powershell
Get-ChildItem "$env:USERPROFILE\Pictures\Screenshots" -Filter *.png |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1 FullName, LastWriteTime; Get-Date
```

## Always commit and push

The user plays the live site (https://georgeokwiri254.github.io/3dGPU/) on their phone, so a change only counts
once it is deployed. After every change that passes the checks below, **commit and push to `main` without asking**.
Pushing to `main` runs the "Deploy game to GitHub Pages" workflow.

1. `npx tsc --noEmit`, `npm test` and `npm run build` must all pass first. Never push a failing build.
2. `git add -A src index.html public` (plus any other files you changed), commit with a clear message, then
   `git push origin HEAD:main`.
3. Confirm the deploy finished:
   `curl -s "https://api.github.com/repos/georgeokwiri254/3dGPU/actions/runs?per_page=1"` (`gh` is not installed).
4. Tell the user it is live, and to press **Update** in the game, or reload, to get the new version.
