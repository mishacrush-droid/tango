-- 0004_flat_fee_refund_psp.sql
-- Additive columns supporting RC-FLAT-490-HT-V1 per-milestone fee quotes
-- and non-refundable PSP commission deduction on milestone refunds.

ALTER TABLE psp_instructions
  ADD COLUMN IF NOT EXISTS non_refundable_psp_fee_cents BIGINT NOT NULL DEFAULT 0
  CHECK (non_refundable_psp_fee_cents >= 0);

ALTER TABLE fee_quotes
  ADD COLUMN IF NOT EXISTS tranche_breakdown_json JSONB;
