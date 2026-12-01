const crypto = require('node:crypto');
const config = require('./config');

const COOKIE_NAME = 'rnav_session';

// Límite de intentos de inicio de sesión por IP contra fuerza bruta
const loginAttempts = new Map();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 1000 * 60 * 10; // 10 minutos

// Hash en memoria con scrypt + sal aleatoria por proceso
const passwordSalt = crypto.randomBytes(16).toString('hex');
const adminPasswordHash = crypto.scryptSync(config.adminPassword, passwordSalt, 32);

function verifyCredentials(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return false;
  }
  const userTrimmed = username.trim();
  const expectedUserBuf = Buffer.from(config.adminUser, 'utf8');
  const providedUserBuf = Buffer.from(userTrimmed, 'utf8');
  const userMatches =
    expectedUserBuf.length === providedUserBuf.length &&
    crypto.timingSafeEqual(expectedUserBuf, providedUserBuf);

  const providedPassHash = crypto.scryptSync(password, passwordSalt, 32);
  const passMatches = crypto.timingSafeEqual(adminPasswordHash, providedPassHash);

  return userMatches && passMatches;
}

function signPayload(payloadObj) {
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function getBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (typeof auth !== 'string') return '';
  const match = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(auth.trim());
  return match ? match[1] : '';
}

function getSessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[COOKIE_NAME];
  if (cookieToken) {
    const fromCookie = verifyToken(cookieToken);
    if (fromCookie) return fromCookie;
  }

  const bearerToken = getBearerToken(req);
  if (bearerToken) {
    return verifyToken(bearerToken);
  }

  return null;
}

function isCrossOriginHttpsRequest(req) {
  const origin = req && req.headers && req.headers.origin;
  return Boolean(origin && origin.startsWith('https://'));
}

function setSessionCookie(res, username, req = null) {
  const payload = {
    user: username,
    role: 'coordinador',
    iat: Date.now(),
    exp: Date.now() + config.sessionTtlMs,
  };
  const token = signPayload(payload);
  const maxAgeSec = Math.floor(config.sessionTtlMs / 1000);
  const crossSite = isCrossOriginHttpsRequest(req);
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    crossSite ? 'SameSite=None' : 'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (config.isProduction || crossSite) {
    attrs.push('Secure');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
  return { payload, token };
}

function clearSessionCookie(res, req = null) {
  const crossSite = isCrossOriginHttpsRequest(req);
  const attrs = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    crossSite ? 'SameSite=None' : 'SameSite=Lax',
    'Max-Age=0',
  ];
  if (config.isProduction || crossSite) {
    attrs.push('Secure');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.windowStart > WINDOW_MS) {
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.ceil((WINDOW_MS - (now - entry.windowStart)) / 1000);
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.windowStart > WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, windowStart: now });
  } else {
    entry.count += 1;
  }
}

function clearFailedLogins(ip) {
  loginAttempts.delete(ip);
}

function requireAuth(req, res, next) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.status(401).json({
      error: 'Acceso restringido. Inicie sesión para consultar o gestionar los registros de los niños.',
    });
  }
  req.session = session;
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
}

module.exports = {
  COOKIE_NAME,
  verifyCredentials,
  getSessionFromRequest,
  setSessionCookie,
  clearSessionCookie,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  requireAuth,
};
