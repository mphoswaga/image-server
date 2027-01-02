// The private build is encrypted before upload. Only its owner-held link contains
// the decryption key. Its fragment stays in the browser, away from HTTP logs.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const router = require('express').Router();
const meta = require('./release.json');
const expected = Buffer.from(meta.expected, 'hex');
const gate = fs.readFileSync(path.join(__dirname, 'gate.html'), 'utf8');
const gateScript = gate.split('<script>')[1].split('</script>')[0];
const gateHash = crypto.createHash('sha256').update(gateScript).digest('base64');
const csp = [
  "default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
  "connect-src 'self'", "style-src 'unsafe-inline'", "img-src data:",
  "script-src 'sha256-" + gateHash + "' 'sha256-" + meta.appScript + "'"
].join('; ');

router.use((_req, res, next) => {
  res.set({
    'Cache-Control': 'private, no-store, max-age=0',
    'CDN-Cache-Control': 'no-store',
    'Cloudflare-CDN-Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': csp
  });
  next();
});
router.get('/', (_req,res) => {
  res.set('Permissions-Policy','camera=(), geolocation=(), microphone=(self)');
  res.type('html').send(gate);
});
router.get(['/build/0','/build/1'], (req,res) => {
  const proof = req.get('X-City-Invitation') || '';
  if (!/^[0-9a-f]{64}$/.test(proof) ||
      !crypto.timingSafeEqual(crypto.createHash('sha256').update(Buffer.from(proof,'hex')).digest(),expected)) {
    return res.sendStatus(403);
  }
  res.type('application/octet-stream');
  res.sendFile(path.join(__dirname, req.path === '/build/0' ? 'preview-0.bin' : 'preview-1.bin'), {cacheControl:false, lastModified:false});
});
module.exports = router;
