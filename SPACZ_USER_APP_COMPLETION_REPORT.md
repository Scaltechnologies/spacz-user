# SPACZ User App: Completion Report

| | |
|---|---|
| Date | 25 November 2026 |
| Scope | SPACZ User app (`D:\spacz-user`, Expo SDK 58 / React Native 0.88 / web) and the backend changes it needed (`IdeaProjects\Spacz_backend\spacz-platform`) |
| Test environment | The **local** Docker stack only (PostgreSQL + gateway, auth, user, studyhall, admin and notification services on `localhost`). No request was sent to `https://api.spacz.in`. No real payment, SMS or push was made. |
| Admin / Partner apps | **Not modified.** |
| Commits | **None.** All changes are uncommitted in both repositories, ready for review. |

---

## A. Executive summary

**Starting point.** Students could find a hall and hold a seat, but they **could not pay**. "Pay Now" called the admin-only `POST /api/bookings/{id}/confirm` and got a 403, and the app never used `/api/payments/**`. Every booking expired after 15 minutes. The confirmation screen also said "Booking Successful" as soon as a seat was held. The seat map used the plain `/seats` grid, so walkways, entrances, AC units, floors and seat facing were lost. The notifications screen showed an activity log, not the real inbox. Cancel Booking did nothing on web. There was no way to delete an account.

**What was done.**
- **Payments rebuilt end to end on the existing backend payment service.** The app now uses the server quote, a new Checkout screen, Razorpay (WebView in Expo Go, `checkout.js` on web), verification on the server, retry, cancel, the hold countdown, and Pay-at-Hall with QR and 6-digit code. A booking is shown as successful **only** when the server reports it CONFIRMED. The admin-only confirm call has been removed from the app.
- **The real `/layout` seat map**: floors, blocks, walkways, entrances, AC fixtures, seat facing, zoom, and five seat states.
- **Redesigned screens**: Home, Discovery, Hall details, Date and plan selection, Booking details (with photo and payment timeline), My Bookings, Payment and refund history, Notifications inbox with unread badge, and Profile (logout confirmation and Delete Account).
- **Backend**: a new account-deletion API (auth-service plus user-service), and a gateway CORS fix without which browsers could not create payments.

**Critical bugs fixed:** the student "Pay Now" call to an admin-only endpoint; "Booking Successful" shown before payment; web payments blocked by CORS; Cancel Booking not working on web; a wrong OTP reported as "session expired".

**Verification (all against the local stack):**

| Check | Result |
|---|---|
| TypeScript | 0 errors |
| ESLint | 0 problems |
| Android and iOS bundles | Both build |
| Backend tests | 55/55 passed (8 new) |
| API lifecycle checks (with a Razorpay mock) | 37/37 passed |
| Web UI end-to-end checks in real Chrome | 39/39 passed |
| 15-minute hold expiry and seat release | Observed live |

**Overall completion:** about **80% of the requested scope** is implemented and verified locally. The remaining 20% is listed honestly in sections D, E and G. Most of it needs things outside the code: Razorpay test keys, a device run, FCM setup, legal text, a refund policy decision, and backend deployment.

**Current status: not ready for production yet.** The code is ready for review and staging. See section L.

---

## B. Completed frontend work

Every item below was implemented, type-checked and linted. Where it says "UI e2e", it was also driven in Chrome at phone size (390×844) against the local backend.

| Feature | What changed | Main files | Test performed | Result |
|---|---|---|---|---|
| **Server quote instead of local prices** | `POST /api/bookings/quote` gives the price before anything is held. The local `estimateQuote` was removed. | `services/booking.service.ts`, `hooks/useCheckout.ts` | API: quote total equals booking total. UI: Checkout shows the server breakdown. | Pass |
| **Checkout screen** | New screen: order summary, price breakdown (base, offer discount, platform charges, taxes), payment methods filtered by `GET /api/payments/mode`, hold countdown, Pay, Retry, Cancel booking, expired-hold state, clear error wording per backend error code. | `app/study-centre/checkout.tsx`, `hooks/useCheckout.ts` | UI e2e | Pass |
| **Razorpay** | `RazorpayCheckout.tsx` (native: official `checkout.js` in a WebView, works in Expo Go; UPI/bank links open in their apps) and `.web.tsx` (script overlay). Only the **public** key id reaches the device. Results go to `POST /api/payments/{id}/verify`. Dismissal calls `/cancel`, which checks the gateway first. Idempotency-Key is sent per attempt and reused only if a request got no answer. | `components/payment/*`, `services/payment.service.ts` | API with mock: order, verify, invalid signature, retry. UI: failed attempt, then retry, then confirmed. | Pass with the mock. **Real Razorpay widget not tested** (no test keys). |
| **Pay-at-Hall** | Reserve, then QR and 6-digit code shown and kept on the device (they are returned only once). The booking stays "Pay at hall", not "Paid", until the hall confirms. Countdown to the payment deadline. | `components/payment/PayAtHallPass.tsx`, `app/study-centre/confirmation.tsx` | API: vendor verify and confirm, then CONFIRMED. UI: QR and code shown, not marked paid. | Pass |
| **Payment result screen** | Replaces the old confirmation. It polls the server (3 s online, 15 s Pay-at-Hall) and shows Confirmed, Processing, Pay at hall, Not completed (with Retry), or Expired/Cancelled (with refund note). Shows transaction details. | `app/study-centre/confirmation.tsx`, `hooks/usePaymentOutcome.ts` | UI e2e | Pass |
| **Dates and flexible plans** | Calendar with past days disabled, plus the 90-day limit from the backend. Daily (1/7/15/30 days, or 1–60 with a stepper) or Monthly (1–12, only when the hall has a monthly price). The selected range is highlighted. | `app/study-centre/select-date.tsx`, `components/booking/CalendarPicker.tsx`, `PlanPicker.tsx` | UI: yesterday disabled, Continue blocked without a date. API: past date rejected (`INVALID_DATE_RANGE`). | Pass |
| **Real `/layout` seat map** | Floors as tabs, blocks, every cell type (walkway, entrance or exit with its direction, table, pillar, stairs, lift, restroom, reception), AC fixtures on edges or centre, seat facing arrows, zoom, refresh, free-seat count. Header shows dates and plan. A selected seat that gets taken is cleared. | `app/study-centre/seat-map.tsx`, `components/booking/SeatMap.tsx`, `Seat.tsx`, `SeatLegend.tsx`, `services/studyCentre.service.ts` | UI: walkways, entrance, AC, facing and partner-blocked seat all rendered from live data. | Pass |
| **Seat states** | Available, Selected, Booked/on hold, Blocked (partner `RESERVED`), Unavailable (maintenance/inactive). Only Available can be tapped. | `types/booking.ts`, `Seat.tsx` | UI and API | Pass (Held and Booked are one state; see G-4) |
| **Home redesign** | Greeting, exam line, notification bell with unread count, search, active-booking card (pay-now countdown or current seat), Near you (location, 10 km), For your exam (from the student's exams), Offers (shown only when `/api/offers` has some), skeletons, empty and error states, pull to refresh. | `app/(tabs)/home.tsx`, `components/home/ActiveBookingCard.tsx` | UI e2e | Pass |
| **Discovery** | Search with clear button, Near me and city chips (`/api/studyhalls/locations`), exam chips, sort (Recommended, Nearest, Price ↑/↓), top 5 featured carousel, full All centres list with paging and a count, accurate distance (server value or great-circle from the device), skeletons, empty state with reset. | `app/(tabs)/study-centre.tsx`, `hooks/useStudyCentres.ts`, `StudyCentreCard.tsx` | UI: list, count, featured, sort order, empty state | Pass (all local halls cost the same, so the sort check is weak) |
| **Hall details** | Swipeable gallery with dots and counter, free seats today, Directions (Google/Apple Maps using coordinates or address), Call and Email, prices, exams, amenities, opening hours with today highlighted, about, rules, contact, sticky Book bar, back button on error screens. | `app/study-centre/[id].tsx`, `components/study-centre/ImageGallery.tsx` | UI e2e | Pass |
| **Booking details** | Real hall photo, payment state, hold countdown, Complete payment, Pay-at-Hall pass, price breakdown, payment timeline (status changes, every payment attempt, payments and refunds from `/api/bookings/{id}/history`), Cancel with a reason. The cancel dialog warns that a paid booking is not refunded automatically. | `app/bookings/[id].tsx`, `components/booking/PaymentTimeline.tsx` | UI e2e | Pass |
| **Cancel Booking on web** | `Alert.alert` shows no buttons on web. It is replaced by `ConfirmDialog` everywhere. Any open payment is closed before the booking is cancelled. | `components/ui/ConfirmDialog.tsx` | UI: dialog, server cancel, status Cancelled | Pass |
| **My Bookings** | Hall photos, plan, amount, pay-now cue, pull to refresh, skeletons, empty state with call to action. | `app/bookings/index.tsx`, `BookingCard.tsx` | UI e2e | Pass |
| **Payment and refund history** | New screen with two tabs: every payment attempt of any status (`/api/payments/history`), and refunds (`/api/payments/transactions?type=REFUND`) with bank reference. Paged. | `app/profile/payments.tsx` | UI e2e | Pass (no refund existed to display) |
| **Notifications inbox** | Real notification-service inbox: unread styling, tap marks read and opens the booking, mark all read, delete, paging, unread count shared with the bell and Profile. | `app/profile/notifications.tsx`, `hooks/useNotifications.ts`, `store/notificationStore.ts` | UI: 9 real notifications loaded | Pass |
| **Profile** | Payments and refunds entry, notifications badge, Terms and Privacy links, logout confirmation, Delete Account (lists active bookings, requires typing DELETE, then signs out). | `app/(tabs)/profile.tsx` | UI e2e, including a real deletion | Pass |
| **Design system** | Tinted badges, skeletons, consistent cards and spacing, accessibility roles and labels on buttons, seats, tabs and radios. SPACZ blue and Montserrat kept. | `components/ui/*` | Visual review of screenshots | Done |

---

## C. Completed backend work

| API | Method and endpoint | Files | Database | Security | Tests |
|---|---|---|---|---|---|
| **Delete my account** (new) | `DELETE /api/auth/me` (auth-service) | `AuthController`, `AuthService`, `AuthServiceImpl`, `client/UserServiceClient` | None. The account becomes `DISABLED`. Phone and password are cleared. The email is replaced with a unique `deleted-{id}@deleted.spacz.invalid` tombstone, because an existing check needs an email or a phone. | Students only (403 `ACCOUNT_DELETION_NOT_SUPPORTED` for vendors and admins). Authentication is required at the gateway. All refresh tokens are revoked. Audit event `ACCOUNT_DELETED`. Idempotent. Personal data is erased **first**: if user-service is down, nothing changes. | 4 new unit tests. Live: 204, refresh revoked (401), repeat call 204, vendor 403, anonymous 401, same phone registers as a new account. |
| **Erase profile data** (new, internal) | `DELETE /internal/users/{userId}` (user-service, internal API key) | `InternalUserController`, `service/AccountErasureService(Impl)` | Removes identity documents (rows, then files after commit) and exam choices. Replaces name, email, phone, birth date, city and other fields with placeholders. Keeps the row so bookings and payments stay consistent. | Internal only; the gateway denies `/internal/**`. | 3 new unit tests. Live: profile shows "Deleted User" with no email or phone. |
| **CORS for payments** (fix) | Gateway preflight now allows `Idempotency-Key` | `gateway/config/CorsConfig.java` | — | Allowed origins are unchanged. | 1 new regression test. Live preflight now lists `idempotency-key`. |

**Already in the backend and now used by the app (no change needed):** quote, payments (create, verify, cancel, retry, mode, by booking, history), transactions, booking history, webhook with HMAC and de-duplication, Pay-at-Hall, `/layout`, `/locations`, hall images, coordinates, operating hours and contact, notification inbox, unread count, read and delete, and server-side date validation.

**Backend test totals:** auth-service 29/29, user-service 10/10, gateway 16/16, all passed (`mvnw test`). studyhall-service was not changed and its suite was not run. Its payment flows were checked live instead (section H).

---

## D. Pending frontend work

| Item | Why it is pending | What is needed | Blocks production? |
|---|---|---|---|
| Razorpay Checkout on a real device | No Razorpay **test** keys were available, so the real widget could not be opened. All other payment logic was verified with a mock. | An admin saves Razorpay test keys locally or on staging. Then pay with a test card or UPI in Expo Go on Android and iOS. | **Yes** |
| Run on a physical phone | No device or emulator was available. Android and iOS bundles build and all dependencies are in Expo Go. | Open in Expo Go and walk through the main flows. | **Yes** (QA step) |
| Push notifications (device token) | The backend accepts **FCM** tokens. Expo Go cannot produce FCM tokens, and the app has no Firebase config. | A development build with expo-notifications and Firebase, then call `POST /api/notifications/devices`. | No (the in-app inbox works) |
| Privacy Policy and Terms content | The links work, but the text is still the old placeholder. Legal text must come from the business. | Approved legal text, versioned and dated. Add consent at registration. | **Yes** (store and legal requirement) |
| Map preview inside Hall details | Directions open the maps app. There is no embedded map, to avoid a native maps dependency. | Optional: a static map image. | No |
| Separate "Held" and "Booked" seat colours | The API returns only "not available" for both (see G-4). | A backend field first. | No |

## E. Pending backend work

| Item | Why it is pending | What is needed | Blocks production? |
|---|---|---|---|
| **Deploy the backend changes** | Changes are local and uncommitted. Production may not have the deletion API or the CORS fix. Production payment readiness (keys, mode) is unknown. | Review, commit, deploy auth-service, user-service and gateway-service. | **Yes** |
| **Refund when a paid booking is cancelled** | `POST /api/bookings/{id}/cancel` releases a CONFIRMED seat but starts **no refund**. Refunds happen only when money arrives after a seat was lost. This is a business policy decision. | Decide the refund policy (full, partial, cut-off), then implement it in `BookingServiceImpl.cancel`. | **Yes** |
| Account deletion with active bookings | The server does not block deletion or cancel the student's active bookings. The app warns instead. | Decide whether deletion should cancel PENDING bookings or be blocked while paid bookings are active. | No (warned in the UI) |
| "Held" vs "Booked" in `/layout` | The layout gives `available: false` for both. | Add, for example, `occupancy: HELD | BOOKED` to `LayoutCellResponse`. | No |
| Real SMS for OTP | Earlier audit: production uses the `log` SMS sender. | An SMS provider. | **Yes** (outside the User app) |

---

## F. Bugs found and fixed

| # | Original issue | Root cause | Fix | Verification |
|---|---|---|---|---|
| F-1 | **Students could not pay.** "Pay Now" returned 403. | The app called admin-only `POST /api/bookings/{id}/confirm`, and the payments API was never used. | The checkout now uses the full payments API. `confirmBooking` was removed from the app. | API: student confirm still gets 403. The payment path reaches CONFIRMED (online and Pay-at-Hall). |
| F-2 | **"Booking Successful" shown right after the seat was held**, before any payment. | The confirmation screen rendered success unconditionally. | The result screen shows "Booking confirmed" only when the server says CONFIRMED. | UI: Pay-at-Hall and failed payments never show "Paid". |
| F-3 | **Browsers could not create a payment.** | The gateway CORS allow-list was missing `Idempotency-Key`, so the preflight failed. | Header added, plus a regression test. | Found by the UI e2e run. Preflight fixed, then UI passed. |
| F-4 | **Cancel Booking did nothing on web.** | `Alert.alert` with buttons is not supported by react-native-web. | Cross-platform `ConfirmDialog`. | UI e2e on web |
| F-5 | **A wrong OTP said "Your session has expired".** | The shared error helper maps every 401 to "session expired". | OTP verify translates its 401 to "That code is incorrect or has expired". | UI e2e (screenshot) |
| F-6 | Seat map lost walkways, entrances, AC, floors and facing. | It used `/seats` instead of `/layout`. | New layout service and renderer. | UI e2e |
| F-7 | A centre-mounted AC covered seat labels. | The fixture was drawn on top of the grid. | Centre fixtures are listed above the block. | Screenshot review |
| F-8 | Invalid HTML on web (a button inside a button) in notifications. | The delete button was nested in the row. | Made them siblings. | UI e2e: no page errors |
| F-9 | The back button and other controls had no accessible role or label. | Missing `accessibilityRole` / `accessibilityLabel`. | Added. | UI e2e locates them by role |
| F-10 | Calendar dates could shift by one day in some time zones. | `new Date('YYYY-MM-DD')` is read as UTC. | Timezone-safe date utilities. | Type check and UI date checks |
| F-11 | The Notifications screen showed the activity log. | It used `/api/users/me/activity`. | Uses the notification-service inbox. | UI: 9 real notifications |

## G. Bugs still remaining

| # | Severity | Issue | Impact | Suggested resolution |
|---|---|---|---|---|
| G-1 | **Critical** | Cancelling a paid booking does not refund the student (backend). | Students lose money when they cancel. The app warns them, but this is a policy and legal risk. | Decide a refund policy and implement it (section E). |
| G-2 | **High** | The real Razorpay Checkout has not been tested with real test keys or on a device. | An integration problem (for example, a WebView/UPI hand-off quirk on one platform) could stay hidden until staging. | Test with Razorpay test keys in Expo Go on Android and iOS. |
| G-3 | **High** | Backend fixes (CORS, deletion API) are only on the local stack. | On production, web payments are blocked by CORS, and Delete Account returns an error until deployed. | Deploy (section E). |
| G-4 | Low | "Held" and "Booked" seats look the same ("Booked / on hold"). | A minor clarity issue. | A backend field. |
| G-5 | Low | Payment history rows show no creation time. | `PaymentResponse` has no `createdAt`. | Add it to the response. |
| G-6 | Low | Only one seat per booking. | The backend allows one booking per student per hall for overlapping dates, so several seats can't be booked. This is backend design, not a bug. | Product decision. |

---

## H. Testing report

All tests ran on the **local** stack. Online payments used a local Razorpay mock (four REST calls plus a simulated customer payment), with the studyhall container temporarily pointed at it. That configuration was restored afterwards.

| Test | Result | Evidence and details |
|---|---|---|
| TypeScript | **Pass** | `npx tsc --noEmit`: 0 errors |
| ESLint | **Pass** | `npx expo lint`: 0 problems (10 React Compiler rule issues in new code were fixed) |
| Frontend build | **Pass** | `npx expo export --platform android --platform ios`: android 4.6 MB and ios 4.2 MB Hermes bundles. `expo-doctor` 20/20 checks. |
| Backend build and tests | **Pass** | auth 29/29, user 10/10, gateway 16/16. Docker images for auth, user and gateway rebuilt and healthy. |
| Authentication | **Pass** | UI: new number, wrong OTP rejected with a clear message, correct OTP, registration, Home. Session survives a reload. Logout confirmation shown. *Expired OTP* not tested separately (the same 401 path as a wrong code). |
| Discovery | **Pass** | UI: list, count, featured, sort, search, empty state. Hall details, opening hours, Directions, error screen with back button. *Near Me* in headless Chrome showed the permission fallback. Live nearby results were not tested (no GPS). |
| Seat booking | **Pass** | API: concurrent booking of one seat leaves exactly one winner (`SEAT_UNAVAILABLE` for the other). A held seat is unavailable to others. Cancel releases the seat. Past start date is rejected. **Hold expiry observed live: PENDING to EXPIRED about 35 s after the hold ended, and the seat freed.** UI: date limits, plans, layout, selection. |
| Razorpay | **Pass with the mock / Blocked for the real widget** | API 25 checks: order creation, only the public key returned, same Idempotency-Key gives the same payment, 4 concurrent creates give 1 payment, invalid signature 401, verify gives SUCCESS and CONFIRMED, duplicate verify gives 1 ledger entry, cannot pay twice (409), failed payment, cancel, retry (attempt 2), success, webhook bad signature 401, valid webhook confirms (app closed mid-payment), duplicate webhook ignored. UI: failed payment notice, retry, verified success. *Paying on an already-expired hold* not tested live (`BOOKING_HOLD_EXPIRED` handling is coded and in the backend). |
| Pay-at-Hall | **Pass** | QR and code returned once and never again. Booking stays PENDING. Wrong code 422. Vendor verify, then still unpaid until "payment received", then CONFIRMED and payment SUCCESS. Visible as CONFIRMED in the partner's bookings. UI: QR and code shown, not marked paid. |
| Cancellation | **Pass** | UI on web: dialog, reason, server cancel, Cancelled. Open payment closed first. API: seat released. |
| Notifications | **Pass** | Inbox, unread count, mark read and delete wired. 9 real notifications shown in UI. *Push delivery* blocked (FCM, section D). |
| Account deletion | **Pass** | API 7 checks. UI: real deletion, local session cleared, back to intro. |
| Web compatibility | **Pass** | 39/39 UI checks in Chrome at 390×844. Desktop 1366×860 smoke screenshot. No page errors. |
| Mobile compatibility | **Partly verified** | Native bundles build. All modules (WebView, SVG) are in Expo Go SDK 58. **Not run on a phone or emulator.** |
| Cross-app | **Pass (partial)** | Partner-blocked seat shown as Blocked. A User Pay-at-Hall booking was confirmed by the vendor account and listed in the partner's bookings. Only live halls appear (existing behaviour). Admin views not checked. |

## I. API integration report

- **Existing APIs now used by the app:** `POST /api/bookings/quote`; `GET /api/studyhalls/{id}/layout`; `GET /api/studyhalls/locations`; `GET /api/payments/mode`; `POST /api/payments`; `GET /api/payments/{id}`; `GET /api/payments/booking/{id}`; `POST /api/payments/{id}/verify|cancel|retry`; `GET /api/payments/history`; `GET /api/payments/transactions`; `GET /api/bookings/{id}/history`; `GET /api/notifications/inbox`; `GET /api/notifications/inbox/unread-count`; `POST /api/notifications/inbox/{id}/read`; `POST /api/notifications/inbox/read-all`; `DELETE /api/notifications/inbox/{id}`.
- **Removed from the app:** `POST /api/bookings/{id}/confirm` (admin-only); `GET /api/studyhalls/{id}/seats` (replaced by `/layout`); `GET /api/users/me/activity` for notifications.
- **New:** `DELETE /api/auth/me`; `DELETE /internal/users/{userId}`.
- **Modified:** gateway CORS allowed headers.
- **Not integrated:** `POST /api/notifications/devices` (push token, section D); notification preferences.

## J. Database changes

No migrations or schema changes. Account deletion uses the existing `DISABLED` status and an email tombstone, so `ck_user_accounts_identifier` stays satisfied.

## K. Files modified

**User app (`D:\spacz-user`)**
- New: `app/study-centre/checkout.tsx`, `app/profile/payments.tsx`, `hooks/useCheckout.ts`, `hooks/usePaymentOutcome.ts`, `hooks/useCountdown.ts`, `services/payment.service.ts`, `types/payment.ts`, `store/notificationStore.ts`, `utils/paymentState.ts`, `components/payment/{razorpay.ts, RazorpayCheckout.tsx, RazorpayCheckout.web.tsx, PayAtHallPass.tsx}`, `components/booking/{CalendarPicker, PlanPicker, PaymentTimeline}.tsx`, `components/home/ActiveBookingCard.tsx`, `components/study-centre/ImageGallery.tsx`, `components/ui/{ConfirmDialog, Skeleton}.tsx`, `e2e/local-stack/*` (test tools and README).
- Rewritten: Home, Discovery, Hall details, Select date, Seat map, Confirmation (now the payment result), Booking details, My Bookings, Notifications, Profile; `services/{booking, studyCentre, notification}.service.ts`; `types/{booking, studyCentre, notification}.ts`; `store/bookingStore.ts`; `utils/date.ts`.
- Updated: `services/api.ts` (custom headers), `services/auth.service.ts` (delete account, OTP error), `hooks/useAuth.ts`, `constants/{config, colors}.ts`, `components/ui/{Button, Badge}.tsx`, `BackButton`, `ProfileMenuItem`, `NotificationItem`, `BookingCard`, `StudyCentreCard`, `StudyCentreSearchBar`, `Seat`, `SeatLegend`, `SeatMap`, `PaymentStatusBadge`.
- Removed (replaced or unused): `price-breakup.tsx`, `DateDurationPicker.tsx`, `HomeHeader.tsx`, `HomeServiceCard.tsx`, `ExclusiveBanner.tsx`.
- Dependencies: `react-native-webview` 14.0.1, `react-native-svg` 15.16.0 (both in Expo Go), `react-native-qrcode-svg`. Expo packages aligned to SDK 58 earlier.

**Backend (`spacz-platform`)**
- auth-service: `AuthController`, `AuthService`, `AuthServiceImpl`, `client/UserServiceClient`, `AuthServiceImplTest`.
- user-service: `InternalUserController`, new `AccountErasureService(Impl)` and its test.
- gateway-service: `CorsConfig`, `GatewaySecurityTest`.
- **Not touched:** the uncommitted admin-service and studyhall-service changes that were already in the working tree (someone else's work in progress).

## L. Production readiness

| Area | Assessment |
|---|---|
| Authentication security | Good. Single-flight token refresh, SecureStore on native, no token logging. Deletion revokes all sessions. |
| Payment security | Good in design. The client sends no amount, only the public key, verification happens on the server, webhook HMAC, idempotency and de-duplication are all verified. **Real-gateway test pending.** |
| Booking integrity | Good. Confirmed only by the server. One open payment per booking. Paid bookings cannot be paid again. |
| Seat concurrency | Good. Verified: concurrent booking, holds, expiry, release. |
| Data consistency | Good, except **refund on cancellation (G-1)**. |
| Error handling | Good. A specific message for each backend error code, plus retry, empty and expired states. |
| Notifications | In-app inbox done. **Push not done.** |
| Mobile compatibility | Builds for Expo Go. **Not run on a device.** |
| Web compatibility | Verified end to end. |
| Performance | Acceptable. Paged lists, cover-image cache, polling stops at a final state, Pay-at-Hall polled less often. |
| Build stability | Good. tsc, lint, bundles and backend tests all pass. |

**Verdict: Not ready for production.** The User app code is ready for code review and staging. Release depends on: (1) deploying the backend changes; (2) a refund policy for cancelled paid bookings; (3) a Razorpay test-key run on real devices; (4) approved legal text; (5) a real SMS provider for OTP.

## M. Next steps (in priority order)

1. [ ] Review and commit the User app and backend changes (on a branch). Deploy auth, user and gateway to **staging**.
2. [ ] Decide the refund policy for cancelled paid bookings, then implement it in studyhall-service.
3. [ ] Configure Razorpay **test** keys on staging (Admin, payment gateway) and add the webhook URL and secret in the Razorpay dashboard.
4. [ ] QA in Expo Go on Android and iOS: online payment (card and UPI), Pay-at-Hall with the Partner app, cancel, expiry, delete account.
5. [ ] Replace the placeholder Privacy and Terms with approved text, and add consent at registration.
6. [ ] Set up a real SMS provider for OTP.
7. [ ] Push notifications: a development build with Firebase, then register the FCM token.
8. [ ] Optional backend fields: seat `occupancy` (held vs booked), payment `createdAt`.
9. [ ] Point the app `.env` at staging for QA, not at production.
