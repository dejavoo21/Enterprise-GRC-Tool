import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('ESG assurance actions navigate to canonical Audit and Evidence modules', () => {
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  assert.match(page, /useNavigate/);
  assert.match(page, /Open Audit Command Center/);
  assert.match(page, /navigate\('\/audit-readiness'\)/);
  assert.match(page, /Open Evidence Register/);
  assert.match(page, /navigate\('\/evidence'\)/);
  assert.doesNotMatch(page, /Add ESG Audit/);
  assert.doesNotMatch(page, /Add ESG Evidence/);
});

test('canonical assurance actions stack at narrow widths', () => {
  const styles = readFileSync('../frontend/src/pages/EsgManagement.css', 'utf8');
  assert.match(styles, /\.esgCanonicalActions/);
  assert.match(styles, /max-width:\s*520px/);
  assert.match(styles, /flex:\s*1 1 100%/);
});

test('ESG supplier reviews navigate only when linked to a canonical supplier', () => {
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  const styles = readFileSync('../frontend/src/pages/EsgManagement.css', 'utf8');

  assert.match(page, /supplier\.vendorId \? \(/);
  assert.match(page, /navigate\(`\/vendors\?record=\$\{encodeURIComponent\(supplier\.vendorId!\)\}`\)/);
  assert.match(page, /Open canonical supplier record for \$\{supplier\.supplierName\}/);
  assert.match(page, /Canonical supplier link unavailable/);
  assert.match(styles, /\.esgRecordLink:focus-visible/);
  assert.match(styles, /\.esgLegacyRecord small/);
});

test('ESG risks navigate only when linked to a canonical Enterprise Risk', () => {
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');

  assert.match(page, /risk\.linkedEnterpriseRiskId \? \(/);
  assert.match(page, /navigate\(`\/risks\?record=\$\{encodeURIComponent\(risk\.linkedEnterpriseRiskId!\)\}`\)/);
  assert.match(page, /Open canonical Enterprise Risk for \$\{risk\.title\}/);
  assert.match(page, /No canonical Enterprise Risk linked/);
});
