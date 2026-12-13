# SPACZ Frontend Redesign Report

User app (`spacz-user`, Expo SDK 58 + Expo Router). Branch `update/2026-12-01`. Report date: 9 Dec 2026.
The changes are uncommitted in the working tree.

## A. Overview

This redesign covers the student booking journey. It follows the reference artboards in the SPACZ Mobile App Redesign canvas: Listing, Details, Plan and dates, Seats, Review and pay, Confirmation, and My bookings. It also adds category navigation on Home and a Coming Soon page for space types that can't be booked yet.

The redesign is presentation only:

- No backend file, endpoint, schema, authentication rule, booking, seat or payment logic was changed.
- Every screen keeps its existing services, hooks and store.
- All data shown comes from the live API. Where a design element needs data the API doesn't provide, it was left out rather than faked: favourites, "open now", photo counts, and WINDOW/ENTRANCE labels on the seat map.

Category routing:

- **Study Halls** opens the redesigned listing and the full booking flow.
- **Every other category** (Libraries, Reading Rooms, Study Cafés, and any added later in admin) opens `/coming-soon?kind=<name>`. That page has an illustration, the text "We're expanding your study spaces." and a **Back to Home** button. It does not show halls and does not redirect to the listing.
- **How it's decided:** `src/utils/spaceType.ts` maps a category name to a kind. `isBookableKind` decides whether that kind is bookable. Enabling a new kind later is a one-line change there, plus filtering the listing by the category's `space_category_id`, which the backend already supports.
- **Fallback:** if the categories API returns an empty list, Home shows four built-in navigation tiles. These only navigate and never create data.

## B. Screens

| # | Screen | Route | Status | Notes |
|---|--------|-------|--------|-------|
| 1 | Home: category row | `/(tabs)/home` | Completed | Always visible. Study Halls goes to the listing; other categories go to Coming Soon. |
| 2 | Coming Soon | `/coming-soon` | Completed | New. Illustration, pill, headline, Back to Home, and a "Find a study hall instead" link. |
| 3 | Study hall listing | `/study-centre` | Completed | Header with location, search, kind chips, Filters sheet (location, exam, sort), active chips, count and sort, new hall cards, empty state. |
| 4 | Hall details | `/study-centre/[id]` | Completed (light touch) | Already close to the design. Its sticky footer now uses the shared CTA and shadow. |
| 5 | Plan and dates | `/study-centre/select-date` | Completed | Plan segment, scrollable day strip (today to +90 days), month/year label that opens the calendar, "How long?" stepper, summary card, step bar 1/3. |
| 6 | Calendar picker | modal inside screen 5 | Completed | Opens from the month/year label. Month navigation within the 90-day window, weekdays aligned (checked: 9 Dec 2026 = Wed, 1 Jan 2027 = Fri), past and out-of-range days disabled, range highlight. |
| 7 | Seat selection | `/study-centre/seat-map` | Completed | Seat count stepper, floor tabs, block chips ("Block A · 3 free" / "Full"), legend, seat map panel with zoom and refresh, live status hint, footer "n of m · seats" with indicative price. |
| 8 | Review and pay | `/study-centre/checkout` | Completed | Hold timer card with progress bar, hall card (seats, plan, dates, booked for), price break-up with dashed total, "Pay with" radio cards, cancel link, lock CTA "Pay ₹X securely". |
| 9 | Confirmation / outcome | `/study-centre/confirmation` | Completed | Status halo, ticket card (navy header, perforation, details), pay-at-hall pass. All five outcomes are kept. |
| 10 | My bookings | `/bookings` | Completed | Segmented All / Active / Past, new booking cards, empty state with CTA. |
| 11 | Booking details | `/bookings/[id]` | Completed | New header, cards, price panel, CTA, outline and cancel-link actions. |

Out of scope and unchanged: login and OTP, profile screens, Around, notifications and offers. They work as before.

## C. Component changes

New:

- `src/components/booking/FlowParts.tsx`: `FlowHeader`, `BookingSteps`, `StickyFooter`, `PrimaryCta`, `Stepper`. These are the shared booking-flow building blocks.
- `src/components/study-centre/HallListCard.tsx`: the listing card (photo, distance and kind badges, exam tags, price, seats).
- `src/components/study-centre/FilterSheet.tsx`: a bottom-sheet filter driven by sections.
- `src/app/coming-soon.tsx`: the Coming Soon route.
- `netlify.toml`: hosting config (see H).

Modified:

- `src/app/_layout.tsx`: loads Montserrat 800, registers `coming-soon`, and centres the app in a 560 px column on wide web screens.
- `src/constants/typography.ts`: `extraBold` font and a `display` text style.
- `src/utils/spaceType.ts`: `spaceKind`, `isBookableKind`, `openSpaceKind`, `DEFAULT_SPACE_KINDS`.
- `src/app/(tabs)/home.tsx`, `src/components/home/CategoryRow.tsx`: category navigation.
- `src/app/study-centre/index.tsx`, `select-date.tsx`, `seat-map.tsx`, `checkout.tsx`, `confirmation.tsx`, `[id].tsx`: redesigned layouts. Logic is unchanged.
- `src/app/bookings/index.tsx`, `src/app/bookings/[id].tsx`: redesigned layouts.
- `src/components/booking/BookingCard.tsx`, `src/components/booking/PriceBreakupCard.tsx`: restyled. `PriceBreakupCard` is used by both checkout and booking details.

No longer used, but kept in place: `src/components/booking/PlanPicker.tsx`, which the new Plan screen replaced.

## D. Functionality preservation

| Feature | How it is preserved | Verified |
|---------|---------------------|----------|
| Login, logout, session | Not touched | App loaded with an existing session |
| Search, location, Near Me, exam filter, sort | Same `useStudyCentres` hook and params, now behind the new search box and filter sheet | Listing loads 9 halls; filter chips work |
| Plan, units, start date | Same `setSchedule` store calls and the same validation: monthly only if priced, 1–12 months or 1–60 days, today to +90 days, midnight rollover check | Picked 5 Jan 2027 in the calendar, set 3 days; summary showed Tue 5 Jan → Thu 7 Jan |
| Seat availability | Same `useSeatMap` for the chosen dates, with refresh on focus and auto-removal of seats that were taken meanwhile. No static seats. | A real blocked seat displayed; seat D4 selected |
| Multi-seat (up to 10) | Same store `MAX_SEATS` and `toggleSeat`. The stepper is capped by free seats. | Stepper shown |
| Quote and price | Server quote (`POST /api/bookings/quote`) displayed as returned | ₹450 for 3 days × ₹150 |
| Seat hold and timer | Same `useCheckout` and `useCountdown`; expiry screen kept | Hold created |
| Online payment (Razorpay) | `RazorpayCheckout` and the `useCheckout` pay flow unchanged | Not run: no real payment was started |
| Pay at hall | Unchanged | Run end to end on the local backend: booking held, QR and code shown |
| Cancel booking | Same calls (close open payment, then cancel) | Cancelled the local test booking; status showed "Cancelled" |
| Payment timeline, pay-at-hall pass | Unchanged components | Shown on booking details |

## E. Backend change verification

- **Backend:** no files changed. The redesign touched only this repository (`spacz-user`); the backend repository was not modified by this work.
- **API layer:** `git diff -- src/services src/types src/store src/hooks src/constants/config.ts` is empty. Endpoints, request bodies and response handling are byte-for-byte unchanged.

Note: the separate production deploy of the earlier space-type feature (backend commit `3014cf6`) predates this redesign and is not part of it.

## F. Dependencies

None added, removed or upgraded; `package.json` and the lockfile are unchanged. Montserrat 800 comes from the already-installed `@expo-google-fonts/montserrat`.

## G. Testing results

| Check | Result |
|-------|--------|
| TypeScript (`npx tsc --noEmit`) | Pass, 0 errors |
| Lint (`npm run lint`) | Pass, 0 errors, 0 warnings |
| Production web build (`npx expo export -p web`, API = `https://api.spacz.in`) | Pass. All routes exported. The bundle has no `localhost` or `127.0.0.1` references. |
| Production build served with Netlify-equivalent rules (local simulation, local API) | Pass. Deep links `/study-centre/24` and `/bookings/38` render real data; static routes resolve. |
| Browser console | No errors on home, listing, details, booking details or the plan screen |
| Responsive, 360 px wide (iframe) | No horizontal overflow on home, listing, coming soon, my bookings, hall details, plan or seats |
| Responsive, desktop (1536 px) | The app renders in a centred 560 px column with a neutral background |
| End-to-end flow (local backend, test account, pay at hall) | Listing → details → plan and dates → seats → review → reserve → confirmation → my bookings → booking details → cancel: all pass |
| `test-login` route | Redirects in production builds (guarded by `__DEV__`) |

Notes on the test environment:

- All functional tests ran against a local backend with a local test account, through a local CORS proxy. Production was not used.
- The first production builds failed with "Zone Allocation failed". The cause was the machine's memory commit limit while a dev server was running. After stopping that dev server, the build passed.

Not tested:

- Native iOS and Android builds, and on-device runs. Web only.
- Dark theme.
- A real Razorpay online payment.

## H. Netlify deployment

`netlify.toml` is in the repo root.

| Setting | Value |
|---------|-------|
| Build command | `npx expo export -p web` |
| Publish directory | `dist` |
| Node | 20 (`NODE_VERSION`) |
| Environment variable | `EXPO_PUBLIC_API_BASE_URL=https://api.spacz.in`. Set it in Netlify → Site configuration → Environment variables. It is a public URL, not a secret. |

Routing:

- The app uses `web.output: "static"`, which writes one HTML file per route.
- Expo's docs say static output needs no SPA redirect, but that dynamic routes don't work out of the box. So `netlify.toml` rewrites `/study-centre/:id` and `/bookings/:id` to the generated `[id].html` shells, with status 200.
- Existing files take precedence over these rules.
- Unknown paths go to `+not-found.html` with status 404.

Before going live:

1. **CORS:** the backend must allow the Netlify site's origin, for example `https://<site>.netlify.app` and any custom domain. This is backend configuration and was deliberately not changed here.
2. **Rewrite target untested on Netlify:** the rewrite targets contain square brackets (`[id].html`). This works in the local simulation but has not been tried on Netlify itself. After the first deploy, open a hall URL directly, for example `/study-centre/24`. If it returns 404, change the targets to `/study-centre/%5Bid%5D.html` and `/bookings/%5Bid%5D.html`.
3. **Commit check:** no secrets are committed. `.env` contains only the public API URL. `.env*.local` is git-ignored.

## I. Pending items

1. **Netlify deploy:** not done; it needs the site to be created. Includes the CORS allow-list on the backend and the bracket-rewrite check described in H.
2. **Native QA:** run the redesigned flow in the Android and iOS builds (new APK) and check dark mode.
3. **Online payment check:** test the Razorpay online path in Razorpay test mode. No real payment was made during this work.
4. **Production categories:** production `/api/categories` stays empty until the backend deploy containing migration V22 succeeds. That GitHub Actions run is waiting for a re-run of its failed jobs. Until then, Home shows the built-in fallback tiles.
5. **Data-limited design elements:** favourites, "open now", photo counts and seat-map WINDOW/ENTRANCE labels need backend data that doesn't exist yet. They were left out, not faked.
6. **Clean-up:** `PlanPicker.tsx` is now unused and can be removed in a follow-up.
7. **Hall photos:** hall cards show a placeholder when a hall has no photo, which is the case for all local test halls.
