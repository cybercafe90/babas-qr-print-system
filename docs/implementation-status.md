# Implementation status

## Committed on feat/qr-printing-platform

- Next.js App Router shell and responsive mobile-first UI.
- Customer QR upload flow with private signed upload and server-side finalization.
- Customer job-status lookup using job ID plus secret status token.
- Supabase email/password sign-in and tenant-scoped shop dashboard.
- Disabled admin route pending platform-admin RBAC verification.
- Windows print-agent prototype using local SumatraPDF and temporary file cleanup.
- Environment template and repository secret exclusions.

## Backend verified

- Dedicated Supabase project is active in ap-south-1.
- Seven public business tables have RLS enabled.
- The private print-documents bucket exists and the Edge Function creates signed upload/download URLs.
- Edge Function print-control is active (version 11).
- Printer job claim RPC is restricted to service_role; authenticated access to shop-admin SECURITY DEFINER functions checks auth.uid() and shop-admin membership.

## Release blockers

1. Add customer UPI/UTR submission and authenticated shop-side verification.
2. Require the customer status token when finalizing an uploaded job.
3. Complete staff dashboard controls for payment verification, cash confirmation, manual queueing, printer setup, and job failure/retry.
4. Verify Storage policies and automatic document retention/deletion end-to-end.
5. Establish platform-admin RBAC using a server-controlled role source.
6. Review CORS for local/preview testing without using a wildcard origin.
7. Build and test the Windows agent on the actual Brother DCP-T226.
8. Add automated unit/integration tests and run a clean dependency install and production build.

No deployment, DNS change, production merge, or modification of the existing public website has been performed.
