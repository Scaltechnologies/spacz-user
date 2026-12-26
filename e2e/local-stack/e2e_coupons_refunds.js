// Browser run of coupons, the "Payment Not Completed" screen and refunds in all three web builds (LOCAL stack only).
// Env: SPACZ_BASE, RAZORPAY_MOCK, USER_APP, PARTNER_APP, ADMIN_APP, ADMIN_EMAIL, ADMIN_PASSWORD, HALL_JSON (python local_setup.py > file)
const { chromium } = require('D:/Spacz_Admin/node_modules/playwright');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = (name, fallback) => process.env[name] || fallback;
const API = env('SPACZ_BASE', 'http://localhost:8080');
const MOCK = env('RAZORPAY_MOCK', 'http://localhost:9010');
const USER = env('USER_APP', 'http://localhost:3000');
const PARTNER = env('PARTNER_APP', 'http://localhost:3001');
const ADMIN = env('ADMIN_APP', 'http://localhost:5173');
for (const url of [API, MOCK, USER, PARTNER, ADMIN]) if (!url.startsWith('http://localhost:')) throw new Error('local only');
const hall = JSON.parse(fs.readFileSync(env('HALL_JSON', 'hall.json'), 'utf8'));
const SHOTS = path.join(__dirname, 'shots', 'coupons-refunds'); // git-ignored output
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { ok ? passed++ : failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? `  [${detail}]` : ''}`); };
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
const sees = (page, text, timeout = 15000) => page.getByText(text).filter({ visible: true }).first().waitFor({ timeout }).then(() => true, () => false);

async function api(method, url, body, token, headers = {}) {
  const res = await fetch(API + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body && JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const sql = (q) => execFileSync('docker', ['exec', env('SPACZ_DB_CONTAINER', 'spacz-postgres-1'), 'psql', '-U', 'postgres', '-d', 'spacz_studyhall', '-tAc', q], { encoding: 'utf8' }).trim();
async function mockPay(orderId, status) {
  const res = await fetch(`${MOCK}/mock/pay`, { method: 'POST', body: JSON.stringify({ order_id: orderId, status }), headers: { 'Content-Type': 'application/json' } });
  const { payment_id } = await res.json();
  return { razorpay_order_id: orderId, razorpay_payment_id: payment_id, razorpay_signature: crypto.createHmac('sha256', 'local-mock-key-secret-not-real').update(`${orderId}|${payment_id}`).digest('hex') };
}
/** Stands in for the Razorpay window; what it does is chosen with window.name-like storage so it survives navigation. */
const STUB = () => {
  window.Razorpay = class {
    constructor(o) { this.o = o; this.h = {}; }
    on(e, f) { this.h[e] = f; }
    async open() {
      const b = sessionStorage.getItem('rzp') || 'dismiss';
      if (b === 'success') return this.o.handler(await window.mockPay(this.o.order_id, 'captured'));
      if (b === 'badsig') return this.o.handler({ razorpay_order_id: this.o.order_id, razorpay_payment_id: 'pay_forged', razorpay_signature: '0'.repeat(64) });
      if (b === 'pending') return this.o.handler(await window.mockPay(this.o.order_id, 'created'));
      if (b === 'fail') { await window.mockPay(this.o.order_id, 'failed'); this.h['payment.failed']?.({ error: { description: 'Card declined (test)' } }); }
      this.o.modal.ondismiss();
    }
    close() {}
  };
};

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
async function newStudent(firstName) {
  const phone = '8' + String(crypto.randomInt(1e9)).padStart(9, '0');
  const { devCode } = await api('POST', '/api/auth/otp/request', { phone });
  return api('POST', '/api/auth/otp/verify', { phone, code: devCode, role: 'USER', firstName, lastName: 'Test' });
}
let seat = crypto.randomInt(20);
async function hold(token, offset) {
  for (;;) {
    try { return await api('POST', '/api/bookings', { studyHallId: hall.id, seatId: hall.seats[seat++ % hall.seats.length], plan: 'DAILY', startDate: day(offset), endDate: day(offset + 1) }, token); }
    catch (e) { if (!/SEAT_UNAVAILABLE/.test(e.message)) throw e; }
  }
}
const errors = [];
const watch = (page, name) => page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));

(async () => {
  const adminToken = (await api('POST', '/api/auth/login', { email: env('ADMIN_EMAIL'), password: env('ADMIN_PASSWORD') })).accessToken;
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' /* never leaves this computer */, '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests', '--disable-gpu', '--in-process-gpu', '--disable-extensions', '--renderer-process-limit=1'] });
  const code = 'WEB' + Date.now().toString(36).toUpperCase();
  const guard = async (name, fn, page) => { try { await fn(); } catch (e) { check(`${name} finished`, false, e.message.split('\n').slice(0, 2).join(' ')); await shot(page, `zz-${name}`).catch(() => {}); } };

  // ── Admin: create the coupon in the website ─────────────────────────────────────────────────────
  const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  // One page at a time: each context keeps its login, so a page can be closed and reopened.
  const open = async (context, name) => { const p = await context.newPage(); p.setDefaultTimeout(20000); watch(p, name); return p; };
  let admin = await open(adminCtx, 'admin');
  await guard('admin-coupon', async () => {
    await admin.goto(`${ADMIN}/login`);
    await admin.getByLabel(/email or phone/i).fill(env('ADMIN_EMAIL'));
    await admin.getByLabel(/^password$/i).fill(env('ADMIN_PASSWORD'));
    await admin.getByRole('button', { name: /sign in/i }).click();
    await admin.waitForURL(/dashboard/);
    await admin.getByRole('link', { name: 'Coupons' }).click();
    await admin.getByRole('button', { name: /(new|create) coupon/i }).first().click();
    await admin.getByLabel(/^code/i).fill(code);
    await admin.getByLabel(/^title/i).fill('Browser test 10%');
    await shot(admin, 'admin-coupon-form');
    await admin.getByLabel(/^(discount|value|percentage|percent)/i).last().fill('10');
    await admin.getByRole('button', { name: /^(create|save)/i }).last().click();
    check('admin creates a coupon in the website', await sees(admin, code));
    await shot(admin, 'admin-coupons');
  }, admin);
  if (!(await api('GET', `/api/admin/coupons?q=${code}`, null, adminToken)).content.length) {
    await api('POST', '/api/admin/coupons', { code, title: 'Browser test 10%', discountType: 'PERCENTAGE', discountValue: 10, startsAt: new Date(Date.now() - 6e4).toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString(), active: true }, adminToken);
  }

  await admin.close();

  // ── User app ────────────────────────────────────────────────────────────────────────────────────
  const student = await newStudent('Asha');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.exposeFunction('mockPay', mockPay);
  await ctx.addInitScript(STUB);
  let page = await open(ctx, 'user');
  const behave = (b) => page.evaluate((v) => sessionStorage.setItem('rzp', v), b);
  let booking;
  await guard('user-checkout', async () => {
    await page.goto(`${USER}/intro`);
    await page.waitForTimeout(1500);
    await shot(page, 'user-intro');
    await page.evaluate(([a, r]) => { localStorage.setItem('spacz.auth.token', a); localStorage.setItem('spacz.auth.refreshToken', r); }, [student.accessToken, student.refreshToken]);
    booking = await hold(student.accessToken, 4);
    await page.goto(`${USER}/study-centre/checkout?bookingId=${booking.id}`);
    await page.getByLabel('Coupon code').fill('NOPE123');
    await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
    check('unknown coupon: a clear message', await sees(page, /isn.t valid|not valid|doesn.t exist|invalid|not found/i));
    await shot(page, 'user-coupon-invalid');
    check('available coupons can be opened', await page.getByText(/View \d+ available coupon/).click().then(() => sees(page, code), () => false));
    await shot(page, 'user-coupon-list');
    await page.getByLabel('Coupon code').fill(code);
    await page.getByRole('button', { name: 'Apply coupon', exact: true }).click();
    const net = Number(booking.totalPrice) - 100; // 10% of 2 x 500
    check('discount and new total appear at once', (await sees(page, new RegExp(`^Coupon.*${code}|${code}`))) && (await page.getByRole('button', { name: new RegExp(`^Pay .*${net}|^Pay .*${net.toLocaleString('en-IN')}`) }).waitFor().then(() => true, () => false)), String(net));
    await shot(page, 'user-coupon-applied');

    const pay = () => page.getByRole('button', { name: /^(Pay|Retry payment)/ }).first().click();
    await behave('dismiss'); await pay();
    check('closing the gateway opens "Payment Not Completed"', await sees(page, 'Payment Not Completed'));
    check('  with the exact text', await sees(page, 'Your payment was not completed. No successful payment has been recorded.'));
    check('  booking ID, amount and method', (await sees(page, booking.bookingReference)) && (await sees(page, 'Payment method')));
    check('  status: cancelled', await sees(page, 'Payment cancelled'));
    await shot(page, 'user-not-completed-cancelled');
    await page.getByRole('button', { name: 'Try Again' }).click();
    await page.getByText(/Price (details|break-up)/).first().waitFor();
    await behave('fail'); await pay();
    check('declined payment: status failed', await sees(page, 'Payment failed'));
    await shot(page, 'user-not-completed-failed');
    await page.getByRole('button', { name: 'Try Again' }).click();
    await page.getByText(/Price (details|break-up)/).first().waitFor();
    await behave('badsig'); await pay();
    check('forged result: verification failed, not paid', await sees(page, 'Verification failed'));
    check('  the server has no confirmed booking', (await api('GET', `/api/bookings/${booking.id}`, null, student.accessToken)).status === 'PENDING');
    await page.getByRole('button', { name: 'My Bookings' }).click();
    check('  My Bookings opens', await page.waitForURL(/\/bookings/).then(() => true, () => false));
    await page.goto(`${USER}/study-centre/checkout?bookingId=${booking.id}`);
    await page.getByText(/Price (details|break-up)/).first().waitFor();
    await behave('success'); await pay();
    check('Try Again can still succeed: Booking confirmed', await sees(page, 'Booking confirmed', 30000));
    await shot(page, 'user-confirmed');

    // Declined, then another method of the same window is still running when the hold time ends.
    const late = await hold(student.accessToken, 14);
    await page.goto(`${USER}/study-centre/checkout?bookingId=${late.id}`);
    await page.getByText(/Price (details|break-up)/).first().waitFor();
    await behave('fail'); await pay();
    check('declined: the seat is still held', await sees(page, /seat is still held/));
    const order = sql(`select a.gateway_order_id from payment_attempts a join payments p on p.id = a.payment_id where p.booking_id = ${late.id} order by a.id desc limit 1`);
    await new Promise((r) => setTimeout(r, 1200));
    await mockPay(order, 'created');
    sql(`update bookings set hold_expires_at = now() - interval '1 second' where id = ${late.id}`);
    await page.reload();
    check('hold over, bank still working: the app says it is checking, not that the seat is gone', await sees(page, /checking with the bank before your seat is released/i));
    await shot(page, 'user-not-completed-checking');
    await mockPay(order, 'captured');
    check('the money arrives: the same page changes to Booking confirmed', await sees(page, 'Booking confirmed', 40000));

    const waiting = await hold(student.accessToken, 10);
    await page.goto(`${USER}/study-centre/checkout?bookingId=${waiting.id}`);
    await page.getByText(/Price (details|break-up)/).first().waitFor();
    await behave('pending'); await pay();
    check('bank still working on it: "Confirming your payment", neither paid nor failed', (await sees(page, 'Confirming your payment…')) && (await page.getByText('Payment Not Completed').count()) === 0);
  }, page);

  await guard('user-refund', async () => {
    await page.goto(`${USER}/bookings/${booking.id}`);
    await page.getByText('Payment timeline').first().waitFor();
    check('confirmed booking: no refund offer', (await page.getByText('Request a refund').count()) === 0);
    check('booking shows the coupon', await sees(page, new RegExp(code)));
    await page.getByRole('button', { name: 'Cancel booking' }).first().click();
    check('cancel dialog says a refund is separate', await sees(page, /does not refund your payment by itself/));
    await shot(page, 'user-cancel-dialog');
    await page.getByRole('button', { name: 'Cancel booking' }).last().click();
    await page.getByRole('button', { name: 'Request a refund' }).click();
    await page.getByLabel('Refund reason').fill('Moving to another city');
    await shot(page, 'user-refund-dialog');
    await page.getByRole('button', { name: 'Send request' }).click();
    check('after asking: Refund Requested', await sees(page, /Refund requested/i));
    await page.waitForTimeout(400); await shot(page, 'user-booking-refund');
    await page.getByRole('button', { name: 'View refund details' }).click();
    check('refund details with history', await sees(page, 'Refund history'));
    await shot(page, 'user-refund-details');
  }, page);

  // ── Admin approves it in the website ────────────────────────────────────────────────────────────
  await page.close();
  admin = await open(adminCtx, 'admin');
  await guard('admin-refund', async () => {
    await admin.goto(`${ADMIN}/dashboard`);
    await admin.getByRole('link', { name: 'Refunds' }).click();
    await admin.getByText(booking.bookingReference).first().click();
    await admin.getByRole('dialog').waitFor();
    await shot(admin, 'admin-refund-drawer');
    await admin.getByRole('button', { name: /approve/i }).first().click();
    await admin.getByLabel(/amount/i).last().fill('250');
    await shot(admin, 'admin-refund-approve');
    await admin.getByRole('button', { name: /approve/i }).last().click();
    let status; for (let i = 0; i < 40 && status !== 'SUCCESSFUL'; i++) { await admin.waitForTimeout(500); status = (await api('GET', `/api/admin/refunds?bookingId=${booking.id}`, null, adminToken)).content[0].status; }
    check('admin approves 250 in the website, the refund goes through', status === 'SUCCESSFUL', status);
    await admin.goto(`${ADMIN}/refunds`); await admin.getByText(booking.bookingReference).first().waitFor(); await shot(admin, 'admin-refunds');
  }, admin);
  await adminCtx.close();
  page = await open(ctx, 'user');
  await guard('user-refund-list', async () => {
    await page.goto(`${USER}/profile/payments?tab=Refunds`);
    check('Payments & refunds lists it as successful', (await sees(page, /Refund successful/i)) && (await sees(page, booking.bookingReference)));
    await shot(page, 'user-refund-list');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.getByText(booking.bookingReference).first().click();
    check('refund details: 250 returned', await sees(page, /250/));
    await page.waitForTimeout(500); await shot(page, 'user-refund-details-dark');
  }, page);

  // ── Partner app ─────────────────────────────────────────────────────────────────────────────────
  await ctx.close();
  const vendor = hall;
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await pctx.addInitScript(([a, r]) => { if (sessionStorage.getItem('spacz.partner.access')) return; sessionStorage.setItem('spacz.partner.access', a); sessionStorage.setItem('spacz.partner.refresh', r); }, [vendor.token, vendor.refreshToken]);
  const partner = await open(pctx, 'partner');
  await guard('partner', async () => {
    await partner.goto(PARTNER);
    const more = () => partner.getByRole('tab', { name: /More/ }).or(partner.getByRole('button', { name: /More/ })).or(partner.getByText('More', { exact: true })).first().click();
    const back = () => partner.getByLabel('Back').filter({ visible: true }).last().click();
    await more();
    await partner.getByText('Discount codes used at your halls').click();
    check('partner sees the coupon', await sees(partner, code));
    await shot(partner, 'partner-coupons');
    await partner.getByText(code).filter({ visible: true }).first().click();
    check('coupon details list the booking that used it', await sees(partner, new RegExp(booking.bookingReference)));
    await shot(partner, 'partner-coupon-details');
    await partner.getByText(new RegExp(booking.bookingReference)).filter({ visible: true }).first().click();
    check('booking shows coupon, refund and "Partly refunded"', (await sees(partner, `Coupon (${code})`)) && (await sees(partner, 'Partly refunded')) && (await sees(partner, 'Refund successful')));
    check('the coupon discount is listed once', (await partner.getByText(/^− ₹100$/).filter({ visible: true }).count()) === 1);
    await partner.getByText('Refund successful').first().scrollIntoViewIfNeeded(); await shot(partner, 'partner-booking');
    await back(); await back(); await back();
    await partner.getByText('Requests and their status').click();
    await partner.getByText(new RegExp(booking.bookingReference)).filter({ visible: true }).first().click();
    check('refund details, read only', (await sees(partner, 'Reason given')) && (await partner.getByRole('button', { name: /approve|reject/i }).count()) === 0);
    await shot(partner, 'partner-refund-details');
  }, partner);

  check('no uncaught page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(`\n${passed}/${passed + failed} browser checks passed`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ABORTED', e.message); process.exit(1); });
