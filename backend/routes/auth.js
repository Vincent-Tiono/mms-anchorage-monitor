const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function signToken(user, remember) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name },
    process.env.PDP_JWT_SECRET,
    { expiresIn: remember ? '30d' : '12h' }
  );
}

router.post('/register', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email dan password wajib diisi' });
  if (password.length < 6) return res.status(400).json({ error: 'password minimal 6 karakter' });

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length) return res.status(409).json({ error: 'email sudah terdaftar' });

  const hash = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    'INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)',
    [email, name || null, hash]
  );
  const user = { id: result.insertId, email, name };
  res.json({ token: signToken(user, false), user: { email, name } });
});

router.post('/login', async (req, res) => {
  const { email, password, remember } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email dan password wajib diisi' });

  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
  const user = rows[0];
  if (!user) return res.status(401).json({ error: 'email atau password salah' });

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) return res.status(401).json({ error: 'email atau password salah' });

  res.json({ token: signToken(user, !!remember), user: { email: user.email, name: user.name } });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ email: req.user.email, name: req.user.name });
});

router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'password wajib diisi' });
  if (newPassword.length < 6) return res.status(400).json({ error: 'password baru minimal 6 karakter' });

  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.sub]);
  const user = rows[0];
  const match = await bcrypt.compare(currentPassword, user.password_hash);
  if (!match) return res.status(401).json({ error: 'password saat ini salah' });

  const hash = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, user.id]);
  res.json({ ok: true });
});

module.exports = router;
