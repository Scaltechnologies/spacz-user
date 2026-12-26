# Local-stack end-to-end tests

These scripts test the User app and backend against the **local** Docker stack only
(`http://localhost:8080` by default). The client refuses anything that is not on localhost. They create throwaway
test students and bookings in the local database.

## Prerequisites

- The `spacz-platform` Docker stack is running, with `OTP_EXPOSE_CODE=true` in its local `.env`.
- Python 3 (standard library only), Node 20+.
- For `e2e_ui.js`: Playwright (it is loaded from `D:/Spacz_Admin/node_modules/playwright`, so change
  that path if needed) and Google Chrome.

## Razorpay mock (online payments without real keys)

`razorpay_mock.py` stands in for the four Razorpay REST calls that studyhall-service makes. It also has a
`/mock/pay` endpoint that simulates the customer paying. Its key and secrets are fake test values.

```sh
python razorpay_mock.py 9010
# point ONLY the local studyhall container at it (same image, no rebuild):
docker compose -p spacz -f docker-compose.yml -f <this folder>/compose.razorpay-mock.yml \
  up -d --no-deps --no-build studyhall-service
```

When you are done, run the same command again without the extra `-f` file. That restores the normal
configuration.

## Scripts

| Script | What it checks |
|---|---|
| `t_payments.py` | Quote, order creation, idempotency, concurrent payment requests, invalid signature, verify, duplicate callback, failed payment and retry, cancel, webhook (bad, valid, duplicate), Pay-at-Hall (QR/code, vendor verify and confirm), concurrent booking of one seat, seat release on cancel, past-date rejection. Needs the mock. |
| `t_coupons_refunds.py` | Seat holds (10 min checkout, 15 min Pay at Hall, online payments released only on the gateway's answer), unfinished payments, coupons (rules, limits, races, reports) and refunds (eligibility, approval, partial/full, gateway pending/refused, retry, webhooks, access rules). Creates its own halls. Needs the mock and `PAYMENT_REFUNDS_ENABLED=true` on studyhall-service. |
| `e2e_coupons_refunds.js` | Browser run of the same features in the User, Partner and Admin web builds. `HALL_JSON` is the output of `python local_setup.py`. |
| `t_delete_account.py` | `DELETE /api/auth/me`: idempotent, vendor refused, anonymous refused, phone number can register again. |
| `e2e_ui.js` | The web app at `localhost:3000` (start it with `EXPO_PUBLIC_API_BASE_URL=http://localhost:8080 npx expo start --web --port 3000`). It covers OTP sign-up, Home, Discovery, Hall details, dates, seat map, checkout (failed then successful online payment), Pay-at-Hall, booking details and cancel, history, notifications, logout and delete account. Needs the mock. Screenshots go to `shots/`. |

The scripts read these from the environment when the defaults do not fit: `SPACZ_BASE`, `RAZORPAY_MOCK`, `SPACZ_DB_CONTAINER`,
`SPACZ_HALL`, `SPACZ_VENDOR_PHONE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `USER_APP`, `PARTNER_APP`, `ADMIN_APP`, `HALL_JSON`.

On web, `e2e_ui.js` replaces `window.Razorpay` with a stub that pays through the mock and returns
correctly signed results. The app's own verification path (backend verify, then poll) is not changed.
The real Razorpay Checkout widget is not covered: that needs real Razorpay **test** keys.
