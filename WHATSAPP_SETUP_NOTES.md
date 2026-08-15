# LAHB AL SHAHBA WhatsApp assistant — setup notes

Nothing in this folder is live yet. Do not run the Phase 7 SQL or deploy the
`whatsapp-webhook` function until the Meta test number is ready.

## Test without a Canada SIM

Use Meta's test phone number first. It is created in the Meta developer dashboard.
Add your own everyday WhatsApp number as a test recipient; Meta sends its test
verification code inside that WhatsApp chat. This does **not** require the Canada SIM.

## Later: register the real Canada number

Meta will send a one-time verification code to that number by SMS or voice call.
The physical SIM must be able to receive that SMS/call at that time. Do not start
registration until the SIM holder is available, because the code expires.

## Secrets (entered directly by the owner, never committed)

- `WHATSAPP_VERIFY_TOKEN`: a long random phrase we choose for webhook verification
- `WHATSAPP_ACCESS_TOKEN`: Meta system-user access token
- `WHATSAPP_PHONE_NUMBER_ID`: Meta test/production phone number ID
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase server-only key

The assistant will use only numbers listed in `whatsapp_staff_links`. Every finance
operation needs a separate CONFIRM reply and the session expires after 15 minutes.
