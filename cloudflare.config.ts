import { defineConfig, exports } from 'cf/config';
import projet from './package.json' with { type: 'json' };

export default defineConfig({
  worker: {
    name: projet.name,
    compatibilityDate: '2026-12-01',
    entrypoint: './worker.js',
    exports: { Pension: exports.durableObject({ storage: 'sqlite' }) },
    assets: { runWorkerFirst: ['/api/*', '/equipe*'] },
    observability: { enabled: true },
  },
});
