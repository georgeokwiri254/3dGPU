# AI Silicon Empire - working rules for Claude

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
