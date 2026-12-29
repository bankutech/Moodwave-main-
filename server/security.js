const crypto = require('crypto');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const { HttpError } = require('./errors');

const headers = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https://img.youtube.com', 'https://i.ytimg.com', 'https://www.transparenttextures.com', 'https://images.unsplash.com'],
      mediaSrc: ["'self'", 'blob:'],
      connectSrc: ["'self'"],
      frameSrc: ['https://www.youtube.com'],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      ...(config.isProd ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginResourcePolicy: { policy: 'same-origin' },
  strictTransportSecurity: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
});

function permissionsPolicy(req, res, next) {
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self), midi=(self)');
  next();
}

const limit = (max, minutes) => rateLimit({
  windowMs: minutes * 60_000,
  limit: max,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests' },
});

const digest = (value) => crypto.createHash('sha256').update(value).digest();
const authFailures = rateLimit({ windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, message: { error: 'Too many attempts' } });

function checkKey(req, res, next) {
  if (!config.adminKey) return next(new HttpError(503, 'ADMIN_KEY is not configured'));
  if (!crypto.timingSafeEqual(digest(req.get('x-admin-key') || ''), digest(config.adminKey))) return next(new HttpError(401, 'Unauthorized'));
  return next();
}

module.exports = {
  headers: [headers, permissionsPolicy],
  apiLimit: limit(600, 15),
  searchLimit: limit(30, 10),
  streamLimit: limit(20, 10),
  requireAdmin: [authFailures, checkKey],
};
