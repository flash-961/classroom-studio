'use strict';

const multer = require('multer');
const config = require('../config');

// Memory storage -> we stream buffers into GridFS. Limit size. Keep original filename + mimetype.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxFileSizeMb * 1024 * 1024, files: 20 },
});

// Re-usable handlers
const single = field => upload.single(field);
const array = (field, max = 20) => upload.array(field, max);

module.exports = { upload, single, array };
