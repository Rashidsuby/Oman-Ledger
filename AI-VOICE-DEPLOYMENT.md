# AI Voice Assistant — one-time deployment

This release adds a secure AI voice assistant. The web app never receives the OpenAI API key.

## What it does

- Records a short Arabic, English, or mixed-language command.
- Uses `gpt-4o-mini-transcribe` for speech-to-text and `gpt-4o-mini` to turn the text into safe invoice/payment/expense/balance draft data.
- Matches only customers and products already in Oman Ledger.
- Opens the existing invoice/PDF review before any invoice is saved.
- Requires confirmation before payments and expenses are saved.
- Limits each logged-in staff member to 300 AI commands per calendar month by default.

## 1. Run the database SQL once

In Supabase Dashboard → SQL Editor, run:

`supabase/migrations/20260813_phase3_ai_voice.sql`

It does not edit or remove invoices, customers, products, payments, or expenses. It only adds voice aliases and a voice-command log.

## 2. Create an OpenAI API key and enable API billing

Create a separate project API key in the OpenAI Platform. Do not put this key in Vercel, GitHub, or the web-app environment variables.

For a small business, start with a low usage alert/budget on the OpenAI project. The app also stops after 300 commands per staff user each month unless the limit is deliberately changed.

## 3. Deploy the Supabase Edge Function

Open PowerShell in the repository root, then run these commands one at a time:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_SUPABASE_PROJECT_REF
npx supabase secrets set OPENAI_API_KEY=YOUR_OPENAI_API_KEY VOICE_MONTHLY_COMMAND_LIMIT=300
npx supabase functions deploy voice-command
```

`YOUR_SUPABASE_PROJECT_REF` is the short project ID shown in your Supabase Dashboard URL, for example `abcdefghijklmnop` in `https://supabase.com/dashboard/project/abcdefghijklmnop`.

## 4. Vercel

No new Vercel environment variable is needed. Push this code to GitHub and Vercel will redeploy the front end normally.

## Adding aliases for better Arabic recognition

In Supabase Table Editor → `voice_aliases`, add a row for a customer or product when staff use a nickname or Arabic spelling. Example:

| entity_type | entity_id | alias | language |
| --- | --- | --- | --- |
| customer | existing customer UUID | أحمد | ar |
| product | existing product UUID | مياه | ar |

The AI can still use the original name, but aliases make recognition more consistent.

## Important safety rule

The voice assistant only creates drafts. Invoice posting, payment recording, and expense recording continue to use the protected database functions after staff confirmation.
