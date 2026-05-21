# One-shot publish: GitHub + open Render Blueprint
$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
Set-Location $ProjectRoot

function New-SecurePassword {
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $hex = -join ($bytes | ForEach-Object { "{0:X2}" -f $_ })
    return $hex.Substring(0, 20)
}

$appPassword = New-SecurePassword
$webhookSecret = New-SecurePassword

$creds = @(
    "=== SAVE THESE - share APP_PASSWORD only with your tutor ==="
    ""
    "APP_PASSWORD (login for the website):"
    $appPassword
    ""
    "WEBHOOK_SECRET (Microsoft Forms / quick-book links - optional):"
    $webhookSecret
    ""
    "Render setup:"
    "1. When Render asks for environment variables, paste APP_PASSWORD and WEBHOOK_SECRET."
    "2. Or add them later: Dashboard -> tutor-timesheet -> Environment."
    ""
) -join [Environment]::NewLine

$credsPath = Join-Path $ProjectRoot "deploy-credentials.txt"
$creds | Out-File -FilePath $credsPath -Encoding utf8
Write-Host $creds -ForegroundColor Green

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Error "Git is not installed. Install from https://git-scm.com/download/win"
}

if (-not (Test-Path (Join-Path $ProjectRoot ".git"))) {
    git init
    git branch -M main
}

git add -A
$status = git status --porcelain
if ($status) {
    git commit -m "Tutor timesheet app - ready for Render"
}

$gh = Get-Command gh -ErrorAction SilentlyContinue
if (-not $gh) {
    $ghPath = Join-Path $env:ProgramFiles "GitHub CLI\gh.exe"
    if (Test-Path $ghPath) {
        $gh = $ghPath
    }
}

$repoName = "tutor-timesheet"
$username = $null

if ($gh) {
    $authOk = $true
    try {
        & $gh auth status *> $null
        if ($LASTEXITCODE -ne 0) {
            $authOk = $false
        }
    } catch {
        $authOk = $false
    }

    if (-not $authOk) {
        Write-Host ""
        Write-Host "Opening GitHub login in browser..." -ForegroundColor Yellow
        & $gh auth login -h github.com -p https -w
    }

    $username = (& $gh api user -q .login 2>$null)
    if ($username) {
        Write-Host "GitHub user: $username" -ForegroundColor Cyan
        $remote = "https://github.com/$username/$repoName.git"
        $exists = $null
        try {
            $exists = git remote get-url origin 2>$null
        } catch {
            $exists = $null
        }

        if (-not $exists) {
            $repoCreated = $false
            try {
                & $gh repo create $repoName --public --source=. --remote=origin --push *> $null
                if ($LASTEXITCODE -eq 0) {
                    $repoCreated = $true
                }
            } catch {
                $repoCreated = $false
            }

            if (-not $repoCreated) {
                try {
                    git remote add origin $remote 2>$null
                } catch {
                    # origin may already exist in race/retry scenarios
                }
                git push -u origin main
            }
        } else {
            git push -u origin main
        }

        Write-Host ""
        Write-Host "Repo: https://github.com/$username/$repoName" -ForegroundColor Cyan
        $blueprint = "https://dashboard.render.com/blueprint/new?repo=https://github.com/$username/$repoName"
        Write-Host ""
        Write-Host "Opening Render Blueprint (connect repo + set env vars)..." -ForegroundColor Yellow
        Start-Process $blueprint
        exit 0
    }
}

$manualInstructions = @(
    ""
    "--- Manual step (GitHub CLI not ready) ---"
    ""
    "1. Create empty repo: https://github.com/new?name=tutor-timesheet"
    "2. Run (replace YOUR_USERNAME):"
    ""
    "   git remote add origin https://github.com/YOUR_USERNAME/tutor-timesheet.git"
    "   git push -u origin main"
    ""
    "3. Deploy: https://dashboard.render.com/select-repo?type=web"
    "   - Build: npm install, then npm run build"
    "   - Start: npm start"
    "   - Add env: APP_PASSWORD = (from deploy-credentials.txt)"
    ""
) -join [Environment]::NewLine

Write-Host $manualInstructions -ForegroundColor Yellow
notepad $credsPath
