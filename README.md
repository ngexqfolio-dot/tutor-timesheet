# Tutor Timesheet

A simple, family-friendly web app for your kids' tutor to **book sessions**, for you to **track a timesheet**, and to **generate payment reports** with smart hourly-rate math.

**UAE:** Currency includes **AED (UAE Dirham)** with correct formatting (e.g. AED 150.00). Default rate is set for AED — change it in **Parent → Settings**.

**Publish online:** See **[DEPLOY.md](./DEPLOY.md)** for step-by-step instructions (Render + GitHub, free URL to share with your tutor).

**Password:** The site requires a shared family password. On first run locally the default is `tutor2024` — change it under **Parent → Settings → Site password**. On Render, set `APP_PASSWORD` in environment variables.

## Features

- **Tutor view**: One-tap booking buttons (30–120 min) with live pay estimates
- **Parent view**: Approve sessions, filter by date, see totals, print/PDF payment report
- **Smart billing**: Rounds duration up to your chosen increment (e.g. 15 min) × hourly rate
- **Microsoft Forms / Power Automate**: Webhook + quick-book links for button flows

## Quick start

```bash
cd tutor-timesheet
npm install
npm run dev
```

Open **http://localhost:5173** (frontend). API runs on **http://localhost:3847**.

For production:

```bash
npm run build
npm start
```

Open **http://localhost:3847**.

## First-time setup

1. Switch to **Parent** → **Settings**
2. Set tutor name, student name, hourly rate, and billing increment
3. Share the **Tutor** link/view with your tutor for booking

## Microsoft Forms & Power Automate (button flows)

### Option A — Form submission → webhook

1. Create a [Microsoft Form](https://forms.office.com) with: Date, Start time, Duration (choice), Subject, Notes
2. In [Power Automate](https://make.powerautomate.com), create a flow:
   - **Trigger**: When a new response is submitted (Microsoft Forms)
   - **Action**: HTTP → POST
   - **URI**: `http://YOUR-PC-IP:3847/api/webhook/booking` (use [ngrok](https://ngrok.com) if remote)
   - **Body** (example):

```json
{
  "date": "@{formatDateTime(body('Get_response_details')?['r_date'], 'yyyy-MM-dd')}",
  "startTime": "@{body('Get_response_details')?['r_time']}",
  "durationMinutes": 60,
  "subject": "@{body('Get_response_details')?['r_subject']}",
  "notes": "@{body('Get_response_details')?['r_notes']}"
}
```

Map field names to your form questions.

### Option B — Instant / manual button (no form)

Create a **Button** flow (mobile) or bookmark:

- `http://localhost:3847/api/quick-book/60` — logs a 60-minute session starting now

Change `60` to `30`, `45`, `90`, or `120`.

### Option C — Book inside the app

Use **Tutor → Book session** — no external tools required.

## Payment report

**Parent → Timesheet → Generate payment report** opens a printable HTML report (use browser **Print → Save as PDF**).

## API reference

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/settings` | Get hourly rate & names |
| PUT | `/api/settings` | Update settings |
| GET | `/api/sessions` | List sessions |
| POST | `/api/sessions` | Create session |
| PATCH | `/api/sessions/:id` | Approve / mark paid |
| GET | `/api/timesheet?from=&to=&status=` | Summary totals |
| GET | `/api/report?from=&to=` | Printable report |
| POST | `/api/webhook/booking` | Forms / Automate integration |
| GET | `/api/quick-book/:minutes` | One-click session log |

Data is stored in `data/db.json` on your machine.
