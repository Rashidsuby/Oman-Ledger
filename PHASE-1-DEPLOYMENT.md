# Phase 1 — deployment checklist

1. In Supabase Authentication, create an email/password user for each staff member. Do not share accounts.
2. In Supabase SQL Editor, run `supabase/migrations/20260813_phase1_foundation.sql`.
3. Copy the Auth UUID for the business owner and run the final `insert into public.staff_profiles ...` example at the bottom of that migration, replacing the placeholder UUID and name.
4. Create staff-profile rows for the remaining users. Valid roles are `owner`, `manager`, `accountant`, and `sales`.
5. Test with two different staff accounts:
   - create a cash invoice;
   - create a credit invoice and check that the customer balance and `customer_ledger_entries` agree;
   - record a payment and check the balance, payment record, ledger entry, and audit log;
   - open an invoice preview, choose Edit, and confirm that no invoice exists;
   - preview again, choose Confirm, then share the final PDF by WhatsApp.

## Important

The migration turns on Row Level Security. It blocks the legacy browser-side direct writes deliberately. Invoice posting, customer payments, and expenses are already switched to secure database functions. Customer/product/user management and the old PIN administration UI must be migrated to owner-only database functions before enabling those administration screens in production.

Take a Supabase database backup before applying the migration. This first release does not delete prior records.
