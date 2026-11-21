# NOVYA Front Desk

Next.js reception workspace using NextAuth credentials sessions and Axios. The application runs on port **3007** by default.

## Run

1. Copy `.env.example` to `.env` and set the existing backend API origin and a unique `AUTH_SECRET`.
2. Start `backendKoraAi` with its normal database configuration.
3. Run `npm ci`, then `npm run dev` in this directory.

Production: `npm run build`, then `npm start`.

Authentication uses the existing `/auth/login`, password recovery, MFA and logout endpoints. It also verifies `/front-desk/memberships` before creating a frontend session. There is no public staff registration or role selector. A business owner grants an active `front_desk` or `manager` organization membership, `desk.operate`, explicit module permissions, and permitted location IDs. Owners can also enter their own organization.

An individual shift is required for mutations. Five minutes of station inactivity locks the interface and backend reception reads. Sensitive actions require a backend authentication age of at most ten minutes. Sign in again if a fresh-authentication response is returned.

## Screens

Overview, workflow center and active runs, Calendar day/week/list, appointment creation/detail/reschedule, customer list/detail/create/edit, shared Inbox, reception email, shared/assigned/completed Tasks, task detail/checklist/create, Office, documents/detail/editor, invoices/detail/create, expenses/detail/capture, Kora, Settings, and login/recovery/OTP/reset pages.

See `docs/DESIGN-COVERAGE.md` for all 35 source PDF pages and the binding business-rule corrections.

## Verification

- `npm run build`
- `npm run lint`
- `npx tsc --noEmit`
- Backend: `node --test tests/front-desk.test.js tests/business-reschedule.test.js tests/business-schedule.test.js tests/business-operations.test.js`

The isolated tests use a disposable MongoDB replica set and do not connect to the configured database. Transactions and reservation conflict handling require a replica set in deployment too.

## Disposable preview

From `backendKoraAi`, run `node scripts/previewFrontDesk.js`. This creates synthetic data in an ephemeral database on port 5017. In a separate terminal, start this frontend with `NEXT_PUBLIC_BASE_URL=http://localhost:5017/api/v1` and `AUTH_URL=http://localhost:3017` set for that process, then use `node node_modules/next/dist/bin/next dev --port 3017`.

Preview-only credentials: `desk@preview.example.invalid` / `Preview-Only-12345`.

## Delivery boundaries

- All 35 reference pages were rendered and visually inspected as source images. Interactive browser review of the implementation was unavailable because the browser connector was absent and native Chrome access timed out. Pixel-perfect equivalence is therefore not verified.
- Kora uses the existing configured AI provider with an explicit Front Desk system instruction and authorized source projections. Without a working provider it returns a labeled live Calendar/Tasks summary. Kora never executes mutations.
- Email uses the existing SMTP service and preserves a failed send as a draft; provider delivery is never assumed. Deployment must configure and verify the authorized reception sender and SMTP service.
- Expenses are reviewed drafts with protected PDF/PNG/JPEG receipt attachments. Receipt OCR and extraction are not represented as verified automation.
- Documents use a constrained text editor and text download. Invoice printing uses the browser's Print / Save as PDF flow. Advanced Office builders and owner accounting controls are outside Front Desk.
- Existing legacy records need explicit organization/location scoping; private documents require deliberate `deskVisible` grants. No production records were migrated or seeded during this implementation.

Reception email sender configuration: `FRONT_DESK_MAILBOX_BY_ORG_JSON` maps an organization ID to its verified reception email address (for example `{"organizationObjectId":"reception@example.com"}`). The SMTP account must be authorized to send as that address. Without this explicit mapping the server preserves the message as a failed draft.
