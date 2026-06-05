const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'admin-system-secret-key-change-in-production';

module.exports = (pool) => {
  const router = express.Router();

  async function passwordMatches(password, passwordHash) {
    if (!passwordHash) return false;
    try {
      return await bcrypt.compare(password, passwordHash);
    } catch (error) {
      console.error('Password compare error:', error.message);
      return false;
    }
  }

  router.post('/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const result = await pool.query(
        'SELECT * FROM auth_users WHERE email = $1 AND role = $2',
        [email.trim().toLowerCase(), 'admin']
      );

      const authUser = result.rows[0];
      if (!authUser) {
        return res.status(401).json({ error: 'Invalid credentials or not an admin account' });
      }

      const matches = await passwordMatches(password, authUser.password_hash);
      if (!matches) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = jwt.sign(
        {
          sub: authUser.id,
          role: authUser.role,
          email: authUser.email,
        },
        JWT_SECRET,
        { expiresIn: '1d' }
      );

      res.json({
        token,
        user: {
          id: authUser.id,
          email: authUser.email,
          role: authUser.role,
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  router.get('/me', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) {
        return res.status(401).json({ error: 'Missing token' });
      }

      const payload = jwt.verify(token, JWT_SECRET);
      const result = await pool.query('SELECT id, email, role FROM auth_users WHERE id = $1', [payload.sub]);
      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid token' });
      }

      res.json({ user: result.rows[0] });
    } catch (error) {
      res.status(401).json({ error: 'Invalid token' });
    }
  });

  // GET /profile - Fetch admin profile
  router.get('/profile', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) {
        return res.status(401).json({ error: 'Missing token' });
      }

      const payload = jwt.verify(token, JWT_SECRET);
      const result = await pool.query(
        'SELECT id, email, role, name FROM auth_users WHERE id = $1',
        [payload.sub]
      );

      if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid token' });
      }

      res.json({ user: result.rows[0] });
    } catch (error) {
      res.status(401).json({ error: 'Invalid token' });
    }
  });

  // PUT /profile - Update admin profile (name and email)
  router.put('/profile', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) {
        return res.status(401).json({ error: 'Missing token' });
      }

      const payload = jwt.verify(token, JWT_SECRET);
      const { name, email } = req.body;

      if (!name || !email) {
        return res.status(400).json({ error: 'Name and email are required' });
      }

      const result = await pool.query(
        'UPDATE auth_users SET name = $1, email = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING id, email, role, name',
        [name.trim(), email.trim().toLowerCase(), payload.sub]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Admin not found' });
      }

      res.json({ user: result.rows[0], message: 'Profile updated successfully' });
    } catch (error) {
      if (error.code === '23505') { // Unique constraint violation for email
        return res.status(400).json({ error: 'Email already in use' });
      }
      console.error('Profile update error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // PUT /password - Change admin password
  router.put('/password', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
      if (!token) {
        return res.status(401).json({ error: 'Missing token' });
      }

      const payload = jwt.verify(token, JWT_SECRET);
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Current and new passwords are required' });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters' });
      }

      // Fetch current admin
      const result = await pool.query(
        'SELECT id, password_hash FROM auth_users WHERE id = $1',
        [payload.sub]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Admin not found' });
      }

      const admin = result.rows[0];

      // Verify current password
      const matches = await passwordMatches(currentPassword, admin.password_hash);
      if (!matches) {
        return res.status(401).json({ error: 'Current password is incorrect' });
      }

      // Hash and update new password
      const newPasswordHash = await bcrypt.hash(newPassword, 10);
      await pool.query(
        'UPDATE auth_users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [newPasswordHash, payload.sub]
      );

      res.json({ message: 'Password changed successfully' });
    } catch (error) {
      console.error('Password change error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
