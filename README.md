# Problem Dashboard on Cloudflare

`problem-dashboard-cloudflare` runs the dashboard on Cloudflare Workers and stores the schedule, checkbox progress, and redo history in D1. The classic view is at `/` and the modern view is at `/problem-dashboard-modern.html`. Both use the same cloud database. The sibling `problem-dashboard` folder still runs the Python dashboard and holds the original JSON source for the one-time import.

[Hosted classic view](https://problem-dashboard-cloudflare.falconsaglevlist.workers.dev/) · [Hosted modern view](https://problem-dashboard-cloudflare.falconsaglevlist.workers.dev/problem-dashboard-modern.html)

## First deployment

Run these commands in PowerShell from `problem-dashboard-cloudflare` with Node.js and npm installed.

```powershell
npm.cmd ci
npx.cmd wrangler login
npx.cmd wrangler whoami
```

For a fresh Cloudflare installation, create the D1 database and put the ID Wrangler prints in the `DB` entry of `wrangler.jsonc`. Use the ID already in the config if you are deploying to the database set up for this project. [Cloudflare D1 setup](https://developers.cloudflare.com/d1/get-started/)

```powershell
npx.cmd wrangler d1 create problem-dashboard-cloudflare-db
```

Finish any edits in the Python dashboard before taking the snapshot. Apply the schema, generate the import from the sibling JSON file, and upload the data to the bound D1 database. Running the import again preserves all existing cloud progress. [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [D1 imports](https://developers.cloudflare.com/d1/best-practices/import-export-data/)

```powershell
npx.cmd wrangler d1 migrations apply DB --remote
npm.cmd run seed:prepare
npx.cmd wrangler d1 execute DB --remote --file .migration/problem-dashboard.seed.sql
```

## Dashboard accounts

Create or edit `.env.dashboard-users.json` to manage the hosted accounts. `admin` can update progress and edit, delete, or reproject redo tasks. `read` can view both dashboards and use the filters. Pick a unique password for each account. This file is ignored by Git and the deployment uploads its contents as the `DASHBOARD_USERS` Worker secret. [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

```json
{
  "editor": { "password": "replace-with-an-editor-password", "role": "admin" },
  "viewer": { "password": "replace-with-a-viewer-password", "role": "read" }
}
```

Run this command on the first deploy and after changing dashboard users or roles.

```powershell
npm.cmd run deploy:users
```

Sign in at the HTTPS URL Wrangler prints. Use a private browser window to try another account if your browser is already signed in. Both views share the imported cloud progress. Edits made through the Python dashboard still go to its local JSON file.

## Local development

Use a disposable password for local Wrangler development. These commands use a separate local D1 database populated from the same one-time import.

```powershell
npm.cmd ci
npx.cmd wrangler d1 migrations apply DB --local
npm.cmd run seed:prepare
npx.cmd wrangler d1 execute DB --local --file .migration/problem-dashboard.seed.sql
@'
DASHBOARD_USERS='{"local-editor":{"password":"dashboard-local-dev","role":"admin"}}'
'@ | Set-Content -LiteralPath .dev.vars -Encoding ascii
npm.cmd run dev
```

Open `http://localhost:8787` and sign in as `local-editor` with password `dashboard-local-dev`.

## Updates and backups

Run `npm.cmd run deploy` for app updates that keep the current accounts. Export a D1 backup with the following commands. Keep the resulting file private because it contains the full dashboard state. [D1 exports](https://developers.cloudflare.com/d1/best-practices/import-export-data/)

```powershell
New-Item -ItemType Directory -Path .migration -Force | Out-Null
npx.cmd wrangler d1 export DB --remote --output .migration/dashboard-backup.sql
```

## Problem tags and redo scheduling

Both views filter agenda items and projected tasks by problem tag. The original catalog is STANDARD. The original 25 EXTRA items start solved in Optional. Intersection of Two Linked Lists and Reverse Linked List II start open on Day 5. Each change to done or redo recalculates the schedule in the same revision as the edit. Run `node --test scripts/dashboard.test.mjs` to check this behavior.

Fresh seeds include the tags. For a database that predates tags, take a private snapshot and generate the revision-guarded update from the project directory.

```powershell
New-Item -ItemType Directory -Force .migration | Out-Null
npx.cmd wrangler d1 execute DB --remote --json --command "SELECT revision, document FROM dashboard_state WHERE id=1" | Set-Content -Encoding utf8 .migration/snapshot.json
node scripts/prepare-tags.mjs .migration/snapshot.json
npx.cmd wrangler d1 execute DB --remote --file .migration/tags.sql
npx.cmd wrangler d1 execute DB --remote --command "SELECT j.value->>'tag' AS tag, count(*) FROM dashboard_state, json_each(document,'$.problems') j GROUP BY tag"
```

If the revision changed before import, the update skips the row. Check the counts and regenerate from a fresh snapshot if required.

## Light preview

Open `/preview.html` for the responsive light layout. It shares `dashboard.js` with the modern view and uses the same live D1 data and account roles. Editor changes are saved immediately.
