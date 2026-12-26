'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, 'public');
const digest = data => crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);

// Keep a public, content-addressed asset set separate from room data and tickets.
// Only explicitly referenced scripts and packaged media are eligible for caching.
function registerColonyAssets(app) {
  const media = 'assets/colonyquest/';
  const directory = path.join(root, media);
  const files = fs.readdirSync(directory, { recursive:true }).filter(name =>
    /\.(webp|png|mp3|wav)$/.test(name)).sort();
  const version = digest(files.map(name => name + ':' + digest(fs.readFileSync(path.join(directory, name)))).join('\n'));
  const prefix = '/cq-static/' + version + '/';
  const rewrite = text => text.replaceAll('/' + media, prefix + media);
  const cache = 'public, max-age=31536000, immutable';
  const pages = {}, scripts = new Map();
  for (const file of files) {
    const name = media + file.split(path.sep).join('/');
    app.get(prefix + name, (_req,res) => res.set('Cache-Control', cache).sendFile(path.join(directory, file)));
  }
  for (const page of ['colonyquest', 'colonyquest-live']) {
    const template = fs.readFileSync(path.join(root,page + '.html'),'utf8');
    const html = rewrite(template).replace(/(src|href)="\/((?:ls-app\/)?[\w.-]+\.(?:css|js))(?:\?[^"]*)?"/g, (_,attr,file) => {
      if (!scripts.has(file)) {
        const body = rewrite(fs.readFileSync(path.join(root,file),'utf8'));
        const url = '/cq-static/' + digest(body) + '/' + path.basename(file);
        scripts.set(file,url);
        app.get(url, (_req,res) => res.set('Cache-Control',cache).type(path.extname(file)).send(body));
      }
      return attr + '="' + scripts.get(file) + '"';
    });
    pages[page] = (_req,res) => res.set('Cache-Control','no-store').type('html').send(html);
    app.get('/' + page + '.html', pages[page]);
  }
  // An already-open game may first request a late story after a deployment.
  // Never cache changed media under an old digest.
  app.get(/^\/cq-static\/[a-f0-9]{16}\/assets\/colonyquest\/(.+)$/, (req,res,next) => {
    const file = req.params[0];
    if (!files.includes(file)) return next();
    res.set('Cache-Control','no-store').sendFile(path.join(directory,file));
  });
  return { board: pages.colonyquest, live: pages['colonyquest-live'] };
}
module.exports = { registerColonyAssets };
