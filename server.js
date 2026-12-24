const express = require('express');
const { Pool } = require('pg');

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

// Шлёт новый лид в Telegram-чат, если заданы секреты TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID
async function notifyTelegram(email, source) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `🆕 Лид re:verse\n${email}\nформа: ${source || '—'}`,
      }),
    });
    if (!r.ok) console.error('telegram notify failed:', r.status, await r.text());
  } catch (err) {
    console.error('telegram notify failed:', err);
  }
}

app.post('/api/subscribe', (req, res) => subscribe(req, res, false));
app.post('/api/read-only-beta/subscribe', (req, res) => subscribe(req, res, true));

async function subscribe(req, res, readOnlyBeta) {
  if (!pool) return res.status(503).json({ error: 'db_not_configured' });

  const email = String(req.body?.email || '').trim().toLowerCase();
  const source = String(req.body?.source || '').slice(0, 50);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'invalid_email' });
  }

  const table = readOnlyBeta ? 'read_only_beta_leads' : 'leads';

  try {
    await (readOnlyBeta ? readOnlyReady : ready);
    const result = await pool.query(
      `INSERT INTO ${table} (email, source) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING`,
      [email, source]
    );
    // уведомляем только о действительно новых email, ответ юзеру не задерживаем
    if (!readOnlyBeta && result.rowCount > 0) notifyTelegram(email, source);
    res.json({ ok: true });
  } catch (err) {
    console.error('subscribe failed:', err);
    res.status(500).json({ error: 'server_error' });
  }
}

// Выгрузка лидов в CSV: /api/leads?key=<ADMIN_KEY>.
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
