import {test,expect} from '@playwright/test';
const key=(p,k)=>p.locator(`[data-key="${k}"]`);
async function open(page,scenario='pending'){
 await page.goto(`/tests/integration/signup.html?scenario=${scenario}`);await key(page,'auth-toggle').click();await key(page,'login.email').fill('a@example.invalid');await key(page,'login.password').fill('test-password');await key(page,'login.repeat').fill('test-password');
}
test('signup confirmation keeps private data inaccessible and clears password inputs',async({page})=>{
 await open(page);await key(page,'login-submit').click();await expect(page.getByText(/Prüfe dein Postfach/)).toBeVisible();await expect(key(page,'login.password')).toHaveValue('');await expect(key(page,'login.repeat')).toHaveCount(0);await expect(key(page,'nav-today')).toHaveCount(0);
 expect(await page.evaluate(()=>({calls:signupTest.calls(),rows:signupTest.backend.rows.size,profile:signupTest.store.read().profile,auth:signupTest.store.status().auth}))).toEqual({calls:1,rows:0,profile:null,auth:'signedOut'});
 expect(await page.evaluate(()=>localStorage.getItem('pulse2'))).toBe(null);
});
test('signup password mismatch never reaches auth and clears both fields',async({page})=>{
 await open(page);await key(page,'login.repeat').fill('different-password');await key(page,'login-submit').click();await expect(page.getByText('Die Passwörter stimmen nicht überein.')).toBeVisible();await expect(key(page,'login.password')).toHaveValue('');await expect(key(page,'login.repeat')).toHaveValue('');expect(await page.evaluate(()=>signupTest.calls())).toBe(0);
});
test('signup immediate session initializes an empty profile then logs out cleanly',async({page})=>{
 await open(page,'immediate');await key(page,'login-submit').click();await expect(key(page,'setup-later')).toBeVisible();await key(page,'setup-later').click();await expect(key(page,'plus-water')).toBeVisible();
 expect(await page.evaluate(()=>signupTest.store.read().xp)).toBe(0);await key(page,'nav-profile').click();await key(page,'sign-out').click();await expect(key(page,'login-submit')).toBeVisible();expect(await page.evaluate(()=>signupTest.store.read().profile)).toBe(null);
});
for(const [scenario,message] of [['disabled','Die Registrierung ist derzeit deaktiviert.'],['rate','Bitte warte einen Moment und versuche es erneut.'],['weak','Wähle ein stärkeres Passwort.'],['network','Keine Verbindung. Nichts wurde gespeichert – bitte erneut versuchen.']]){
 test(`signup ${scenario} is explained without opening private data`,async({page})=>{await open(page,scenario);await key(page,'login-submit').click();await expect(page.locator('.err').filter({hasText:message})).toBeVisible();await expect(key(page,'login.password')).toHaveValue('');await expect(key(page,'nav-today')).toHaveCount(0);await expect(key(page,'auth-toggle')).toBeEnabled();});
}
test('confirmation tokens are removed from URL without creating a session',async({page})=>{
 await page.route('**/dist/config.local.js',r=>r.fulfill({contentType:'text/javascript',body:"export const options={mode:'supabase',config:{url:'https://test.invalid',publishableKey:'sb_publishable_fake'}};"}));await page.route('https://test.invalid/**',r=>r.abort());await page.goto('/?mode=supabase#access_token=synthetic-token&refresh_token=synthetic-refresh');await expect(key(page,'login-submit')).toBeVisible();expect(new URL(page.url()).hash).toBe('');await expect(page.getByText(/Bestätigungslink geöffnet/)).toBeVisible();await expect(key(page,'nav-today')).toHaveCount(0);
});
test('explicit local mode works independently of configured cloud project',async({page})=>{
 await page.goto('/?mode=local');await expect(key(page,'setup-later')).toBeVisible();await key(page,'setup-later').click();await expect(key(page,'plus-water')).toBeVisible();await expect(page.locator('.local-badge')).toHaveText('Nur auf diesem Gerät');
});
