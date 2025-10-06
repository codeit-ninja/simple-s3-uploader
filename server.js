// Load environment variables first
const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const { uploadToS3, testS3Connection } = require('./s3-client');

// Load environment variables
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from public directory
app.use(express.static('public'));

// Configure multer for file handling (memory storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024 * 1024, // 1GB limit
  },
  fileFilter: (req, file, cb) => {
    // Optional: Add file type validation here
    cb(null, true);
  },
});

// Routes
app.get('/', (req, res) => {
  // Check if request accepts HTML
  if (req.accepts('html')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  } else {
    res.json({
      message: 'S3 File Upload Server',
      endpoints: {
        upload: 'POST /upload - Upload a file to S3',
        health: 'GET /health - Health check',
        ui: 'GET / - Upload interface'
      }
    });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// File upload endpoint
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    console.log('Uploading file:', req.file.originalname);
    
    // Upload to S3
    const result = await uploadToS3(req.file);
    
    res.json({
      message: 'File uploaded successfully',
      file: {
        originalName: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
        s3Key: result.Key,
        location: result.Location || `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}/${result.Key}`
      }
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ 
      error: 'Failed to upload file',
      details: error.message 
    });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large' });
    }
  }
  
  console.error('Server error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Start server
app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Upload endpoint: http://localhost:${PORT}/upload`);
  console.log(`Web interface: http://localhost:${PORT}`);
  
  // Test S3 connection on startup
  console.log('\nTesting S3 connection...');
  const connectionOk = await testS3Connection();
  if (!connectionOk) {
    console.log('⚠️  S3 connection failed. Please check your credentials and configuration.');
    console.log('   Make sure your .env file has the correct values for:');
    console.log('   - AWS_ACCESS_KEY_ID');
    console.log('   - AWS_SECRET_ACCESS_KEY'); 
    console.log('   - S3_BUCKET');
    console.log('   - S3_ENDPOINT (for Cloudflare R2)');
  } else {
    console.log('✅ S3 connection successful!');
  }
});

module.exports = app;