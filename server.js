const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const multer = require('multer');

const db = require('./src/db');
const { runAITriage, CATEGORIES, PRIORITIES } = require('./src/triage');
const {
  isValidEmailFormat,
  isInstitutionalEmail,
  isValidPhone,
  createSessionToken,
  revokeSessionToken,
  setSessionCookie,
  clearSessionCookie,
  createAuthMiddleware
} = require('./src/auth');

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore malformed .env
  }
}

loadEnvFile();

const MAX_EVIDENCE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_EVIDENCE_BYTES,
    files: 1
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      const err = new Error('Unsupported image format. Only JPG, PNG, and WEBP images are allowed.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  }
});

function createApp() {
  db.ensureStore();

  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  const auth = createAuthMiddleware({
    getUserById: db.getUserById,
    getDataDir: db.getDataDir
  });

  app.use(auth.attachUser);
  app.use(express.static(path.join(__dirname, 'public')));

  // --- Auth Endpoints ---

  app.get('/api/auth/me', (req, res) => {
    res.json({
      authenticated: Boolean(req.user),
      user: req.user || null,
      authMode: 'local-scrypt-cookie',
      demoLabel:
        'Workshop Demo Accounts available (scrypt password hashing + signed HttpOnly session cookies enforced by backend).'
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password, portalType } = req.body || {};
    if (!isValidEmailFormat(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'Please enter your password.' });
    }

    const expectedRole = portalType === 'staff' ? 'staff' : 'student';
    const user = db.authenticateUser(email, password, expectedRole);
    if (!user) {
      return res.status(401).json({
        error:
          expectedRole === 'staff'
            ? 'Invalid staff credentials or account does not have Staff/Admin permissions.'
            : 'Invalid student email or password.'
      });
    }

    const token = createSessionToken(user, auth.getSecret());
    setSessionCookie(res, token);
    return res.json({ user });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, phone, password } = req.body || {};
    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!isValidEmailFormat(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!isInstitutionalEmail(email)) {
      return res.status(400).json({
        error:
          'Please use your institutional email address (e.g., name@campus.edu, @college.edu, or .ac.in).'
      });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({
        error: 'Phone number format is invalid. Use 7–15 digits (optional).'
      });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    try {
      const user = db.registerStudent({ name, email, phone, password });
      const token = createSessionToken(user, auth.getSecret());
      setSessionCookie(res, token);
      return res.status(201).json({ user });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }
  });

  app.patch('/api/auth/profile', auth.requireAuth, (req, res) => {
    const { name, phone } = req.body || {};
    if (name !== undefined && String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Invalid phone number format (7–15 digits).' });
    }
    const updated = db.updateUserProfile(req.user.id, { name, phone });
    return res.json({ user: updated });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.sessionToken) {
      revokeSessionToken(req.sessionToken, auth.getSecret());
    }
    clearSessionCookie(res);
    return res.json({ ok: true });
  });

  // --- Metadata & AI Triage ---

  app.get('/api/meta', (req, res) => {
    const headerKey = String(req.headers['x-gemini-api-key'] || '').trim();
    const aiConfigured = Boolean(headerKey || (process.env.GEMINI_API_KEY || '').trim());
    res.json({
      categories: CATEGORIES,
      priorities: PRIORITIES,
      statuses: db.STATUSES,
      aiConfigured,
      geminiModel: 'gemini-2.5-flash',
      maxEvidenceBytes: MAX_EVIDENCE_BYTES,
      allowedImageTypes: Array.from(ALLOWED_IMAGE_MIMES),
      modules: [
        'helpdesk',
        'notices',
        'lost-found',
        'facilities',
        'bus-routes',
        'sports',
        'library',
        'attendance',
        'my-requests'
      ]
    });
  });

  app.post('/api/triage-preview', auth.requireAuth, async (req, res) => {
    const { title = '', description = '', location = '' } = req.body || {};
    if (!String(title).trim() && !String(description).trim()) {
      return res.status(400).json({ error: 'Enter a title or description to preview AI triage.' });
    }
    const headerKey = String(req.headers['x-gemini-api-key'] || '').trim();
    const triage = await runAITriage({ title, description, location }, headerKey);
    return res.json(triage);
  });

  // --- Portal Summary (Aggregate counts only, no personal info) ---

  app.get('/api/portal-summary', (_req, res) => {
    res.json(db.getPortalSummary());
  });

  // --- Helpdesk Tickets (Strictly Authenticated & Role-Scoped) ---

  app.get('/api/tickets', auth.requireAuth, (req, res) => {
    const { category, priority, status, q } = req.query;
    const tickets = db.listTicketsForUser(req.user, { category, priority, status, q });
    res.json({
      scope: req.user.role === 'staff' ? 'all' : 'own',
      tickets
    });
  });

  app.get('/api/tickets/:id', auth.requireAuth, (req, res) => {
    const result = db.getTicketByIdAuthorized(req.params.id, req.user);
    if (result.error === 'not_found') {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    if (result.error === 'forbidden') {
      return res.status(403).json({ error: 'Access denied. You can only view your own requests.' });
    }
    return res.json({ ticket: result.ticket });
  });

  app.get('/api/tickets/:id/evidence', auth.requireAuth, (req, res) => {
    const result = db.getTicketByIdAuthorized(req.params.id, req.user);
    if (result.error === 'not_found') {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    if (result.error === 'forbidden') {
      return res.status(403).json({ error: 'Access denied. Evidence is restricted to ticket owner and staff.' });
    }
    const ev = result.rawTicket.evidence;
    if (!ev || !ev.storedName) {
      return res.status(404).json({ error: 'No photo evidence attached to this ticket.' });
    }
    const safeName = path.basename(ev.storedName);
    const fullPath = path.join(db.getUploadsDir(), safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Evidence file missing from storage.' });
    }
    res.setHeader('Content-Type', ev.mimeType || 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.sendFile(fullPath);
  });

  function maybeHandleUpload(req, res, next) {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (contentType.includes('multipart/form-data')) {
      return upload.single('evidence')(req, res, next);
    }
    return next();
  }

  app.post('/api/tickets', auth.requireAuth, maybeHandleUpload, async (req, res) => {
    const { title, description, location, reporterPhone, reporterEmail } = req.body || {};

    if (!title || String(title).trim().length < 4) {
      return res.status(400).json({ error: 'Please provide a clear issue title (min 4 characters).' });
    }
    if (!description || String(description).trim().length < 10) {
      return res.status(400).json({ error: 'Please describe the problem (min 10 characters).' });
    }
    if (!location || String(location).trim().length < 2) {
      return res.status(400).json({ error: 'Please specify the campus location.' });
    }

    // Validate contact details
    const effectiveEmail =
      req.user.role === 'staff' && reporterEmail && isValidEmailFormat(reporterEmail)
        ? String(reporterEmail).trim().toLowerCase()
        : req.user.email;

    if (!isValidEmailFormat(effectiveEmail)) {
      return res.status(400).json({ error: 'Valid institutional email is required.' });
    }
    if (!isValidPhone(reporterPhone)) {
      return res.status(400).json({ error: 'Invalid optional phone number format (7–15 digits).' });
    }

    // Validate uploaded photo evidence with magic-byte verification
    let evidenceMeta = null;
    if (req.file) {
      const detectedMime = detectImageSignature(req.file.buffer);
      if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
        return res.status(400).json({
          error: 'Uploaded file failed image signature validation. Please upload a valid JPG, PNG, or WEBP image.'
        });
      }
      const ext = MIME_TO_EXT[detectedMime] || '.jpg';
      const storedName = `${crypto.randomUUID()}${ext}`;
      const uploadsDir = db.getUploadsDir();
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(path.join(uploadsDir, storedName), req.file.buffer);

      evidenceMeta = {
        storedName,
        originalName: path.basename(req.file.originalname || `evidence${ext}`).slice(0, 120),
        mimeType: detectedMime,
        sizeBytes: req.file.size
      };
    }

    const headerKey = String(req.headers['x-gemini-api-key'] || '').trim();
    const triage = await runAITriage({ title, description, location }, headerKey);

    const ticket = db.createTicket(
      {
        title,
        description,
        location,
        reporterEmail: effectiveEmail,
        reporterPhone: reporterPhone !== undefined ? reporterPhone : req.user.phone,
        category: triage.category,
        priority: triage.priority,
        aiSummary: triage.summary,
        suggestedAction: triage.suggestedAction,
        triageMode: triage.mode,
        evidence: evidenceMeta
      },
      req.user
    );

    return res.status(201).json({ ticket, triage });
  });

  app.patch('/api/tickets/:id', auth.requireStaff, (req, res) => {
    const { status, priority, category, staffNote } = req.body || {};
    if (status && !db.STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }
    if (priority && !PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority value.' });
    }
    if (category && !CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid department/category value.' });
    }

    const updated = db.updateTicketByStaff(
      req.params.id,
      { status, priority, category, staffNote },
      req.user
    );
    if (!updated) {
      return res.status(404).json({ error: 'Ticket not found.' });
    }
    return res.json({ ticket: updated });
  });

  // --- Facilities Directory ---

  app.get('/api/facilities', (req, res) => {
    const q = req.query.q || '';
    res.json({ facilities: db.listFacilities(q) });
  });

  app.patch('/api/facilities/:id', auth.requireStaff, (req, res) => {
    const updated = db.updateFacilityByStaff(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Department not found.' });
    return res.json({ facility: updated });
  });

  // --- Sports Equipment ---

  app.get('/api/sports', (req, res) => {
    const { q = '', status = 'All' } = req.query;
    const items = db.listSportsEquipment({ q, status });
    const all = db.listSportsEquipment();
    res.json({
      items,
      summary: {
        total: all.length,
        available: all.filter((i) => i.status === 'Available').length,
        issued: all.filter((i) => i.status === 'Issued').length
      }
    });
  });

  app.patch('/api/sports/:id', auth.requireStaff, (req, res) => {
    const { status, borrower } = req.body || {};
    if (status !== 'Available' && status !== 'Issued') {
      return res.status(400).json({ error: 'Status must be Available or Issued.' });
    }
    const updated = db.updateSportsEquipmentStatus(req.params.id, { status, borrower });
    if (!updated) return res.status(404).json({ error: 'Equipment item not found.' });
    return res.json({ item: updated });
  });

  // --- Library Desk ---

  app.get('/api/library-requests', auth.requireAuth, (req, res) => {
    const { q = '', type = 'All', status = 'All' } = req.query;
    const requests = db.listLibraryRequestsForUser(req.user, { q, type, status });
    res.json({
      scope: req.user.role === 'staff' ? 'all' : 'own',
      requests
    });
  });

  app.post('/api/library-requests', auth.requireAuth, (req, res) => {
    const { requestType, bookTitle, bookCode, notes } = req.body || {};
    if (!bookTitle || String(bookTitle).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter the book title.' });
    }
    const created = db.createLibraryRequest(
      { requestType, bookTitle, bookCode, notes },
      req.user
    );
    return res.status(201).json({ request: created });
  });

  app.patch('/api/library-requests/:id', auth.requireStaff, (req, res) => {
    const { status, librarianNote } = req.body || {};
    const updated = db.updateLibraryRequestByStaff(
      req.params.id,
      { status, librarianNote },
      req.user
    );
    if (!updated) return res.status(404).json({ error: 'Library request not found.' });
    return res.json({ request: updated });
  });

  // --- Notices & Announcements ---

  app.get('/api/notices', (req, res) => {
    const { q = '', category = 'All' } = req.query;
    res.json({ notices: db.listNotices({ q, category }) });
  });

  app.post('/api/notices', auth.requireStaff, (req, res) => {
    const { title, date, category, description } = req.body || {};
    if (!title || String(title).trim().length < 4) {
      return res.status(400).json({ error: 'Notice title must be at least 4 characters.' });
    }
    if (!description || String(description).trim().length < 8) {
      return res.status(400).json({ error: 'Notice description must be at least 8 characters.' });
    }
    const created = db.createNotice({ title, date, category, description }, req.user);
    return res.status(201).json({ notice: created });
  });

  // --- Lost & Found ---

  app.get('/api/lost-found', (req, res) => {
    const { q = '', type = 'All', status = 'All' } = req.query;
    res.json({ items: db.listLostFound(req.user, { q, type, status }) });
  });

  app.post('/api/lost-found', auth.requireAuth, (req, res) => {
    const { type, itemName, location, date, description } = req.body || {};
    if (!itemName || String(itemName).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter the item name.' });
    }
    if (!location || String(location).trim().length < 2) {
      return res.status(400).json({ error: 'Please specify where it was lost or found.' });
    }
    const created = db.createLostFound({ type, itemName, location, date, description }, req.user);
    return res.status(201).json({ item: created });
  });

  app.patch('/api/lost-found/:id', auth.requireAuth, (req, res) => {
    const { status } = req.body || {};
    if (status !== 'Claimed' && status !== 'Unclaimed') {
      return res.status(400).json({ error: 'Status must be Claimed or Unclaimed.' });
    }
    const result = db.updateLostFoundStatus(req.params.id, status, req.user);
    if (result.error === 'not_found') {
      return res.status(404).json({ error: 'Lost & Found entry not found.' });
    }
    if (result.error === 'forbidden') {
      return res.status(403).json({
        error: 'Only staff or the person who reported this item can change its claim status.'
      });
    }
    return res.json({ item: result.item });
  });

  // --- Bus & Routes ---

  app.get('/api/bus-routes', (_req, res) => {
    res.json({ routes: db.listBusRoutes() });
  });

  // --- Admin Reset (Staff Only) ---

  app.post('/api/admin/reset', auth.requireStaff, (_req, res) => {
    db.resetStore();
    res.json({ ok: true, message: 'Sample portal data restored.' });
  });

  // --- Global Error Handler (handles Multer size/format errors cleanly) ---

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Image is too large. Maximum allowed size is 3 MB.' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(err.statusCode || 500).json({ error: err.message || 'Server error.' });
    }
    return res.status(500).json({ error: 'Unexpected error.' });
  });

  return app;
}

function startServer(port = process.env.PORT || 3000) {
  const app = createApp();
  return app.listen(port, () => {
    console.log(`Smart Campus Portal running at http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };
