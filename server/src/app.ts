import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { getConnInfo } from '@hono/node-server/conninfo';
import { classifyRoutes } from './routes/classify.js';
import { summarizeRoutes } from './routes/summarize.js';
import type { Config } from './services/ai.js';
export function createApp(config: Config) {
  const app = new Hono();
  app.use('*',cors({origin:origin=>config.origins.includes(origin)?origin:'',allowMethods:['GET','POST','OPTIONS'],allowHeaders:['Content-Type']}));
  app.use('*',bodyLimit({maxSize:1024*1024,onError:c=>c.json({error:'Nội dung vượt quá 1 MiB.'},413)}));
  // shortcut: bộ đếm trong một tiến trình; chuyển sang kho chung khi chạy nhiều instance.
  const hits = new Map<string,{count:number;until:number}>();
  app.use('*',async(c,next)=>{
    if (c.req.method !== 'POST') return next();
    let ip = 'local-test';
    try { ip = getConnInfo(c).remote.address || 'unknown'; } catch { /* app.request tests do not have a socket. */ }
    const now = Date.now();
    for (const [key,value] of hits) if (value.until <= now) hits.delete(key);
    const entry = hits.get(ip) || {count:0,until:now+60000};
    hits.set(ip,entry);
    if (++entry.count > 30) return c.json({error:'Quá nhiều yêu cầu. Thử lại sau một phút.'},429);
    await next();
  });
  app.get('/health',c=>c.json({status:'ok'}));
  app.route('/classify',classifyRoutes(config));
  app.route('/summarize',summarizeRoutes(config));
  app.onError((_error,c)=>c.json({error:'Không thể xử lý yêu cầu.'},500));
  return app;
}
