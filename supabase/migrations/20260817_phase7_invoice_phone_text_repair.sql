-- A phone number is an identifier, not an amount. Some legacy databases created
-- invoices.customer_phone as numeric, which rejects an empty phone value ("").
-- Convert only the storage type to text. Existing values are preserved and no
-- invoice, payment, balance, or stock data is changed.

alter table public.invoices
  alter column customer_phone type text
  using customer_phone::text;
