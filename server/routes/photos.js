const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

const PHOTOS_FILE = path.join(__dirname, '../data/photos.json');
const ORIGINALS_DIR = path.join(__dirname, '../uploads/originals');
const OPTIMIZED_DIR = path.join(__dirname, '../uploads/optimized');

// 50MB max upload size
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 52428800 bytes

// Helper functions
function readPhotos() {
  try {
    const data = fs.readFileSync(PHOTOS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

function writePhotos(photos) {
  fs.writeFileSync(PHOTOS_FILE, JSON.stringify(photos, null, 2));
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, ORIGINALS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE // 50MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp|tiff|tif|bmp|heic|heif/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = /image\//.test(file.mimetype);

    if (extname || mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed (jpeg, jpg, png, gif, webp, tiff, bmp, heic, heif)'));
    }
  }
});

// GET all photos (public - only returns optimized versions)
router.get('/', (req, res) => {
  try {
    const { category, page = 1, limit = 50 } = req.query;
    let photos = readPhotos();

    // Filter by category
    if (category && category !== 'all') {
      photos = photos.filter(p => p.category === category);
    }

    // Sort by newest first
    photos.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Pagination
    const totalPhotos = photos.length;
    const totalPages = Math.ceil(totalPhotos / parseInt(limit));
    const startIndex = (parseInt(page) - 1) * parseInt(limit);
    const paginatedPhotos = photos.slice(startIndex, startIndex + parseInt(limit));

    // Map to public format (use optimized URLs)
    const publicPhotos = paginatedPhotos.map(photo => ({
      id: photo.id,
      title: photo.title,
      description: photo.description,
      category: photo.category,
      tags: photo.tags,
      imageUrl: photo.optimizedUrl,
      thumbnailUrl: photo.thumbnailUrl,
      createdAt: photo.createdAt,
      width: photo.width,
      height: photo.height
    }));

    res.json({
      photos: publicPhotos,
      totalPhotos,
      totalPages,
      currentPage: parseInt(page)
    });
  } catch (error) {
    console.error('Error fetching photos:', error);
    res.status(500).json({ message: 'Error fetching photos' });
  }
});

// GET single photo
router.get('/:id', (req, res) => {
  try {
    const photos = readPhotos();
    const photo = photos.find(p => p.id === req.params.id);

    if (!photo) {
      return res.status(404).json({ message: 'Photo not found' });
    }

    res.json({
      id: photo.id,
      title: photo.title,
      description: photo.description,
      category: photo.category,
      tags: photo.tags,
      imageUrl: photo.optimizedUrl,
      thumbnailUrl: photo.thumbnailUrl,
      createdAt: photo.createdAt,
      width: photo.width,
      height: photo.height
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching photo' });
  }
});

// POST upload new photo (admin only) - Supports up to 50MB
router.post('/', authenticateToken, upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const { title, description, category, tags } = req.body;
    const fileId = path.parse(req.file.filename).name;
    const originalPath = req.file.path;

    console.log(`Processing upload: ${req.file.originalname} (${(req.file.size / 1024 / 1024).toFixed(2)}MB)`);

    // Get image metadata
    let metadata;
    try {
      metadata = await sharp(originalPath).metadata();
    } catch (err) {
      // Sharp can't read the file — likely an unsupported format like HEIC without libheif
      console.error('Sharp metadata error:', err.message);
      // Clean up the uploaded file
      if (fs.existsSync(originalPath)) fs.unlinkSync(originalPath);
      return res.status(400).json({ 
        message: 'Unable to process this image format. Please upload JPEG, PNG, WebP, TIFF, GIF, or BMP.' 
      });
    }

    // Create optimized version (max 1920px wide, 80% quality, WebP)
    const optimizedFilename = `${fileId}.webp`;
    const optimizedPath = path.join(OPTIMIZED_DIR, optimizedFilename);

    await sharp(originalPath)
      .rotate() // auto-rotate based on EXIF orientation
      .resize(1920, 1920, { 
        fit: 'inside', 
        withoutEnlargement: true 
      })
      .webp({ quality: 80 })
      .toFile(optimizedPath);

    // Create thumbnail (400px, cover crop)
    const thumbnailFilename = `${fileId}_thumb.webp`;
    const thumbnailPath = path.join(OPTIMIZED_DIR, thumbnailFilename);

    await sharp(originalPath)
      .rotate()
      .resize(400, 400, { 
        fit: 'cover' 
      })
      .webp({ quality: 75 })
      .toFile(thumbnailPath);

    // Parse tags
    let parsedTags = [];
    if (tags) {
      parsedTags = typeof tags === 'string' 
        ? tags.split(',').map(t => t.trim()).filter(Boolean)
        : tags;
    }

    // Create photo record
    const photo = {
      id: fileId,
      title: title || 'Untitled',
      description: description || '',
      category: category || 'portrait',
      tags: parsedTags,
      originalPath: `/uploads/originals/${req.file.filename}`,
      optimizedUrl: `/uploads/optimized/${optimizedFilename}`,
      thumbnailUrl: `/uploads/optimized/${thumbnailFilename}`,
      originalFilename: req.file.originalname,
      fileSize: req.file.size,
      width: metadata.width,
      height: metadata.height,
      createdAt: new Date().toISOString()
    };

    // Save to database
    const photos = readPhotos();
    photos.push(photo);
    writePhotos(photos);

    console.log(`Upload complete: ${photo.title} (ID: ${photo.id})`);

    res.status(201).json({
      message: 'Photo uploaded successfully',
      photo: {
        id: photo.id,
        title: photo.title,
        description: photo.description,
        category: photo.category,
        tags: photo.tags,
        imageUrl: photo.optimizedUrl,
        thumbnailUrl: photo.thumbnailUrl,
        createdAt: photo.createdAt
      }
    });
  } catch (error) {
    console.error('Upload error:', error);
    
    // Clean up uploaded file if processing failed
    if (req.file && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ 
        message: 'File too large. Maximum size is 50MB per photo.' 
      });
    }

    if (error.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ message: 'Unexpected file field.' });
    }

    res.status(500).json({ message: 'Error uploading photo: ' + error.message });
  }
});

// Multer error handler middleware (specifically for file size limit)
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ 
        message: 'File too large. Maximum size is 50MB per photo.' 
      });
    }
    return res.status(400).json({ message: 'Upload error: ' + err.message });
  }
  if (err) {
    return res.status(500).json({ message: err.message });
  }
  next();
});

// PUT update photo metadata (admin only)
router.put('/:id', authenticateToken, (req, res) => {
  try {
    const { title, description, category, tags } = req.body;
    const photos = readPhotos();
    const index = photos.findIndex(p => p.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ message: 'Photo not found' });
    }

    // Update fields
    if (title !== undefined) photos[index].title = title;
    if (description !== undefined) photos[index].description = description;
    if (category !== undefined) photos[index].category = category;
    if (tags !== undefined) {
      photos[index].tags = typeof tags === 'string' 
        ? tags.split(',').map(t => t.trim()).filter(Boolean)
        : tags;
    }
    photos[index].updatedAt = new Date().toISOString();

    writePhotos(photos);

    res.json({ message: 'Photo updated successfully', photo: photos[index] });
  } catch (error) {
    res.status(500).json({ message: 'Error updating photo' });
  }
});

// DELETE photo (admin only)
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    const photos = readPhotos();
    const index = photos.findIndex(p => p.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ message: 'Photo not found' });
    }

    const photo = photos[index];

    // Delete original file
    const originalPath = path.join(__dirname, '..', photo.originalPath);
    if (fs.existsSync(originalPath)) {
      fs.unlinkSync(originalPath);
    }

    // Delete optimized files
    const optimizedPath = path.join(__dirname, '..', photo.optimizedUrl);
    if (fs.existsSync(optimizedPath)) {
      fs.unlinkSync(optimizedPath);
    }

    const thumbnailPath = path.join(__dirname, '..', photo.thumbnailUrl);
    if (fs.existsSync(thumbnailPath)) {
      fs.unlinkSync(thumbnailPath);
    }

    // Remove from database
    photos.splice(index, 1);
    writePhotos(photos);

    res.json({ message: 'Photo deleted successfully' });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ message: 'Error deleting photo' });
  }
});

module.exports = router;