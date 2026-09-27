const path = require('path');

// Extensions allowed for company/partner document uploads, mapped to the
// Content-Type we serve them back with. Anything with browser-executable
// content (.html, .svg, .js, ...) must never be in this list — the preview
// endpoints render these inline in a same-origin iframe, so an allowed
// extension is directly a same-origin script-execution vector.
const ALLOWED_UPLOAD_TYPES = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

// Global cap for every document upload. The frontend enforces the same
// limit before sending (frontend/js/uploadLimit.js); keep them in sync.
const MAX_UPLOAD_MB = 5;
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

function uploadFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_UPLOAD_TYPES[ext]) {
    return cb(new Error(`Unsupported file type: ${ext || '(none)'}`));
  }
  cb(null, true);
}

// Wraps a multer middleware (e.g. upload.single('file')) so a rejected
// file (fileFilter error, size limit) surfaces as a JSON 400 instead of
// falling through to Express's default HTML error page.
function uploadOrReject(uploadMiddleware) {
  return (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
      if (err && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: `Ukuran file maksimal ${MAX_UPLOAD_MB}MB.` });
      }
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  };
}

// Serves an uploaded file inline for preview with a Content-Type derived
// from the whitelist above (never from the stored extension's OS/mime
// guess) so a file that somehow bypassed the upload filter still can't be
// served as text/html or image/svg+xml.
function sendInlinePreview(res, filePath, originalFilename, storedFilename) {
  const ext = path.extname(storedFilename).toLowerCase();
  const safeType = ALLOWED_UPLOAD_TYPES[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', safeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(originalFilename)}"`);
  res.sendFile(filePath);
}

module.exports = { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, uploadFileFilter, uploadOrReject, sendInlinePreview };
