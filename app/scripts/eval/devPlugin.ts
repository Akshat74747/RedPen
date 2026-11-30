// Dev-server-only middleware for the on-device evaluation page (/#/eval).
// Serves local evaluation datasets (1024px model-input images, ground-truth marks, optional exact text),
// the scheme, and saves results back into each dataset folder. apply: 'serve' -> never in a production build.
//   GET  /__eval/datasets
//   GET  /__eval/<ds>/manifest | /teacher | /truth | /img/<id>/page_N.jpg
//   GET  /__eval/scheme
//   POST /__eval/<ds>/result/<name>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, normalize, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export function evalDatasets(datasets: Record<string, string>, schemePath: string): Plugin {
  const roots = Object.fromEntries(Object.entries(datasets).map(([k, v]) => [k, resolve(v)]));
  const inside = (base: string, p: string) => {
    const full = normalize(join(base, p));
    return full.startsWith(base + sep) ? full : null;
  };
  const available = () => Object.keys(roots).filter((k) => existsSync(join(roots[k], 'Student_Images_1024', 'manifest.json')));
  return {
    name: 'redpen-eval-datasets',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__eval', (req, res, next) => {
        try {
          const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
          const send = (body: string | Buffer, type: string) => {
            res.setHeader('Content-Type', type);
            res.end(body);
          };
          if (url === '/datasets') return send(JSON.stringify(available()), 'application/json');
          if (url === '/scheme') return send(readFileSync(schemePath), 'application/json');
          const m = /^\/([a-z0-9_-]+)(\/.*)$/i.exec(url);
          if (!m || !available().includes(m[1])) return next();
          const root = roots[m[1]];
          const rest = m[2];
          const imgRoot = join(root, 'Student_Images_1024');
          if (req.method === 'GET' && rest === '/manifest') return send(readFileSync(join(imgRoot, 'manifest.json')), 'application/json');
          if (req.method === 'GET' && rest === '/teacher') return send(readFileSync(join(root, 'Teacher_manual_marks_Anonymized.csv')), 'text/csv');
          if (req.method === 'GET' && rest === '/truth') {
            const f = join(root, 'truth.json');
            return existsSync(f) ? send(readFileSync(f), 'application/json') : send('{}', 'application/json');
          }
          if (req.method === 'GET' && rest.startsWith('/img/')) {
            const f = inside(imgRoot, rest.slice(5));
            if (!f || !f.endsWith('.jpg') || !existsSync(f)) {
              res.statusCode = 404;
              return res.end();
            }
            return send(readFileSync(f), 'image/jpeg');
          }
          if (req.method === 'POST' && rest.startsWith('/result/')) {
            const name = rest.slice(8).replace(/[^A-Za-z0-9_.-]/g, '');
            const outDir = join(root, 'eval-results', 'device-nano');
            let body = '';
            req.on('data', (c) => (body += c));
            req.on('end', () => {
              mkdirSync(outDir, { recursive: true });
              writeFileSync(join(outDir, name.endsWith('.json') ? name : `${name}.json`), body);
              res.end('ok');
            });
            return;
          }
          next();
        } catch (e) {
          res.statusCode = 500;
          res.end(String(e));
        }
      });
    },
  };
}
