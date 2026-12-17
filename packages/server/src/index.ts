import path from 'node:path';
import { createApp } from './app.js';

const port = Number(process.env.CODESCOPE_PORT ?? 3001);
const staticDir = process.env.CODESCOPE_WEB_DIST ?? path.resolve(process.cwd(), 'apps/web/dist');
const demoRepoRoot =
  process.env.CODESCOPE_DEMO_REPO ?? path.resolve(process.cwd(), 'fixtures/mini-repo');

const server = createApp({ staticDir, demoRepoRoot });

server.listen(port, '127.0.0.1', () => {
  console.log(`CodeScope listening on http://127.0.0.1:${port}`);
  console.log(`Serving web UI from ${staticDir}`);
  console.log(`Demo repository: ${demoRepoRoot}`);
});
