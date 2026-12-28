const express = require('express');
const { Pool } = require('pg');
const { waitlistContact, saveWaitlistContact } = require('./waitlist');

const app = express();
app.use(express.json());
// extensions: чтобы /terms отдавал public/terms.html
app.use(express.static('public', { extensions: ['html'] }));

// DATABASE_URL появляется автоматически, когда в Replit добавлена PostgreSQL
const dbUrl = process.env.DATABASE_URL;
const pool = dbUrl
  ? new Pool({
      connectionString: dbUrl,
      ssl: dbUrl.includes('localhost') ? false : { rejectUnauthorized: false },
    })
  : null;

const ready = pool
  ? pool.query(`CREATE TABLE IF NOT EXISTS leads (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      source TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`)
  : null;
if (ready) ready.catch((err) => console.error('DB init failed:', err));

const readOnlyReady = pool?.query(`CREATE TABLE IF NOT EXISTS read_only_beta_leads (
    email TEXT PRIMARY KEY,
    source TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
if (readOnlyReady) readOnlyReady.catch((err) => console.error('Read-only beta DB init failed:', err));

app.post(['/api/subscribe', '/api/read-only-beta/subscribe'], async (req, res) => {
  const { contact, error } = waitlistContact(req.body);
  if (error) return res.status(400).json({ error });
  const apiKey = process.env.LOOPS_API_KEY_REVERSE;
  if (!apiKey) return res.status(503).json({ error: 'receiver_not_configured' });
  try {
    await saveWaitlistContact(contact, apiKey);
    res.json({ ok: true, saved: 'loops' });
  } catch (err) {
    console.error('Loops waitlist delivery failed:', err.message);
    res.status(502).json({ error: 'delivery_failed' });
  }
});

// Выгрузка заявок, сохранённых до перехода в Loops: /api/leads?key=<ADMIN_KEY>.
// Работает только если в секретах задан ADMIN_KEY; иначе endpoint себя не выдаёт.
app.get('/api/leads', async (req, res) => {
  if (!pool || !process.env.ADMIN_KEY || req.query.key !== process.env.ADMIN_KEY) {
    return res.status(404).end();
  }
  try {
    await ready;
    const { rows } = await pool.query(
      'SELECT email, source, created_at FROM leads ORDER BY created_at'
    );
    const csv =
      'email,source,created_at\n' +
      rows.map((r) => `${r.email},${r.source},${r.created_at.toISOString()}`).join('\n');
    res.type('text/csv').send(csv);
  } catch (err) {
    console.error('leads export failed:', err);
    res.status(500).end();
  }
});

app.get('/api/read-only-beta/leads', async (req, res) => {
  const adminKey = process.env.ADMIN_KEY;
  if (!pool || !adminKey || req.get('Authorization') !== `Bearer ${adminKey}`) {
    return res.status(404).end();
  }

  try {
    await readOnlyReady;
    const { rows } = await pool.query(
      'SELECT email, source, created_at FROM read_only_beta_leads ORDER BY created_at'
    );
    res.set('Cache-Control', 'no-store').json(rows);
  } catch (err) {
    console.error('read-only beta leads export failed:', err);
    res.status(500).end();
  }
});

const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log(`re:verse landing listening on :${port}`));
