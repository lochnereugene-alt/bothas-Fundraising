# Bothas Gesin fundraiser

Three separate public versions share one fundraising total:

- English / rand: `/en-za/`
- Afrikaans / rand: `/af/`
- English / US dollars: `/en-us/`

## Current status
The website source and Supabase integration scaffold are in this repository. The public total remains disconnected until a dedicated Bothas fundraiser Supabase project is configured. Existing `velvet-companions` and `slipvault` projects are intentionally not used.

## Family photo
Replace `public/assets/family-photo-placeholder.svg` with the approved family photograph and change the image filename in `public/assets/site.css` if needed. It is used as the story section background with a dark overlay.

## Supabase setup
1. Create a separate Supabase project for Bothas Gesin. Do not reuse another app's database.
2. Apply `supabase/migrations/202612200001_bothas_fundraiser.sql`.
3. Add the project URL and publishable key to `public/assets/config.js`. Only the publishable key belongs in browser code.
4. Deploy `supabase/functions/paypal-webhook/index.ts` as `paypal-webhook`.
5. Add Edge Function secrets: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, and `PAYPAL_ENV` (`live` or `sandbox`). Supabase supplies its own URL and server key to Edge Functions.
6. In the matching PayPal REST app, register the Edge Function URL for `PAYMENT.CAPTURE.COMPLETED`.
7. Test a real sandbox capture and confirm the database row and progress bar before going live.

The webhook verifies each signature with PayPal, counts only completed captures, and avoids double-counting repeated events. The public website can read only the aggregate progress row. Donor details are not stored. The ZAR total uses PayPal seller-receivable ZAR amounts or PayPal-supplied exchange-rate data; an amount without verified ZAR settlement data is recorded as needing conversion and is not added to the target.

## Payments
The three supplied PayPal links are in `public/assets/config.js`. Verify them in PayPal before launch.

## Preview
`.github/workflows/pages.yml` publishes the `public` folder to GitHub Pages. Configure GitHub Pages to use GitHub Actions if the workflow asks for it. The preview is not a live payment system until Supabase and PayPal are configured.

## Local preview
Run `python -m http.server 8000 --directory public` and open `http://localhost:8000`.
