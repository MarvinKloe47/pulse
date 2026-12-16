import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'./tests/browser',timeout:60000,expect:{timeout:8000},workers:2,
 reporter:[['list'],['json',{outputFile:'test-results/browser-results.json'}]],
 use:{baseURL:'http://127.0.0.1:5174',timezoneId:'Europe/Berlin',trace:'retain-on-failure',screenshot:'only-on-failure'},
 webServer:{command:'node scripts/dev-server.mjs --port=5174',url:'http://127.0.0.1:5174/',reuseExistingServer:true},
 projects:[{name:'chromium',use:{browserName:'chromium',viewport:{width:390,height:844}}},{name:'webkit',use:{...devices['iPhone 13'],browserName:'webkit'}}]
});
