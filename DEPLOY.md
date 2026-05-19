# Publish Tutor Timesheet online (UAE)

Share one link with your tutor, e.g. `https://tutor-timesheet.onrender.com`.

**Recommended:** [Render](https://render.com) (free tier) + [GitHub](https://github.com) (free).

**Currency:** After deploy, open the site → **Parent** → **Settings** → choose **AED — UAE Dirham** and your hourly rate in dirhams.

---

## Step 1 — Put the project on GitHub

1. Create a free account at [github.com](https://github.com).
2. Click **New repository** → name it `tutor-timesheet` → **Create repository** (leave it empty).

On your PC, open **PowerShell**:

```powershell
cd "C:\Users\DR ROBERT\tutor-timesheet"
git init
git add .
git commit -m "Tutor timesheet app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/tutor-timesheet.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username.  
If Git asks you to sign in, use a [Personal Access Token](https://github.com/settings/tokens) as the password.

> **Don’t have Git?** Install from [git-scm.com](https://git-scm.com/download/win), or use [GitHub Desktop](https://desktop.github.com) → **Add existing repository** → **Publish repository**.

---

## Step 2 — Deploy on Render (free public URL)

1. Sign up at [render.com](https://render.com) (use **Sign in with GitHub**).
2. Click **New +** → **Web Service**.
3. Connect your `tutor-timesheet` repository.
4. Use these settings:

| Setting | Value |
|--------|--------|
| **Name** | `tutor-timesheet` (this becomes part of your URL) |
| **Region** | Choose closest (e.g. Singapore or Frankfurt for UAE) |
| **Branch** | `main` |
| **Runtime** | Node |
| **Build Command** | `npm install && npm run build` |
| **Start Command** | `npm start` |
| **Plan** | Free |

5. Before deploying, open **Environment** and add:

| Variable | Example | Required |
|----------|---------|----------|
| `APP_PASSWORD` | `MyFamilyTutor2026!` | **Yes** — shared by you and your tutor |
| `WEBHOOK_SECRET` | (any long random string) | Optional — for Microsoft Forms only |

6. Click **Create Web Service**.
7. Wait 3–5 minutes until status is **Live**.
8. Your app URL is shown at the top, e.g.  
   **`https://tutor-timesheet.onrender.com`**

Send that link **and the password** to your tutor (WhatsApp is fine). Bookmark both on your phone.

### First visit

1. Open the link → enter your **APP_PASSWORD**.
2. **Parent** → **Settings**: tutor name, student name, **hourly rate in AED**, currency **AED**.
3. Optional: change password under **Site password** (overrides default unless `APP_PASSWORD` is set on Render).
4. Switch to **Tutor** and test a booking.
5. As **Parent**, approve the session on **Timesheet**.

---

## Step 3 — Keep data when the app redeploys (optional)

On Render’s **free** plan, session data is stored in a file that **can reset** when Render redeploys or restarts the service.

**Options:**

| Option | Cost | Notes |
|--------|------|--------|
| **Accept free tier** | Free | Fine if you mainly need booking + monthly reports; re-approve if needed |
| **Render persistent disk** | ~$0.25/GB/mo | In Render dashboard → your service → **Disks** → add 1 GB, mount path `/opt/render/project/src/data`, env `DATA_DIR` = same path |
| **Run on your PC + tunnel** | Free | See “Run from home” below |

---

## Share with your tutor

| Who | What to send |
|-----|----------------|
| **Tutor** | App URL + ask them to use **Tutor** view to book |
| **You** | Same URL, use **Parent** view to approve and pay |
| **Microsoft Forms** | Update webhook to `https://YOUR-APP.onrender.com/api/webhook/booking` |
| **Quick-book button** | `https://YOUR-APP.onrender.com/api/quick-book/60` |

**Tip:** On the free plan, the app may sleep after ~15 minutes of no use. The first visit can take 30–60 seconds to wake up — normal for free hosting.

---

## Run from home (free, no GitHub) — alternative

If you prefer not to use Render:

1. Keep the app running on your PC: `npm run build` then `npm start`.
2. Install [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/) or use [ngrok](https://ngrok.com).
3. Expose port `3847` → you get a public URL like `https://something.trycloudflare.com`.
4. Share that URL with your tutor.

**Downside:** Your PC must stay on and connected. **Upside:** Data stays on your machine.

---

## Microsoft Forms / Power Automate (after going online)

1. In Power Automate, edit your flow’s **HTTP POST** action.
2. Change the URL from `localhost` to:  
   `https://YOUR-APP.onrender.com/api/webhook/booking`
3. Save and test with a form submission.

Quick-book links for the tutor’s phone:

- 60 min: `https://YOUR-APP.onrender.com/api/quick-book/60`
- 30 min: `https://YOUR-APP.onrender.com/api/quick-book/30`

---

## Custom domain (optional)

In Render → your service → **Settings** → **Custom Domains**, add e.g. `tutor.yourfamily.com` if you own a domain.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Build fails on Render | Check build logs; ensure `package.json` is in repo root |
| Blank page | Wait for deploy to finish; hard-refresh browser |
| Sessions disappeared | Free tier reset — enable disk or export reports regularly |
| Wrong currency | **Parent → Settings → AED** → Save |
| Slow first load | Free tier waking from sleep — wait one minute |

---

## Security note

The site is protected by a **shared password**. Only people with the link **and** password can use the app.

- Use a strong password (12+ characters, not a dictionary word).
- Don’t post the URL or password on social media.
- Use a long random Render service name (harder to guess).
- If `APP_PASSWORD` is set on Render, it always wins over a password changed in Settings.
- Microsoft Forms / quick-book links use a separate **webhook secret** (see **Forms setup** in the app).
