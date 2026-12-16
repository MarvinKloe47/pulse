import base from './playwright.config.js';
import {defineConfig} from '@playwright/test';
// Dedicated integration server from this checkout; never reuse an existing listener.
export default defineConfig({...base,
 use:{...base.use,baseURL:'http://127.0.0.1:5187'},
 webServer:{command:'node scripts/dev-server.mjs --port=5187',url:'http://127.0.0.1:5187/',reuseExistingServer:false}
});
