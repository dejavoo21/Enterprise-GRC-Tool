import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');

test('risk entry locks the complete captured payload while saving', async () => {
  const modal = await readFile(path.join(root, 'frontend/src/components/RiskModal.tsx'), 'utf8');
  assert.match(modal, /const submitLock = useRef\(false\)/);
  assert.match(modal, /const submitGeneration = useRef\(0\)/);
  assert.match(modal, /const submitOperation = useRef\(0\)/);
  assert.match(modal, /submitGeneration\.current \+= 1/);
  assert.equal((modal.match(/submitOperation\.current \+= 1/g) || []).length, 1);
  assert.match(modal, /submitLock\.current = false/);
  assert.match(modal, /if \(submitLock\.current\) return/);
  assert.match(modal, /const operation = \+\+submitOperation\.current/);
  assert.match(modal, /ciaImpacts: \[\.\.\.formData\.ciaImpacts\]/);
  assert.match(modal, /targetFactors: formData\.targetFactors \? \{ \.\.\.formData\.targetFactors \}/);
  assert.match(modal, /generation !== submitGeneration\.current/);
  assert.match(modal, /if \(operation === submitOperation\.current\) \{[\s\S]*submitLock\.current = false;[\s\S]*generation === submitGeneration\.current/);
  assert.match(modal, /const handleClose = \(\) => \{[\s\S]*if \(!isSubmitting && !submitLock\.current\)/);
  assert.match(modal, /<Modal[\s\S]*onClose=\{handleClose\}/);
  assert.match(modal, /<form onSubmit=\{handleSubmit\} aria-busy=\{isSubmitting\}>/);
  assert.match(modal, /<fieldset disabled=\{isSubmitting\} style=\{\{ margin: 0, padding: 0, border: 0 \}\}>/);
  assert.match(modal, /const treatmentDetailsIncomplete = \['planned', 'in_progress'\]\.includes/);
  assert.match(modal, /const acceptanceRationaleIncomplete = \(formData\.status === 'accepted'/);
  assert.match(modal, /const formIncomplete = !methodology/);
  assert.match(modal, /formData\.ciaImpacts\.length === 0/);
  assert.match(modal, /disabled=\{isSubmitting \|\| formIncomplete\}/);
  assert.match(modal, /Complete all required Risk fields before saving/);
  assert.match(modal, /CIA Impact/);
  assert.match(modal, /Acceptance rationale/);
  assert.match(modal, /Review notes/);
  assert.match(modal, /initialRisk \? \(!\['accepted', 'under_review', 'treatment_planned'\]\.includes\(value\) \|\| initialRisk\.status === value\) : value === 'identified'/);
  assert.match(modal, /initialRisk\?\.treatmentStatus === 'accepted'/);
});

test('risk acceptance uses a dedicated approval route and preserves provenance', async () => {
  const routes = await readFile(path.join(root, 'backend/src/routes/risks.ts'), 'utf8');
  const repository = await readFile(path.join(root, 'backend/src/repositories/risksRepo.ts'), 'utf8');
  const assurance = await readFile(path.join(root, 'frontend/src/services/continuousAssurance/continuousAssurance.ts'), 'utf8');
  assert.match(routes, /router\.post\('\/:id\/accept', requirePermission\('Risks', 'approve'\)/);
  assert.match(routes, /New risks must begin as identified/);
  assert.match(routes, /GOVERNED_DECISION_REQUIRED/);
  assert.match(repository, /SELECT status FROM risks WHERE id = \$1 AND workspace_id = \$2 FOR UPDATE/);
  assert.match(repository, /accepted_by = \$4, accepted_at = NOW\(\)/);
  assert.match(assurance, /risks\/\$\{encodeURIComponent\(riskId\)\}\/accept/);
  assert.match(routes, /router\.post\('\/:id\/escalate', requirePermission\('Risks', 'edit'\)/);
  assert.match(routes, /router\.post\('\/:id\/transfer', requirePermission\('Risks', 'edit'\)/);
  assert.match(repository, /export async function escalateRisk[\s\S]*FOR UPDATE/);
  assert.match(repository, /export async function transferRisk[\s\S]*FOR UPDATE/);
  assert.match(assurance, /action === 'escalated' \? 'escalate' : 'transfer'/);
});
