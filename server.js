const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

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

// ── Global error handler (covers Multer errors) ─────────────────────────────
app.use((err, _req, res, _next) => {
    console.error(err.message);
    res.status(400).json({ success: false, message: err.message || 'An error occurred.' });
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`NepalJob server running on port ${PORT}`);
});
