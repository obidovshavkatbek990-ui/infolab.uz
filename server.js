'use strict';
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const multer = require('multer');
const sec = require('./src/security');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy (Render, Railway, Nginx) this makes req.ip and HTTPS detection correct
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:'],
        mediaSrc: ["'self'"],
        frameSrc: ["'self'", 'https://drive.google.com', 'https://docs.google.com', 'https://www.youtube-nocookie.com'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  }));

  app.use(sec.loadSession);

  // JSON-only API: cross-site forms cannot send application/json without a CORS preflight
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    const hasBody = Number(req.headers['content-length'] || 0) > 0 || req.headers['transfer-encoding'] !== undefined;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && hasBody && !req.is('application/json') && !req.is('multipart/form-data'))
      return next(new sec.HttpError(415, "So'rov formati noto'g'ri"));
    next();
  });
  app.use('/api', express.json({ limit: '4mb' }));
  app.use((req, _res, next) => { if (req.body === undefined) req.body = {}; next(); });
  app.use('/api', sec.csrfGuard);

  app.use('/api', require('./src/routes/auth'));
  app.use(require('./src/routes/files'));
  app.use('/api/s', require('./src/routes/student'));
  app.use('/api/t', require('./src/routes/teacher'));
  app.use('/api', (_req, _res, next) => next(new sec.HttpError(404, 'Topilmadi')));

  app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

  // Errors: readable message for expected problems, nothing internal leaks to the client
  app.use((err, req, res, _next) => {
    let status = err.status || err.statusCode || 500;
    let message = err.message;
    if (err instanceof multer.MulterError) {
      status = 400;
      message = err.code === 'LIMIT_FILE_SIZE' ? 'Fayl hajmi juda katta' : "Faylni yuklashda xatolik";
    } else if (err.type === 'entity.too.large') { status = 413; message = "Ma'lumot hajmi juda katta"; }
    else if (err.type === 'entity.parse.failed') { status = 400; message = "So'rov ma'lumoti noto'g'ri"; }
    else if (status >= 500) { console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err); message = 'Serverda kutilmagan xatolik yuz berdi'; }
    if (res.headersSent) return;
    res.status(status).json({ error: message });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, () => console.log(`InfoLab ishga tushdi: http://localhost:${port}`));
}

module.exports = { createApp };
