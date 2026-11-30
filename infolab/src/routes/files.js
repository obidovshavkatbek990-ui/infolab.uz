'use strict';
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { one, run, DATA_DIR } = require('../db');
const sec = require('../security');

const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const MAX_MB = Number(process.env.MAX_UPLOAD_MB || 200);

/** Allowed types, recognised by the file's first bytes (never trusting the extension or browser). */
function sniff(buf) {
  const hex = buf.subarray(0, 12).toString('hex');
  if (buf.subarray(0, 5).toString() === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  if (hex.startsWith('89504e47')) return { mime: 'image/png', ext: 'png' };
  if (hex.startsWith('ffd8ff')) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (buf.subarray(4, 8).toString() === 'ftyp') return { mime: 'video/mp4', ext: 'mp4' };
  if (hex.startsWith('1a45dfa3')) return { mime: 'video/webm', ext: 'webm' };
  if (buf.subarray(0, 3).toString() === 'ID3' || hex.startsWith('fffb') || hex.startsWith('fff3')) return { mime: 'audio/mpeg', ext: 'mp3' };
  return null;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, _file, cb) => cb(null, 'tmp_' + crypto.randomBytes(16).toString('hex'))
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 }
});

const r = express.Router();

r.post('/api/t/files', sec.requireTeacher, upload.single('file'), async (req, res) => {
  if (!req.file) sec.fail(400, 'Fayl tanlanmagan');
  const tmp = req.file.path;
  try {
    const fd = await fs.promises.open(tmp, 'r');
    const head = Buffer.alloc(16);
    await fd.read(head, 0, 16, 0); await fd.close();
    const type = sniff(head);
    if (!type) sec.fail(400, "Bu fayl turi qo'llab-quvvatlanmaydi. Ruxsat etilgan: PDF, MP4, WEBM, MP3, PNG, JPG, WEBP. (PowerPoint taqdimotni PDF qilib saqlang yoki Google Drive orqali joylang.)");
    const id = crypto.randomBytes(16).toString('hex');
    await fs.promises.rename(tmp, path.join(UPLOAD_DIR, id));
    const original = Buffer.from(req.file.originalname, 'latin1').toString('utf8').replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
    run('INSERT INTO files(id, original_name, mime, size, uploaded_by, created_at) VALUES(?,?,?,?,?,?)', id, original, type.mime, req.file.size, req.user.id, Date.now());
    res.json({ id, url: `/files/${id}.${type.ext}`, mime: type.mime, name: original, size: req.file.size });
  } finally {
    fs.promises.unlink(tmp).catch(() => { });
  }
});

/** Uploaded files are visible only to signed-in users. */
r.get('/files/:id', (req, res, next) => {
  if (!req.user) return res.status(401).type('text').send('Avval tizimga kiring');
  const m = String(req.params.id).match(/^([a-f0-9]{32})(\.[a-z0-9]{2,4})?$/);
  if (!m) return res.status(404).end();
  const id = m[1];
  const f = one('SELECT * FROM files WHERE id = ?', id);
  if (!f) return res.status(404).end();
  res.removeHeader('Content-Security-Policy'); // lets the browser's built-in PDF viewer work
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(path.join(UPLOAD_DIR, id), err => { if (err && !res.headersSent) next(err); });
});

module.exports = r;
