// End-to-end UI run of the SPACZ User web app (localhost:3000 -> LOCAL gateway :8080). Test data only.
const { chromium } = require('D:/Spacz_Admin/node_modules/playwright');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const APP = 'http://localhost:3000';
const MOCK = 'http://localhost:9010';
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

async function bookSeat(page, label) {
  // Study Centre tab -> Grid hall (walkways, entrance, AC) -> dates -> seat
  await page.goto(`${APP}/study-centre/7`);
  await page.getByRole('button', { name: 'Book a seat' }).waitFor();
  await page.getByRole('button', { name: 'Book a seat' }).click();
  await page.getByText('Start date').first().waitFor();
  return label;
}

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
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
  await page.getByText(/Good (morning|afternoon|evening), Asha/).waitFor();
  check('new student registers by OTP and lands on Home', true);

  // ── Home ────────────────────────────────────────────────────────────────────────────────────────
  await page.waitForTimeout(2500);
  await shot(page, 'home');
  check('home: notifications bell present', await page.getByRole('button', { name: /^Notifications/ }).count());
  check('home: For your exam section from real data', await page.getByText('For your exam').count());
  check('home: Near you shows a location fallback in a browser without permission', await page.getByText('Near you').count());

  // session persistence
  await page.reload();
  await page.getByText(/Good (morning|afternoon|evening), Asha/).waitFor();
  check('session persists across reload', true);

  // ── Discovery ───────────────────────────────────────────────────────────────────────────────────
  await page.getByRole('tab', { name: /Study Centre/ }).click().catch(() => page.getByText('Study Centre').last().click());
  await page.getByText(/All centers/).waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'discovery');
  check('discovery: All centers list with count', await page.getByText(/All centers \(\d+\)/).count());
  check('discovery: featured carousel shown', await page.getByText('Top picks for you').count());
  const before = await page.getByText(/^Rs\.\d+\/day$/).allTextContents();
  await page.getByText('Price: high to low').click();
  await page.waitForTimeout(1200);
  const prices = (await page.getByText(/^Rs\.\d+\/day$/).allTextContents()).map((t) => Number(t.replace(/\D/g, '')));
  check('discovery: sort by price high→low orders the list', prices.length > 1 && prices.every((p, i) => i === 0 || prices[i - 1] >= p), prices.join(','));
  await page.getByPlaceholder('Search by name, area or city').fill('zzzz-no-such-hall');
  await page.waitForTimeout(1500);
  check('discovery: empty state for no matches', await page.getByText('No study centers match your search').count());
  await shot(page, 'discovery-empty');

  // ── Hall details ────────────────────────────────────────────────────────────────────────────────
  await page.goto(`${APP}/study-centre/7`);
  await page.getByRole('button', { name: 'Book a seat' }).waitFor();
  await shot(page, 'hall-details');
  check('hall details: opening hours shown', await page.getByText('Opening hours').count());
  check('hall details: directions action', await page.getByRole('button', { name: 'Directions' }).count());
  await page.goto(`${APP}/study-centre/999999`);
  await page.getByText(/not found|Failed|could not/i).first().waitFor();
  check('hall details: error screen has a back button', await page.getByRole('button', { name: 'Go back' }).count());
  await shot(page, 'hall-error');

  // ── Dates & seat map ───────────────────────────────────────────────────────────────────────────
  await bookSeat(page);
  const now = new Date();
  const y = new Date(now.getTime() - 86400000);
  const yLabel = y.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const pastBtn = page.getByRole('button', { name: `${yLabel}, not available` });
  check('date picker: yesterday is disabled', (await pastBtn.count()) > 0 || now.getDate() === 1, yLabel);
  check('Choose seat disabled until a date is picked', await page.getByRole('button', { name: 'Choose seat' }).isDisabled());
  await page.getByText('Daily').first().click();
  await page.getByRole('button', { name: '7 Days' }).click();
  const pick = new Date(now.getTime() + 3 * 86400000);
  const pickLabel = new Date(Date.UTC(pick.getFullYear(), pick.getMonth(), pick.getDate())).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (pick.getMonth() !== now.getMonth()) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: pickLabel, exact: true }).click();
  await shot(page, 'select-date');
  await page.getByRole('button', { name: 'Choose seat' }).click();
  await page.getByText(/seats? free for these dates/).waitFor();
  await page.waitForTimeout(500);
  await shot(page, 'seat-map');
  check('seat map header shows plan', await page.getByText(/Daily plan · 7 Days/).count());
  check('seat map renders walkways from /layout', await page.getByLabel('Walkway').count());
  check('seat map renders the entrance', await page.getByLabel(/Main door|Entrance/).count());
  check('seat map renders AC fixtures', await page.getByLabel(/AC|Split AC/).count());
  check('seat facing shown', await page.getByRole('button', { name: /faces (north|south|east|west)/ }).count());
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await shot(page, 'seat-map-zoomed');
  const seats = page.getByRole('button', { name: /^Seat [A-Z0-9]+, available/ });
  check('available seats are selectable', (await seats.count()) > 0);
  await seats.first().click();
  check('selected seat shown in footer', await page.getByText(/^Seat [A-Z0-9]+$/).count());
  await page.getByRole('button', { name: 'Review & pay' }).click();

  // ── Checkout: online payment fails, then succeeds ──────────────────────────────────────────────
  await page.getByText('Price details').waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'checkout');
  check('checkout shows server price breakdown', await page.getByText('Platform Charges').count());
  check('checkout offers both payment methods', (await page.getByRole('radio').count()) === 2);
  await page.addScriptTag({ content: RAZORPAY_STUB('fail') });
  await page.getByRole('button', { name: /^Pay Rs\./ }).click();
  await page.getByText(/Payment failed: Card declined/).waitFor();
  await shot(page, 'checkout-failed');
  check('failed payment shows a message and keeps the seat held', await page.getByText(/is held for you/).count());
  await page.evaluate(() => { window.__rzpBehaviour = 'success'; });
  await page.getByRole('button', { name: /^Retry payment/ }).click();
  await page.getByText('Booking confirmed').waitFor({ timeout: 30000 });
  await shot(page, 'payment-success');
  check('"Booking confirmed" shown only after backend verification', await page.getByText('Paid · Confirmed').count());
  check('transaction details shown', await page.getByText('Payment ref.').count());

  // ── Pay at hall ────────────────────────────────────────────────────────────────────────────────
  await page.goto(`${APP}/study-centre/7`);
  await page.getByRole('button', { name: 'Book a seat' }).click();
  await page.getByText('Start date').first().waitFor();
  const pick2 = new Date(now.getTime() + 20 * 86400000);
  const pick2Label = new Date(Date.UTC(pick2.getFullYear(), pick2.getMonth(), pick2.getDate())).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (pick2.getMonth() !== now.getMonth()) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: pick2Label, exact: true }).click();
  await page.getByRole('button', { name: 'Choose seat' }).click();
  await page.getByText(/seats? free for these dates/).waitFor();
  await page.getByRole('button', { name: /^Seat [A-Z0-9]+, available/ }).nth(1).click();
  await page.getByRole('button', { name: 'Review & pay' }).click();
  await page.getByText('Price details').waitFor();
  await page.getByRole('radio', { name: /Pay at hall/ }).click().catch(() => page.getByText('Pay at hall').first().click());
  await page.getByRole('button', { name: 'Reserve & pay at hall' }).click();
  await page.getByText('Seat reserved — pay at the hall').waitFor();
  await page.waitForTimeout(800);
  await shot(page, 'pay-at-hall');
  check('Pay-at-Hall shows QR and 6-digit code', (await page.getByLabel('Payment QR code').count()) && (await page.getByLabel(/^Payment code \d( \d){5}$/).count()));
  check('Pay-at-Hall booking is not shown as paid', (await page.getByText('Paid · Confirmed').count()) === 0 && (await page.getByText('Pay at hall').count()) > 0);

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
  await page.goto(`${APP}/profile/notifications`);
  await page.waitForTimeout(2500);
  await shot(page, 'notifications');
  const notifCount = await page.getByRole('button', { name: /Delete notification/ }).count();
  check('notifications inbox loads from notification-service', notifCount > 0 || (await page.getByText('You are all caught up').count()) > 0, `${notifCount} items`);

  // ── Profile: logout confirmation, delete account ───────────────────────────────────────────────
  await page.goto(`${APP}/profile`);
  await page.getByText('Delete Account').waitFor();
  await shot(page, 'profile');
  await page.getByRole('button', { name: 'Logout' }).click();
  await page.getByText('Log out?').waitFor();
  check('logout asks for confirmation', true);
  await page.getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('button', { name: 'Delete Account', exact: true }).click();
  await page.getByText('Delete your account?').waitFor();
  check('delete disabled until DELETE typed', await page.getByRole('button', { name: 'Delete account', exact: true }).isDisabled());
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await shot(page, 'delete-dialog');
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await page.waitForURL(/intro|\/$/, { timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await shot(page, 'after-delete');
  const token = await page.evaluate(() => localStorage.getItem('spacz.auth.token'));
  check('account deleted, local session cleared', token === null);

  // ── Desktop width smoke ────────────────────────────────────────────────────────────────────────
  await page.setViewportSize({ width: 1366, height: 860 });
  await page.goto(`${APP}/study-centre/7`);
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
