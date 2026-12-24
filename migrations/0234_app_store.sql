-- Punkty Systemu bought in the iPhone app through Apple (stage 3;
-- src/server/app-store.js, payments.js). `provider_token` keeps Apple's
-- number of the purchase ("apple:…", or "apple-sandbox:…" for a free one
-- of a tester; one each, so it credits once). `price`
-- and `currency` stay the pack's own, which the limits count; what Apple
-- charged is beside them for the bookkeeping: `charged` in thousandths of
-- `charged_currency`, in the store of the country `storefront`.
ALTER TABLE purchases ADD COLUMN charged INTEGER;
ALTER TABLE purchases ADD COLUMN charged_currency TEXT;
ALTER TABLE purchases ADD COLUMN storefront TEXT;
