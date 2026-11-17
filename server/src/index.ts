import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { readConfig } from './services/ai.js';
try {
  const config = readConfig();
  serve({fetch:createApp(config).fetch,port:config.port});
  console.info(`Server sẵn sàng tại cổng ${config.port}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Cấu hình server không hợp lệ.');
  process.exit(1);
}
