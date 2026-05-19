import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import Login from './Login';

const QUICK_DURATIONS = [30, 45, 60, 90, 120];

const LOCALE_BY_CURRENCY = { AED: 'en-AE', USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE', CAD: 'en-CA', AUD: 'en-AU' };

function formatMoney(amount, currency = 'AED') {
  const locale = LOCALE_BY_CURRENCY[currency] || 'en-AE';
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

function toLocalDatetimeValue(date = new Date()) {
  const d = new Date(date);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function Toast({ message }) {
  if (!message) return null;
  return <div className="toast">{message}</div>;
}

function RateBanner({ settings }) {
  const rate = settings?.hourlyRate ?? 0;
  const round = settings?.roundingMinutes ?? 15;
  return (
    <div className="rate-banner">
      <div>
        <div className="big">{formatMoney(rate, settings?.currency)}/hr</div>
        <span>
          {settings?.tutorName} · {settings?.studentName}
        </span>
      </div>
      <span>Billed in {round}-minute blocks (rounded up)</span>
    </div>
  );
}

function BookSession({ settings, onBooked, showToast }) {
  const [start, setStart] = useState(toLocalDatetimeValue());
  const [duration, setDuration] = useState(60);
  const [subject, setSubject] = useState('Tutoring');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const preview = useMemo(() => {
    const rate = settings?.hourlyRate ?? 0;
    const round = settings?.roundingMinutes ?? 15;
    const billedMins = Math.ceil(duration / round) * round;
    const amount = (billedMins / 60) * rate;
    const end = new Date(start);
    end.setMinutes(end.getMinutes() + Number(duration));
    return { billedMins, amount, end };
  }, [start, duration, settings]);

  const book = async (mins) => {
    setLoading(true);
    try {
      const s = new Date(start);
      const e = new Date(s);
      e.setMinutes(e.getMinutes() + mins);
      await api.createSession({
        start: s.toISOString(),
        end: e.toISOString(),
        durationMinutes: mins,
        subject,
        notes,
        status: 'pending',
      });
      showToast(`Session booked — ${mins} min`);
      onBooked();
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="card">
        <h2>Book in one tap</h2>
        <p className="hint">Tap a duration — amount updates from your hourly rate.</p>
        <div className="quick-buttons">
          {QUICK_DURATIONS.map((mins, i) => {
            const round = settings?.roundingMinutes ?? 15;
            const billed = Math.ceil(mins / round) * round;
            const pay = (billed / 60) * (settings?.hourlyRate ?? 0);
            return (
              <button
                key={mins}
                type="button"
                className={`btn-quick ${i === 2 ? 'primary' : ''}`}
                disabled={loading}
                onClick={() => book(mins)}
              >
                <span className="duration">{mins} min</span>
                <span className="pay">≈ {formatMoney(pay, settings?.currency)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h2>Custom session</h2>
        <div className="form-grid two">
          <div>
            <label>Start date & time</label>
            <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label>Duration (minutes)</label>
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[30, 45, 60, 75, 90, 120, 150, 180].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Math, Reading…" />
          </div>
          <div>
            <label>Notes (optional)</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Topics covered" />
          </div>
        </div>

        <div className="preview-box">
          <div className="row">
            <span>Clock time</span>
            <span>
              {new Date(start).toLocaleString()} → {preview.end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <div className="row">
            <span>Billed duration</span>
            <span>{preview.billedMins} min</span>
          </div>
          <div className="row total">
            <span>You’ll pay</span>
            <span>{formatMoney(preview.amount, settings?.currency)}</span>
          </div>
        </div>

        <button type="button" className="btn btn-primary" disabled={loading} onClick={() => book(duration)}>
          Book this session
        </button>
      </div>
    </>
  );
}

function TimesheetView({ settings, showToast }) {
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [statusFilter, setStatusFilter] = useState('all');
  const [data, setData] = useState(null);
  const [sessions, setSessions] = useState([]);

  const load = useCallback(async () => {
    const ts = await api.getTimesheet({
      from,
      to,
      status: statusFilter === 'all' ? 'all' : statusFilter,
    });
    setData(ts);
    const all = await api.getSessions({ from, to });
    setSessions(all);
  }, [from, to, statusFilter]);

  useEffect(() => {
    load().catch((e) => showToast(e.message));
  }, [load, showToast]);

  const updateStatus = async (id, status) => {
    await api.updateSession(id, { status });
    showToast(status === 'approved' ? 'Approved for payment' : 'Updated');
    load();
  };

  const openReport = () => {
    const q = new URLSearchParams({ from, to, status: statusFilter === 'all' ? 'approved' : statusFilter });
    window.open(api.reportUrl(Object.fromEntries(q)), '_blank');
  };

  return (
    <>
      <div className="card">
        <h2>Timesheet & payment</h2>
        <div className="filter-row">
          <div>
            <label>From</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label>To</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label>Status</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="paid">Paid</option>
            </select>
          </div>
        </div>

        {data && (
          <div className="summary-grid">
            <div className="stat">
              <div className="value">{data.totalHours}h</div>
              <div className="label">Total hours</div>
            </div>
            <div className="stat">
              <div className="value">{data.sessionCount}</div>
              <div className="label">Sessions</div>
            </div>
            <div className="stat">
              <div className="value">{formatMoney(data.totalAmount, data.currency)}</div>
              <div className="label">Amount due</div>
            </div>
          </div>
        )}

        <button type="button" className="btn btn-primary" onClick={openReport} style={{ marginTop: '0.5rem' }}>
          Generate payment report (PDF)
        </button>
      </div>

      <div className="card">
        <h2>Sessions</h2>
        {!sessions.length ? (
          <p className="empty">No sessions in this period.</p>
        ) : (
          <div className="session-list">
            {sessions.map((s) => (
              <div key={s.id} className="session-item">
                <div>
                  <div className="time">{s.startLabel}</div>
                  <div className="meta">
                    {s.subject} · {s.durationMinutes} min billed ·{' '}
                    <span className={`badge badge-${s.status}`}>{s.status}</span>
                  </div>
                </div>
                <div className="amount">{formatMoney(s.amount, settings?.currency)}</div>
                <div className="actions">
                  {s.status === 'pending' && (
                    <button type="button" className="btn btn-sm btn-success" onClick={() => updateStatus(s.id, 'approved')}>
                      Approve
                    </button>
                  )}
                  {s.status === 'approved' && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => updateStatus(s.id, 'paid')}>
                      Mark paid
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => updateStatus(s.id, 'pending')}>
                    Undo
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function IntegrationsPanel({ baseUrl }) {
  const [secret, setSecret] = useState('');

  useEffect(() => {
    api.getIntegrations().then((d) => setSecret(d.webhookSecret)).catch(() => {});
  }, []);

  const keyParam = secret ? `?key=${secret}` : '';
  const webhook = `${baseUrl}/api/webhook/booking`;

  return (
    <div className="card">
      <h2>Microsoft Forms & Power Automate</h2>
      <p className="hint">
        External bookings need your secret key. Sessions appear as pending for you to approve.
      </p>
      <div className="integration-box">
        <strong>Webhook URL</strong>
        <code>{webhook}</code>
        <strong>Secret header (Power Automate)</strong>
        <code>x-webhook-secret: {secret || '…'}</code>
        <strong>Or secret in URL</strong>
        <code>{`${webhook}${keyParam}`}</code>
        <strong>Example JSON body</strong>
        <code>{`{
  "date": "2026-05-20",
  "startTime": "15:00",
  "durationMinutes": 60,
  "subject": "Math",
  "notes": "Fractions practice"
}`}</code>
        <strong>Quick-book links (share with tutor)</strong>
        <code>{`${baseUrl}/api/quick-book/60${keyParam}`}</code>
        <span style={{ display: 'block', marginTop: '0.5rem', color: 'var(--muted)' }}>
          Replace 60 with 30, 45, 90, or 120. Tutor can also log in and use Book session.
        </span>
      </div>
    </div>
  );
}

function SettingsPanel({ settings, onSave, showToast }) {
  const [form, setForm] = useState(settings || {});
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const save = async () => {
    try {
      await onSave({
        ...form,
        ...(newPassword ? { newPassword, confirmPassword } : {}),
      });
      setNewPassword('');
      setConfirmPassword('');
      showToast(newPassword ? 'Settings and password saved' : 'Settings saved');
    } catch (e) {
      showToast(e.message);
    }
  };

  return (
    <div className="card">
      <h2>Settings</h2>
      <div className="form-grid two">
        <div>
          <label>Tutor name</label>
          <input value={form.tutorName || ''} onChange={(e) => setForm({ ...form, tutorName: e.target.value })} />
        </div>
        <div>
          <label>Student name</label>
          <input value={form.studentName || ''} onChange={(e) => setForm({ ...form, studentName: e.target.value })} />
        </div>
        <div>
          <label>Hourly rate</label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={form.hourlyRate ?? ''}
            onChange={(e) => setForm({ ...form, hourlyRate: Number(e.target.value) })}
          />
        </div>
        <div>
          <label>Billing increment (minutes)</label>
          <select
            value={form.roundingMinutes ?? 15}
            onChange={(e) => setForm({ ...form, roundingMinutes: Number(e.target.value) })}
          >
            {[1, 5, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                Round up to {m} min
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Currency</label>
          <select value={form.currency || 'AED'} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
            <option value="AED">AED — UAE Dirham</option>
            <option value="USD">USD — US Dollar</option>
            <option value="GBP">GBP — British Pound</option>
            <option value="EUR">EUR — Euro</option>
            <option value="CAD">CAD — Canadian Dollar</option>
            <option value="AUD">AUD — Australian Dollar</option>
          </select>
        </div>
      </div>

      <h2 style={{ marginTop: '1.25rem', marginBottom: '0.5rem', fontSize: '1rem' }}>Site password</h2>
      <p className="hint">Share with your tutor. Leave blank to keep the current password.</p>
      <div className="form-grid two">
        <div>
          <label>New password</label>
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 6 characters"
          />
        </div>
        <div>
          <label>Confirm password</label>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
          />
        </div>
      </div>

      <button type="button" className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={save}>
        Save settings
      </button>
    </div>
  );
}

export default function App() {
  const [auth, setAuth] = useState({ checking: true, ok: false });
  const [role, setRole] = useState('parent');
  const [tab, setTab] = useState('timesheet');
  const [settings, setSettings] = useState(null);
  const [toast, setToast] = useState('');
  const [refresh, setRefresh] = useState(0);

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3847';

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  }, []);

  useEffect(() => {
    api
      .authStatus()
      .then((s) => {
        setAuth({ checking: false, ok: s.authenticated });
        if (s.authenticated) return api.getSettings().then(setSettings);
      })
      .catch(() => setAuth({ checking: false, ok: false }));
  }, []);

  const onLoginSuccess = useCallback(() => {
    setAuth({ checking: false, ok: true });
    api.getSettings().then(setSettings).catch((e) => showToast(e.message));
  }, [showToast]);

  const logout = async () => {
    await api.logout();
    setAuth({ checking: false, ok: false });
    setSettings(null);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('booked')) {
      showToast(`Quick session logged (${params.get('minutes') || '?'} min)`);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [showToast]);

  const saveSettings = async (form) => {
    const s = await api.updateSettings(form);
    setSettings(s);
  };

  const tutorTabs = [
    { id: 'book', label: 'Book session' },
    { id: 'integrations', label: 'Forms setup' },
  ];
  const parentTabs = [
    { id: 'timesheet', label: 'Timesheet' },
    { id: 'settings', label: 'Settings' },
    { id: 'integrations', label: 'Forms setup' },
  ];
  const tabs = role === 'tutor' ? tutorTabs : parentTabs;

  useEffect(() => {
    setTab(role === 'tutor' ? 'book' : 'timesheet');
  }, [role]);

  if (auth.checking) {
    return <div className="app empty">Loading…</div>;
  }

  if (!auth.ok) {
    return <Login onSuccess={onLoginSuccess} />;
  }

  if (!settings) {
    return <div className="app empty">Loading…</div>;
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Tutor Timesheet</h1>
          <p className="sub">Book sessions · Track hours · Pay with confidence</p>
        </div>
        <div className="header-actions">
          <div className="role-tabs">
            <button type="button" className={role === 'tutor' ? 'active' : ''} onClick={() => setRole('tutor')}>
              Tutor
            </button>
            <button type="button" className={role === 'parent' ? 'active' : ''} onClick={() => setRole('parent')}>
              Parent
            </button>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <RateBanner settings={settings} />

      <nav className="nav-tabs">
        {tabs.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {role === 'tutor' && tab === 'book' && (
        <BookSession settings={settings} onBooked={() => setRefresh((r) => r + 1)} showToast={showToast} />
      )}
      {role === 'parent' && tab === 'timesheet' && (
        <TimesheetView key={refresh} settings={settings} showToast={showToast} />
      )}
      {tab === 'settings' && role === 'parent' && (
        <SettingsPanel settings={settings} onSave={saveSettings} showToast={showToast} />
      )}
      {tab === 'integrations' && <IntegrationsPanel baseUrl={baseUrl} />}

      <Toast message={toast} />
    </div>
  );
}
