-- Link new ESG supplier reviews to the canonical workspace supplier register.
-- Existing reviews remain nullable because no historical name match is inferred.
ALTER TABLE esg_suppliers
  ADD COLUMN IF NOT EXISTS vendor_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS ux_vendors_workspace_id
  ON vendors(workspace_id, id);

CREATE INDEX IF NOT EXISTS idx_esg_suppliers_workspace_vendor
  ON esg_suppliers(workspace_id, vendor_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_esg_suppliers_workspace_vendor'
  ) THEN
    ALTER TABLE esg_suppliers
      ADD CONSTRAINT fk_esg_suppliers_workspace_vendor
      FOREIGN KEY (workspace_id, vendor_id)
      REFERENCES vendors(workspace_id, id)
      ON DELETE RESTRICT
      NOT VALID;
  END IF;
END $$;

ALTER TABLE esg_suppliers
  VALIDATE CONSTRAINT fk_esg_suppliers_workspace_vendor;
