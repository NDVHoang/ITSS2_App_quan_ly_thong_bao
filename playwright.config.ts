import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests', timeout: 30000, expect: {timeout: 7000}, fullyParallel: false, workers: 1,
  reporter: [['list'], ['html', {open:'never'}]],
  use: {baseURL: process.env.DEMO_URL || 'http://127.0.0.1:4173', channel: 'msedge', headless: true, screenshot: 'only-on-failure', trace: 'retain-on-failure'},
  projects: [
    {name:'desktop',use:{viewport:{width:1440,height:1000}}},
    {name:'mobile',use:{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}},
  ],
});
