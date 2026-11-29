ALTER TABLE "BienThe"
  ADD COLUMN "wholesaleTiers" JSONB NOT NULL DEFAULT '[]',
  ADD CONSTRAINT "ck_bienthe_wholesale_tiers_array"
    CHECK (jsonb_typeof("wholesaleTiers") = 'array');
