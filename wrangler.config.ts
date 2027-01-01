import { defineWranglerConfig } from 'wrangler/experimental-config';

export default defineWranglerConfig({
  assetsDirectory: './public',
  minify: true,
  define: { EST_WORKER: 'true' },
  rules: [{ type: 'Text', globs: ['**/*.html'], fallthrough: true }],
});
