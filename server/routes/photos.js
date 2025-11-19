const express = require('express');
const router = express.Router();
const Photo = require('../models/Photo');
const { upload, handleUploadErrors } = require('../middleware/upload');
const auth = require('../middleware/auth');

// Get all photos with optional filtering
router.get('/', async (req, res) => {
  try {
    const { category, featured, page = 1, limit = 12 } = req.query;
    
    const filter = {};
    if (category && category !== 'all') filter.category = category;
    if (featured) filter.featured = featured === 'true';
    
    const photos = await Photo.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await Photo.countDocuments(filter);
    
    res.json({
      photos,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total
    });
  } catch (error) {
    console.error('Error fetching photos:', error);
    res.status(500).json({ message: 'Error fetching photos' });
  }
});

// Get single photo
router.get('/:id', async (req, res) => {
  try {
    const photo = await Photo.findById(req.params.id);
    if (!photo) {
      return res.status(404).json({ message: 'Photo not found' });
    }
    res.json(photo);
  } catch (error) {
    console.error('Error fetching photo:', error);
    res.status(500).json({ message: 'Error fetching photo' });
  }
});

// Upload new photo (protected) - with error handling
router.post('/', auth, upload.single('image'), handleUploadErrors, async (req, res) => {
  try {
    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided' });
    }

    const { title, description, category, tags, featured } = req.body;
    
    // Validate required fields
    if (!title || !description || !category) {
      return res.status(400).json({ 
        message: 'Title, description, and category are required' 
      });
    }

    const photo = new Photo({
      title,
      description,
      imageUrl: req.file.path,
      cloudinaryId: req.file.filename,
      category,
      tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
      featured: featured === 'true'
    });
    
    await photo.save();
    
    res.status(201).json({
      message: 'Photo uploaded successfully',
      photo: photo
    });
  } catch (error) {
    console.error('Error uploading photo:', error);
    
    // If there was an error, try to delete the uploaded file from Cloudinary
    if (req.file && req.file.filename) {
      try {
        await cloudinary.uploader.destroy(req.file.filename);
      } catch (deleteError) {
        console.error('Error deleting file from Cloudinary:', deleteError);
      }
    }
    
    res.status(400).json({ 
      message: 'Error uploading photo: ' + error.message 
    });
  }
});

// Update photo (protected)
router.put('/:id', auth, async (req, res) => {
  try {
    const photo = await Photo.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    
    if (!photo) {
      return res.status(404).json({ message: 'Photo not found' });
    }
    
    res.json({
      message: 'Photo updated successfully',
      photo: photo
    });
  } catch (error) {
    console.error('Error updating photo:', error);
    res.status(400).json({ message: 'Error updating photo' });
  }
});

// Delete photo (protected)
router.delete('/:id', auth, async (req, res) => {
  try {
    const photo = await Photo.findById(req.params.id);
    
    if (!photo) {
      return res.status(404).json({ message: 'Photo not found' });
    }
    
    // Delete from Cloudinary if cloudinaryId exists
    if (photo.cloudinaryId) {
      try {
        const cloudinary = require('cloudinary').v2;
        await cloudinary.uploader.destroy(photo.cloudinaryId);
      } catch (cloudinaryError) {
        console.error('Error deleting from Cloudinary:', cloudinaryError);
        // Continue with deletion even if Cloudinary fails
      }
    }
    
    await Photo.findByIdAndDelete(req.params.id);
    
    res.json({ 
      message: 'Photo deleted successfully' 
    });
  } catch (error) {
    console.error('Error deleting photo:', error);
    res.status(500).json({ message: 'Error deleting photo' });
  }
});

module.exports = router;