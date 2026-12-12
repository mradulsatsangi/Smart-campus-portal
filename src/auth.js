const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SESSION_COOKIE_NAME = 'camp_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// In-memory active sessions keyed by tokenId -> { userId, role, exp }
const activeSessions = new Map();

function getSessionSecret(dataDir) {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const secretPath = path.join(dataDir, '.session-secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function isValidEmailFormat(email) {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 160) return false;
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed);
}

function isInstitutionalEmail(email) {
  if (!isValidEmailFormat(email)) return false;
  const domain = email.trim().toLowerCase().split('@')[1] || '';
  return (
    domain.endsWith('.edu') ||
    domain.includes('.edu.') ||
    domain.includes('.ac.') ||
    domain === 'campus.edu' ||
    domain.endsWith('.campus.edu') ||
    domain.includes('college') ||
    domain.includes('university') ||
    domain.includes('institute')
  );
}

function isValidPhone(phone) {
  if (phone === undefined || phone === null || String(phone).trim() === '') return true;
  const cleaned = String(phone).trim();
  if (!/^[+\d][\d\s\-()]{6,19}$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function signToken(payloadB64, secret) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

function createSessionToken(user, secret) {
  const sid = crypto.randomBytes(18).toString('hex');
  const exp = Date.now() + SESSION_TTL_MS;
  activeSessions.set(sid, { userId: user.id, role: user.role, exp });
  const payload = Buffer.from(
    JSON.stringify({ sid, uid: user.id, role: user.role, exp }),
    'utf8'
  ).toString('base64url');
  const sig = signToken(payload, secret);
  return `${payload}.${sig}`;
}

function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expectedSig = signToken(payload, secret);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  let decoded;
  try {
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!decoded || !decoded.sid || !decoded.uid || !decoded.exp) return null;
  if (Date.now() > decoded.exp) {
    activeSessions.delete(decoded.sid);
    return null;
  }
  const session = activeSessions.get(decoded.sid);
  if (!session || session.userId !== decoded.uid || Date.now() > session.exp) {
    return null;
  }
  return decoded;
}

function revokeSessionToken(token, secret) {
  const decoded = verifySessionToken(token, secret);
  if (decoded && decoded.sid) {
    activeSessions.delete(decoded.sid);
  }
}

function clearAllSessionsForTests() {
  activeSessions.clear();
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS
  });
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/'
  });
}

function createAuthMiddleware({ getUserById, getDataDir }) {
  function attachUser(req, _res, next) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    req.user = null;
    req.sessionToken = token || null;
    if (!token) return next();

    const secret = getSessionSecret(getDataDir());
    const decoded = verifySessionToken(token, secret);
    if (!decoded) return next();

    const user = getUserById(decoded.uid);
    if (!user) return next();

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      department: user.department || null,
      isDemoAccount: Boolean(user.isDemoAccount)
    };
    return next();
  }

  function requireAuth(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in with your campus account.'
      });
    }
    return next();
  }

  function requireStaff(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        error: 'Staff authentication required. Please sign in via Staff / Admin Login.'
      });
    }
    if (req.user.role !== 'staff') {
      return res.status(403).json({
        error: 'Access denied. Staff/Admin privileges are required for this action.'
      });
    }
    return next();
  }

  return {
    attachUser,
    requireAuth,
    requireStaff,
    getSecret: () => getSessionSecret(getDataDir())
  };
}

module.exports = {
  SESSION_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  isValidEmailFormat,
  isInstitutionalEmail,
  isValidPhone,
  createSessionToken,
  verifySessionToken,
  revokeSessionToken,
  clearAllSessionsForTests,
  setSessionCookie,
  clearSessionCookie,
  createAuthMiddleware
};
