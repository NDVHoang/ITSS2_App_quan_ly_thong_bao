import { Hono } from 'hono';
import { createApp } from './src/app.js';
import { readConfig } from './src/services/ai.js';

// Vercel discovers this entrypoint and serves its default export.
// Local development still uses src/index.ts and @hono/node-server.
const app = new Hono();
app.route('/', createApp(readConfig()));

export default app;
