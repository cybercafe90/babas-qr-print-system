# BABA'S CYBER CAFE — QR Printing System

A separate multi-tenant QR-based document printing platform for photocopy and CSC shops.

## Pilot
- First shop: BABA'S CYBER CAFE
- Intended domain: https://print.babacybercafe.in
- Planned routes: /admin, /shop, /s/babas-cyber-cafe

## Scope
- Shop-specific QR document upload and print requests.
- Server-calculated pricing and configurable print settings.
- Automatic and staff-approved print modes.
- Shop dashboard, customer job tracking, receipts, and platform administration.
- Windows print agent for local USB printers, with authenticated job polling and idempotent job handling.
- Cash and manually verified UPI/UTR payment workflows.
- Private document storage and scheduled retention/deletion.

## Security baseline
- PostgreSQL Row Level Security and tenant-scoped authorization.
- No service-role keys or agent secrets in browser code.
- Private storage with short-lived signed URLs.
- Server-side file validation, page counting, and price calculation.
- Unguessable customer status tokens, rate limits, audit logs, and safe retry handling.

## Payment boundary
Existing Razorpay credentials are reserved for shop-owner subscriptions only. They must not be used for customer print payments.

## Production boundary
This is a new, separate project. Do not modify the existing babacybercafe.in production website, its repository, Cloudflare Pages project, or production Supabase project. No custom-domain attachment or public pilot release without explicit approval.

## Status
Repository initialized. Application code, security testing, Windows agent packaging, preview deployment, and pilot acceptance testing are pending. No deployment or DNS changes have been made.
