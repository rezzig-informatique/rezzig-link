// zero-dependency single-file builder: node build.js -> dist/rezzig-link.html
const fs = require('fs'), p = require('path');
const r = f => fs.readFileSync(p.join(__dirname, 'src', f), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const fb = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js'].map(f => r('vendor/' + f)).join('\n;');
let h = fs.readFileSync(p.join(__dirname, 'src', 'template.html'), 'utf8'); // template itself must keep its </script> tags
h = h.replace('/*FIREBASE*/', () => fb).replace('/*CORE*/', () => r('core.js')).replace('/*APP*/', () => r('app.js'));
fs.mkdirSync(p.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(p.join(__dirname, 'dist/rezzig-link.html'), h);
fs.copyFileSync(p.join(__dirname, 'dist/rezzig-link.html'), p.join(__dirname, 'dist/rezzig-link.html.txt'));
console.log('built', (h.length / 1024).toFixed(0) + ' KB');

// PWA / Firebase Hosting build (free Spark): dist-web/ = same page + manifest + service worker, for Android Chrome 'Add to Home screen'
const web = p.join(__dirname, 'dist-web'); fs.mkdirSync(web, { recursive: true });
let w = fs.readFileSync(p.join(__dirname, 'dist/rezzig-link.html'), 'utf8');
w = w.replace('<meta name="viewport"', '<link rel="manifest" href="manifest.json"><link rel="icon" href="icon.svg"><meta name="theme-color" content="#6366f1"><meta name="viewport"')
     .replace('</body>', "<script>if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js')</script></body>");
fs.writeFileSync(p.join(web, 'index.html'), w);
for (const f of ['manifest.json', 'icon.svg', 'sw.js']) fs.copyFileSync(p.join(__dirname, 'src', f), p.join(web, f));
console.log('web build ok');
