const express = require('express');
const router = express.Router();
const Message = require('../models/Message');
const nodemailer = require('nodemailer');

// Create email transporter
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Test email configuration on startup
transporter.verify(function(error, success) {
  if (error) {
    console.log('❌ Email configuration error:', error);
  } else {
    console.log('✅ Email server is ready to send messages');
  }
});

// Send message and email notification
router.post('/', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    
    // Validate required fields
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ 
        message: 'All fields are required' 
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ 
        message: 'Please provide a valid email address' 
      });
    }

    // Save to database
    const newMessage = new Message({
      name: name.trim(),
      email: email.trim(),
      subject: subject.trim(),
      message: message.trim()
    });
    
    await newMessage.save();
    
    // Send email notification to Desmond
    try {
      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: process.env.EMAIL_USER,
        replyTo: email,
        subject: `📸 Portfolio Message: ${subject}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333; border-bottom: 2px solid #000; padding-bottom: 10px;">
              New Message from Portfolio
            </h2>
            <div style="background: #f9f9f9; padding: 20px; border-radius: 5px; margin: 20px 0;">
              <p><strong style="color: #000;">Name:</strong> ${name}</p>
              <p><strong style="color: #000;">Email:</strong> ${email}</p>
              <p><strong style="color: #000;">Subject:</strong> ${subject}</p>
              <p><strong style="color: #000;">Message:</strong></p>
              <p style="background: white; padding: 15px; border-left: 4px solid #000; margin: 10px 0;">
                ${message}
              </p>
            </div>
            <div style="border-top: 1px solid #ddd; padding-top: 10px; color: #666; font-size: 12px;">
              <p>This message was sent from your photography portfolio website.</p>
              <p>Timestamp: ${new Date().toLocaleString()}</p>
            </div>
          </div>
        `
      };
      
      await transporter.sendMail(mailOptions);
      console.log('✅ Email notification sent for message from:', email);
    } catch (emailError) {
      console.error('❌ Failed to send email notification:', emailError);
      // Don't fail the request if email fails
    }
    
    res.status(201).json({ 
      message: 'Message sent successfully! Desmond will get back to you soon.',
      id: newMessage._id 
    });
  } catch (error) {
    console.error('❌ Error sending message:', error);
    res.status(500).json({ 
      message: 'Error sending message. Please try again.' 
    });
  }
});

// Get all messages (protected)
router.get('/', async (req, res) => {
  try {
    const messages = await Message.find().sort({ createdAt: -1 });
    res.json(messages);
  } catch (error) {
    console.error('❌ Error fetching messages:', error);
    res.status(500).json({ message: 'Error fetching messages' });
  }
});

// Get single message
router.get('/:id', async (req, res) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }
    res.json(message);
  } catch (error) {
    console.error('❌ Error fetching message:', error);
    res.status(500).json({ message: 'Error fetching message' });
  }
});

// Mark message as read (protected)
router.patch('/:id/read', async (req, res) => {
  try {
    const message = await Message.findByIdAndUpdate(
      req.params.id,
      { read: true },
      { new: true }
    );
    
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }
    
    res.json(message);
  } catch (error) {
    console.error('❌ Error marking message as read:', error);
    res.status(400).json({ message: 'Error updating message' });
  }
});

// Delete message (protected)
router.delete('/:id', async (req, res) => {
  try {
    const message = await Message.findByIdAndDelete(req.params.id);
    
    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }
    
    res.json({ message: 'Message deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting message:', error);
    res.status(500).json({ message: 'Error deleting message' });
  }
});

module.exports = router;