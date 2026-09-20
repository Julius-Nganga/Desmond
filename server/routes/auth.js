const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    console.log('=== LOGIN ATTEMPT ===');
    console.log('Received username:', JSON.stringify(username));
    console.log('Received password length:', password ? password.length : 0);

    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

    console.log('Expected username:', JSON.stringify(adminUsername));
    console.log('Hash set?', !!adminPasswordHash);
    console.log('Hash preview:', adminPasswordHash ? adminPasswordHash.substring(0, 15) + '...' : 'NONE');

    if (username !== adminUsername) {
      console.log('❌ Username mismatch');
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    let isValidPassword = false;

    if (adminPasswordHash && adminPasswordHash.startsWith('$2')) {
      // Real bcrypt hash
      isValidPassword = await bcrypt.compare(password, adminPasswordHash);
      console.log('bcrypt compare result:', isValidPassword);
    } else if (adminPasswordHash && !adminPasswordHash.startsWith('$2')) {
      // Plain text password stored in env (fallback)
      isValidPassword = (password === adminPasswordHash);
      console.log('Plain text compare result:', isValidPassword);
    } else {
      // No hash set — use default fallback
      isValidPassword = (password === 'admin123');
      console.log('Using DEFAULT password "admin123":', isValidPassword);
    }

    if (!isValidPassword) {
      console.log('❌ Password mismatch');
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    console.log('✅ Login successful for:', username);

    const token = jwt.sign(
      { username, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ 
      token, 
      message: 'Login successful',
      user: { username, role: 'admin' }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
});

router.get('/verify', (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ valid: false });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ valid: true, user: decoded });
  } catch (error) {
    res.status(401).json({ valid: false });
  }
});

module.exports = router;