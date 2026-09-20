require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const photoRoutes = require('./routes/photos');
const messageRoutes = require('./routes/messages');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure required directories exist
const dirs = [
  'uploads/originals',
  'uploads/optimized',
  'data'
];
dirs.forEach(dir => {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
});

// Initialize data files if they don't exist
const photosFile = path.join(__dirname, 'data/photos.json');
const messagesFile = path.join(__dirname, 'data/messages.json');

if (!fs.existsSync(photosFile)) fs.writeFileSync(photosFile, '[]');
if (!fs.existsSync(messagesFile)) fs.writeFileSync(messagesFile, '[]');

// Middleware
app.use(cors());
// Increase body limits to accommodate 50MB uploads (base64 if needed) 
app.use(express.json({ limit: '55mb' }));
app.use(express.urlencoded({ extended: true, limit: '55mb' }));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/photos', photoRoutes);
app.use('/api/messages', messageRoutes);

// Admin page route
app.get('/admin.html', (req, res) => {
  res.sendFile(path.join(__dirname, '/admin.html'));
});

// Serve index.html for root
app.get('/index.html', (req, res) => {
  res.sendFile(path.join(__dirname, '/index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Max upload size: 50MB`);
});