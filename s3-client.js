const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const crypto = require('crypto');
const path = require('path');

// Debug environment variables
console.log('S3 Configuration Debug:');
console.log('AWS_REGION:', process.env.AWS_REGION);
console.log('S3_BUCKET:', process.env.S3_BUCKET);
console.log('S3_ENDPOINT:', process.env.S3_ENDPOINT);
console.log('S3_FORCE_PATH_STYLE:', process.env.S3_FORCE_PATH_STYLE);
console.log('AWS_ACCESS_KEY_ID exists:', !!process.env.AWS_ACCESS_KEY_ID);
console.log('AWS_SECRET_ACCESS_KEY exists:', !!process.env.AWS_SECRET_ACCESS_KEY);

// Initialize S3 client
const s3Config = {
  region: process.env.AWS_REGION || 'us-east-1',
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true', // Required for some S3-compatible services
};

// Add endpoint if specified (for S3-compatible services)
if (process.env.S3_ENDPOINT) {
  s3Config.endpoint = process.env.S3_ENDPOINT;
}

// Add credentials if specified
if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
  s3Config.credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  };
} else {
  console.error('ERROR: AWS credentials not found in environment variables');
  console.error('Please set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in your .env file');
}

console.log('Final S3 Config:', {
  ...s3Config,
  credentials: s3Config.credentials ? { accessKeyId: '***', secretAccessKey: '***' } : 'NOT_SET'
});

const s3Client = new S3Client(s3Config);

/**
 * Generate a unique filename with timestamp and random hash
 * @param {string} originalName - Original filename
 * @returns {string} - Unique filename
 */
function generateUniqueFilename(originalName) {
  const timestamp = Date.now();
  const randomHash = crypto.randomBytes(8).toString('hex');
  const extension = path.extname(originalName);
  const baseName = path.basename(originalName, extension);
  
  // Clean the base name (remove special characters)
  const cleanBaseName = baseName.replace(/[^a-zA-Z0-9]/g, '_');
  
  return `${timestamp}_${randomHash}_${cleanBaseName}${extension}`;
}

/**
 * Upload file to S3-compatible storage
 * @param {Object} file - Multer file object
 * @param {string} customKey - Optional custom key (filename)
 * @returns {Promise<Object>} - Upload result
 */
async function uploadToS3(file, customKey = null) {
  try {
    const key = customKey || generateUniqueFilename(file.originalname);
    
    const command = new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      Metadata: {
        originalName: file.originalname,
        uploadDate: new Date().toISOString(),
        fileSize: file.size.toString(),
      },
    });

    const result = await s3Client.send(command);
    
    console.log(`File uploaded successfully: ${key}`);
    
    return {
      ...result,
      Key: key,
      Bucket: process.env.S3_BUCKET,
    };
  } catch (error) {
    console.error('S3 upload error:', error);
    throw new Error(`Failed to upload to S3: ${error.message}`);
  }
}

/**
 * Test S3 connection
 * @returns {Promise<boolean>} - Connection status
 */
async function testS3Connection() {
  try {
    // Try to list objects in the bucket (limited to 1)
    const { ListObjectsV2Command } = require('@aws-sdk/client-s3');
    const command = new ListObjectsV2Command({
      Bucket: process.env.S3_BUCKET,
      MaxKeys: 1,
    });
    
    await s3Client.send(command);
    console.log('S3 connection successful');
    return true;
  } catch (error) {
    console.error('S3 connection failed:', error.message);
    return false;
  }
}

module.exports = {
  s3Client,
  uploadToS3,
  testS3Connection,
  generateUniqueFilename,
};