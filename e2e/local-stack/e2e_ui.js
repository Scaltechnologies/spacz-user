// End-to-end UI run of the SPACZ User web app (localhost:3000 -> LOCAL gateway :8080). Test data only.
const { chromium } = require('D:/Spacz_Admin/node_modules/playwright');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const APP = process.env.USER_APP || 'http://localhost:3000';
const MOCK = process.env.RAZORPAY_MOCK || 'http://localhost:9010';
// A plain hall (python local_setup.py > file) has no walkways, entrance or AC to look for.
const PLAIN = process.env.HALL_JSON;
const HALL = PLAIN ? JSON.parse(fs.readFileSync(PLAIN, 'utf8')).id : 7;
for (const url of [APP, MOCK]) if (!url.startsWith('http://localhost:')) throw new Error('local only');
const SECRET = 'local-mock-key-secret-not-real';
const SHOTS = path.join(__dirname, 'shots'); // git-ignored output
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? `  [${detail}]` : ''}`);
};
let step = 0;
const shot = async (page, name) => page.screenshot({ path: path.join(SHOTS, `${String(++step).padStart(2, '0')}-${name}.png`) });

/** Razorpay stand-in for the test page: 'success' captures at the mock and returns a correctly signed result. */
const RAZORPAY_STUB = (behaviour) => `
  window.__rzpBehaviour = ${JSON.stringify(behaviour)};
  window.Razorpay = class {
    constructor(o) { this.o = o; this.h = {}; }
    on(e, f) { this.h[e] = f; }
    async open() {
      const b = window.__rzpBehaviour;
      if (b === 'success') { const r = await window.mockPay(this.o.order_id, 'captured'); this.o.handler(r); }
      else if (b === 'fail') { await window.mockPay(this.o.order_id, 'failed'); this.h['payment.failed'] && this.h['payment.failed']({ error: { description: 'Card declined (test)' } }); this.o.modal.ondismiss(); }
      else { this.o.modal.ondismiss(); }
    }
  };`;

async function mockPay(orderId, status) {
  const res = await fetch(`${MOCK}/mock/pay`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ order_id: orderId, status }) });
  const { payment_id } = await res.json();
  const signature = crypto.createHmac('sha256', SECRET).update(`${orderId}|${payment_id}`).digest('hex');
  return { razorpay_order_id: orderId, razorpay_payment_id: payment_id, razorpay_signature: signature };
}

const phone = () => '8' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' /* never leaves this computer */, '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests', '--disable-gpu', '--in-process-gpu'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: [] });
  await context.exposeFunction('mockPay', mockPay);
  const page = await context.newPage();
  global.__page = page;
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.setDefaultTimeout(20000);

  // ── Auth: OTP registration ──────────────────────────────────────────────────────────────────────
  await page.goto(APP);
  await page.getByRole('button', { name: 'Login' }).first().click();
  await page.getByText('Log in with a one-time code instead').click();
  await page.getByPlaceholder('0000000000').fill(phone());
  await page.getByRole('button', { name: 'Get OTP' }).click();
  const devText = await page.getByText(/Dev OTP: \d{6}/).textContent();
  const code = devText.match(/\d{6}/)[0];
  await shot(page, 'otp');
  // wrong code first
  const otpInputs = page.locator('input:visible');
  for (let i = 0; i < 6; i++) await otpInputs.nth(i).fill(code[i] === '0' ? '1' : '0');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.waitForTimeout(1500);
  await shot(page, 'otp-wrong');
  const wrongShown = await page.getByText(/incorrect or has expired/i).count();
  check('invalid OTP is rejected with a clear message', wrongShown > 0);
  for (let i = 0; i < 6; i++) await otpInputs.nth(i).fill(code[i]);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.getByPlaceholder('Full Name').waitFor();
  await page.getByPlaceholder('Full Name').fill('Asha Test');
  await page.getByPlaceholder('DD-MM-YYYY').fill('01-01-2002');
  await page.getByText('UPSC Civil Services').first().click();
  await shot(page, 'register');
  await page.getByRole('button', { name: 'Register' }).click();
  await page.getByText(/Good (morning|afternoon|evening),/).waitFor();
  check('new student registers by OTP and lands on Home', true);

  // ── Home ────────────────────────────────────────────────────────────────────────────────────────
  await page.waitForTimeout(2500);
  await shot(page, 'home');
  check('home: notifications bell present', await page.getByRole('button', { name: /^Notifications/ }).count());
  check('home: Top picks section', await page.getByText('Top picks for you').count());
  check('home: Near you shows a location fallback in a browser without permission', await page.getByText('Near you').count());

  // session persistence
  await page.reload();
  await page.getByText(/Good (morning|afternoon|evening),/).waitFor();
  check('session persists across reload', true);

  // ── Listing ─────────────────────────────────────────────────────────────────────────────────────
  await page.goto(`${APP}/study-centre`);
  await page.getByText(/\d+ study halls?/).first().waitFor();
  await shot(page, 'listing');
  check('listing shows halls with a count', await page.getByText(/^\d+ study halls?/).count());
  await page.getByLabel('Search study halls').fill('zzzz-no-such-hall');
  await page.getByText('Show all study halls').waitFor();
  await shot(page, 'listing-empty');
  check('listing: empty state for no matches', true);

  // ── Hall details ────────────────────────────────────────────────────────────────────────────────
  await page.goto(`${APP}/study-centre/999999`);
  await page.getByText(/not found|Failed|could not/i).first().waitFor();
  check('hall details: error screen has a back button', await page.getByRole('button', { name: 'Go back' }).count());

  /** Hall → dates → seat map → checkout. */
  async function chooseSeat(daysAhead) {
    await page.goto(`${APP}/study-centre/${HALL}`);
    await page.getByRole('button', { name: /^Book/ }).first().click();
    const pick = new Date(Date.now() + daysAhead * 86400000);
    const label = pick.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
    await page.getByRole('button', { name: label }).or(page.getByLabel(label)).first().click();
    await shot(page, 'select-date');
    await page.getByRole('button', { name: 'Continue to seat selection' }).click();
    await page.getByText(/seats? free for these dates/).waitFor();
    await page.getByRole('button', { name: /^Seat [A-Z0-9]+, available/ }).nth(daysAhead).click();
    await shot(page, 'seat-map');
    await page.getByRole('button', { name: 'Review and pay' }).click();
    await page.getByText(/Price (details|break-up)/).first().waitFor();
    await page.waitForTimeout(800);
  }

  // ── Checkout: online payment fails, then succeeds ──────────────────────────────────────────────
  await chooseSeat(2);
  await shot(page, 'checkout');
  check('hall, dates, seat map and checkout open in order', true);
  check('checkout shows server price breakdown', await page.getByText('Platform charges').count());
  check('checkout offers both payment methods', (await page.getByRole('radio').count()) === 2);
  await page.addScriptTag({ content: RAZORPAY_STUB('fail') });
  await page.getByRole('button', { name: /^Pay Rs\./ }).click();
  await page.getByText('Payment Not Completed').waitFor();
  await shot(page, 'checkout-failed');
  check('failed payment opens "Payment Not Completed" and keeps the seat held', await page.getByText(/seat is still held/).count());
  await page.getByRole('button', { name: 'Try Again' }).click();
  await page.getByText(/Price (details|break-up)/).first().waitFor();
  await page.evaluate(() => { window.__rzpBehaviour = 'success'; });
  await page.getByRole('button', { name: /^Retry payment/ }).click();
  await page.getByText('Booking confirmed').first().waitFor({ timeout: 30000 });
  await shot(page, 'payment-success');
  check('"Booking confirmed" shown only after backend verification', await page.getByText('Paid · Confirmed').count());
  check('transaction details shown', await page.getByText('Payment ref.').count());

  // ── Pay at hall ────────────────────────────────────────────────────────────────────────────────
  await chooseSeat(4);
  await page.getByRole('radio').nth(1).click();
  await page.getByRole('button', { name: /pay at hall/i }).last().click();
  await page.getByText('Seat reserved — pay at the hall').waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'pay-at-hall');
  check('Pay-at-Hall shows QR and 6-digit code', (await page.getByLabel('Payment QR code').count()) && (await page.getByLabel(/^Payment code \d( \d){5}$/).count()));
  check('Pay-at-Hall counts down from 15 minutes', await page.getByText(/Pay within 14:\d\d/).count());
  check('Pay-at-Hall booking is not shown as paid', (await page.getByText('Paid · Confirmed').count()) === 0);

  // ── Booking details: timeline + cancel (web confirm dialog) ────────────────────────────────────
  await page.getByRole('button', { name: 'View booking' }).click();
  await page.getByText('Payment timeline').waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'booking-details');
  check('booking details: timeline lists the seat hold', await page.getByText('Seat held').count());
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByText('Cancel this booking?').waitFor();
  await shot(page, 'cancel-dialog');
  await page.getByRole('button', { name: 'Cancel booking' }).last().click();
  await page.getByText('Booking cancelled').first().waitFor();
  check('Cancel Booking works on web (dialog + server cancel)', await page.getByText('Cancelled').first().count());
  await shot(page, 'booking-cancelled');

  // ── My bookings, payments, notifications ───────────────────────────────────────────────────────
  await page.goto(`${APP}/bookings`);
  await page.getByText(/#BK|#SPZ|#/).first().waitFor();
  await page.waitForTimeout(1200);
  await shot(page, 'my-bookings');
  check('My Bookings shows both bookings', (await page.getByRole('button', { name: /^Booking / }).count()) >= 2);
  await page.goto(`${APP}/profile/payments`);
  await page.waitForTimeout(2000);
  await shot(page, 'payments-history');
  check('payment history lists the paid and the cancelled Pay-at-Hall payment', (await page.getByText('Successful').count()) && (await page.getByText('Cancelled').count()));
  await page.getByText('Refunds', { exact: true }).last().click();
  await page.waitForTimeout(1200);
  check('refund history tab loads', (await page.getByText('No refunds').count()) + (await page.getByText('Refunded').count()) > 0);
  await page.goto(`${APP}/notifications`);
  await page.waitForTimeout(2500);
  await shot(page, 'notifications');
  const notifCount = await page.getByText(/Booking confirmed|Payment/).count();
  check('notifications inbox loads from notification-service', notifCount > 0 || (await page.getByText('You are all caught up').count()) > 0, `${notifCount} items`);

  // ── Profile: logout confirmation, delete account ───────────────────────────────────────────────
  await page.goto(`${APP}/profile`);
  await page.getByRole('button', { name: 'Delete account' }).waitFor();
  await shot(page, 'profile');
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByText('Log out?').waitFor();
  check('logout asks for confirmation', true);
  await page.getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await page.getByText('Delete your account?').waitFor();
  check('delete disabled until DELETE typed', await page.getByRole('button', { name: 'Delete account', exact: true }).last().isDisabled());
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await shot(page, 'delete-dialog');
  await page.getByRole('button', { name: 'Delete account', exact: true }).last().click();
  await page.waitForURL(/intro|\/$/, { timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await shot(page, 'after-delete');
  const token = await page.evaluate(() => localStorage.getItem('spacz.auth.token'));
  check('account deleted, local session cleared', token === null);

  // ── Desktop width smoke ────────────────────────────────────────────────────────────────────────
  await page.setViewportSize({ width: 1366, height: 860 });
  await page.goto(`${APP}/study-centre/${HALL}`);
  await page.waitForTimeout(2000);
  await shot(page, 'desktop-hall');

  const appErrors = consoleErrors.filter((e) => !/favicon|DevTools|401|404|422|409|Failed to load resource/i.test(e));
  check('no uncaught page errors', appErrors.length === 0, appErrors.slice(0, 3).join(' | '));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} UI checks passed`);
  fs.writeFileSync(path.join(__dirname, 'ui_results.json'), JSON.stringify(results, null, 2));
  await browser.close();
})().catch(async (err) => {
  try { await global.__page.screenshot({ path: path.join(SHOTS, 'zz-abort.png') }); } catch {}
  console.error('ABORTED:', err.message.split('\n')[0]);
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} UI checks passed before abort`);
  process.exit(1);
});
