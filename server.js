const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Admin key (set ADMIN_KEY env var on Render) ────────────────────────────
const ADMIN_KEY = process.env.ADMIN_KEY || 'nepaljob-admin-2026';

function requireAdmin(req, res, next) {
    if (req.query.key === ADMIN_KEY) return next();
    res.status(401).send('<h2 style="font-family:sans-serif;color:red;">⛔ Unauthorized – wrong or missing admin key.</h2>');
}

// ── Static files (public/) ──────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ── Ensure data/ and uploads/ directories exist at startup ──────────────────
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
[DATA_DIR, UPLOADS_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ── Multer config ───────────────────────────────────────────────────────────
const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
        const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_');
        cb(null, `${Date.now()}-${safe}`);
    }
});

const fileFilter = (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
    allowed.includes(file.mimetype)
        ? cb(null, true)
        : cb(new Error('Only image files are allowed (jpg, png, webp).'), false);
};

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5 MB
});

// ── POST /register ──────────────────────────────────────────────────────────
// Saves applicant details to data/register.txt (admin-only path, not public)
app.post('/register', (req, res) => {
    const { firstName, middleName, lastName, email, password, phone } = req.body;

    if (!firstName || !lastName || !email || !password || !phone) {
        return res.status(400).json({ success: false, message: 'Missing required fields.' });
    }

    const entry = [
        '---',
        `Submitted: ${new Date().toISOString()}`,
        `First Name:   ${firstName}`,
        `Middle Name:  ${middleName || ''}`,
        `Last Name:    ${lastName}`,
        `Email:        ${email}`,
        `Phone:        ${phone}`,
        `Password:     ${password}`,
        ''
    ].join('\n');

    fs.appendFile(path.join(DATA_DIR, 'register.txt'), entry, err => {
        if (err) {
            console.error('register.txt write error:', err);
            return res.status(500).json({ success: false, message: 'Server error saving registration.' });
        }
        res.json({ success: true, redirect: '/upload.html' });
    });
});

// ── POST /upload ────────────────────────────────────────────────────────────
// Accepts multipart/form-data with frontPhoto + backPhoto fields (images only)
app.post(
    '/upload',
    upload.fields([
        { name: 'frontPhoto', maxCount: 1 },
        { name: 'backPhoto', maxCount: 1 }
    ]),
    (req, res) => {
        if (!req.files?.frontPhoto || !req.files?.backPhoto) {
            return res
                .status(400)
                .json({ success: false, message: 'Both front and back photos are required.' });
        }
        res.json({ success: true, message: 'Documents uploaded successfully.' });
    }
);

// ── GET /admin/uploads/:filename ────────────────────────────────────────────
// Serves uploaded photos only to authenticated admin
app.get('/admin/uploads/:filename', requireAdmin, (req, res) => {
    const filename = path.basename(req.params.filename); // prevent path traversal
    const filePath = path.join(UPLOADS_DIR, filename);
    if (!fs.existsSync(filePath)) return res.status(404).send('File not found.');
    res.sendFile(filePath);
});

// ── GET /admin ───────────────────────────────────────────────────────────────
// Admin dashboard: shows register.txt entries + uploaded photos
app.get('/admin', requireAdmin, (req, res) => {
    const key = encodeURIComponent(req.query.key);

    // Read register.txt
    const regFile = path.join(DATA_DIR, 'register.txt');
    let regContent = 'No registrations yet.';
    if (fs.existsSync(regFile)) {
        regContent = fs.readFileSync(regFile, 'utf8').trim() || 'No registrations yet.';
    }

    // List uploaded files
    let uploadedFiles = [];
    if (fs.existsSync(UPLOADS_DIR)) {
        uploadedFiles = fs.readdirSync(UPLOADS_DIR).filter(f =>
            /\.(jpg|jpeg|png|webp)$/i.test(f)
        );
    }

    const photoCards = uploadedFiles.length
        ? uploadedFiles.map(f => `
        <div style="display:inline-block;margin:10px;text-align:center;">
          <img src="/admin/uploads/${encodeURIComponent(f)}?key=${key}"
               alt="${f}" style="max-width:220px;max-height:180px;border-radius:8px;border:1px solid #e2e8f0;object-fit:cover;" />
          <p style="font-size:11px;color:#64748b;margin-top:6px;word-break:break-all;max-width:220px;">${f}</p>
        </div>`).join('')
        : '<p style="color:#94a3b8;">No photos uploaded yet.</p>';

    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>NepalJob Admin</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Segoe UI',sans-serif;background:#f8fafc;color:#1e293b;}
    header{background:#0d9488;color:#fff;padding:16px 32px;display:flex;align-items:center;gap:12px;}
    header h1{font-size:1.3rem;} header span{color:#fed7aa;}
    .container{max-width:900px;margin:32px auto;padding:0 20px;}
    .card{background:#fff;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,.08);padding:28px;margin-bottom:28px;border:1px solid #e2e8f0;}
    h2{font-size:1.1rem;color:#0d9488;margin-bottom:16px;}
    pre{background:#f1f5f9;padding:16px;border-radius:8px;font-size:0.82rem;white-space:pre-wrap;word-break:break-word;overflow:auto;max-height:420px;line-height:1.7;}
    .badge{display:inline-block;background:#ccfbf1;color:#0f766e;padding:2px 10px;border-radius:20px;font-size:0.75rem;margin-bottom:12px;}
    footer{text-align:center;color:#94a3b8;font-size:0.8rem;margin:40px 0 20px;}
  </style>
</head>
<body>
  <header><h1>Nepal<span>Job</span> &nbsp;–&nbsp; Admin Panel</h1></header>
  <div class="container">
    <div class="card">
      <h2>📋 Registrations (register.txt)</h2>
      <span class="badge">data/register.txt</span>
      <pre>${regContent.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
    </div>
    <div class="card">
      <h2>🖼️ Uploaded Documents (${uploadedFiles.length} file${uploadedFiles.length !== 1 ? 's' : ''})</h2>
      <span class="badge">uploads/</span>
      <div style="margin-top:12px;">${photoCards}</div>
    </div>
  </div>
  <footer>NepalJob Admin &copy; ${new Date().getFullYear()} &nbsp;|&nbsp; Keep this URL private.</footer>
</body></html>`);
});

// ── Global error handler (covers Multer errors) ─────────────────────────────
app.use((err, _req, res, _next) => {
    console.error(err.message);
    res.status(400).json({ success: false, message: err.message || 'An error occurred.' });
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`NepalJob server running on port ${PORT}`);
});
