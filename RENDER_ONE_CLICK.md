# Finish publish (2 minutes)

Your code is committed locally. GitHub CLI needs **one browser login**, then everything else is automatic.

## Option A — Run the publish script (easiest)

1. Open **PowerShell** in this folder.
2. Run:

```powershell
cd "C:\Users\DR ROBERT\tutor-timesheet"
.\publish.ps1
```

3. When the browser opens, **sign in to GitHub** and approve access.
4. The script creates the repo, pushes code, and opens **Render Blueprint**.
5. On Render, when asked for environment variables, open `deploy-credentials.txt` in this folder and paste:
   - `APP_PASSWORD`
   - `WEBHOOK_SECRET`
6. Click **Apply** → wait until **Live**.

Your site URL will look like: `https://tutor-timesheet.onrender.com`

---

## Option B — Manual (if script fails)

### 1. Push to GitHub

Create repo: https://github.com/new?name=tutor-timesheet (empty, no README)

Then:

```powershell
cd "C:\Users\DR ROBERT\tutor-timesheet"
git remote add origin https://github.com/YOUR_USERNAME/tutor-timesheet.git
git push -u origin main
```

### 2. Deploy on Render

https://dashboard.render.com/blueprint/new

- Connect repo `tutor-timesheet`
- Add env vars from `deploy-credentials.txt`
- Deploy

---

## Share with your tutor

- **Link:** your Render URL  
- **Password:** value of `APP_PASSWORD` in `deploy-credentials.txt`
