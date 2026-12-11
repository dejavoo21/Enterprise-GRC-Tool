import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';
import { assertAppliedPrefix, sha256, stripMigrationTransactionWrapper, validateMigrationManifest } from '../scripts/migrationValidation.js';

const migrationDirectory = path.resolve(__dirname, '../../sql/migrations');

test('repository migration manifest is complete, ordered, and checksum stable', async () => {
  const result = await validateMigrationManifest(migrationManifest, migrationDirectory);
  assert.deepEqual(result.errors, []);
  assert.equal(result.checksums.size, migrationManifest.length);
});

test('manifest validation rejects changed history and unmanifested SQL', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'laflo-migrations-'));
  await writeFile(path.join(directory, '001.sql'), 'SELECT 1;');
  await writeFile(path.join(directory, 'unexpected.sql'), 'SELECT 2;');
  const result = await validateMigrationManifest([
    { id: '001', file: '001.sql', sha256: sha256('different'), dependsOn: [], purpose: 'test', destructive: false },
  ], directory);
  assert.ok(result.errors.includes('Checksum mismatch for 001'));
  assert.ok(result.errors.includes('Unmanifested SQL migration: unexpected.sql'));
});

test('applied migration history must be a contiguous manifest prefix', () => {
  assert.doesNotThrow(() => assertAppliedPrefix(migrationManifest.slice(0, 3).map(item => item.id), migrationManifest));
  assert.throws(
    () => assertAppliedPrefix([migrationManifest[0].id, migrationManifest[2].id], migrationManifest),
    /not a contiguous manifest prefix/,
  );
});

test('migration transaction wrappers are stripped after leading comments only', () => {
  const wrapped = '-- purpose\n\n/* release note */\nBEGIN;\nSELECT 1;\nCOMMIT;\n';
  assert.equal(stripMigrationTransactionWrapper(wrapped), '-- purpose\n\n/* release note */\n\nSELECT 1;');

  const procedural = 'CREATE FUNCTION example() RETURNS void AS $$\nBEGIN\n  NULL;\nEND;\n$$ LANGUAGE plpgsql;\n';
  assert.equal(stripMigrationTransactionWrapper(procedural), procedural);
  assert.equal(stripMigrationTransactionWrapper('SELECT 1;\nCOMMIT;\n'), 'SELECT 1;\nCOMMIT;\n');
});

test('enterprise lifecycle migrations preserve canonical key types and transactional execution', async () => {
  const supplier = await readFile(path.join(migrationDirectory, '20261123-supplier-contract-lifecycle.sql'), 'utf8');
  const ai = await readFile(path.join(migrationDirectory, '20261124-ai-model-review-lifecycle.sql'), 'utf8');
  const privacy = await readFile(path.join(migrationDirectory, '20261124-privacy-dpia-lifecycle.sql'), 'utf8');
  const assurance = await readFile(path.join(migrationDirectory, '20261124-control-evidence-assurance.sql'), 'utf8');
  const runner = await readFile(path.resolve(__dirname, '../scripts/migrate-risk.ts'), 'utf8');

  assert.match(supplier, /supplier_id\s+UUID\s+NOT NULL REFERENCES vendors\(id\)/i);
  assert.match(supplier, /contract_id\s+UUID\s+NOT NULL REFERENCES vendor_contracts\(id\)/i);
  assert.match(supplier, /assessment_id\s+UUID\s+NOT NULL REFERENCES vendor_risk_assessments\(id\)/i);
  assert.match(ai, /model_id\s+TEXT\s+NOT NULL REFERENCES ai_models\(id\)/i);
  assert.match(privacy, /dpia_id\s+TEXT\s+NOT NULL REFERENCES privacy_dpias\(id\)/i);
  assert.match(assurance, /evidence_id\s+UUID\s+NOT NULL REFERENCES evidence\(id\)/i);
  assert.match(assurance, /control_id\s+TEXT\s+NOT NULL REFERENCES controls\(id\)/i);

  assert.match(runner, /const body = stripMigrationTransactionWrapper\(sql\)/);
  assert.match(runner, /await client\.query\('BEGIN'\)/);
  assert.match(runner, /SET LOCAL statement_timeout/);
  assert.match(runner, /SET LOCAL lock_timeout/);
  assert.match(runner, /await client\.query\('COMMIT'\)/);
  assert.match(runner, /await client\.query\('ROLLBACK'\)/);
});

test('control, governance document, and training links are owned by a schema-only migration', async () => {
  const links = await readFile(path.join(migrationDirectory, '20261202-control-governance-training-links.sql'), 'utf8');

  assert.match(links, /CREATE TABLE IF NOT EXISTS control_governance_documents/i);
  assert.match(links, /CREATE TABLE IF NOT EXISTS control_training_courses/i);
  assert.match(links, /CREATE TABLE IF NOT EXISTS governance_document_training_courses/i);
  assert.match(links, /uq_governance_documents_id_workspace[\s\S]*governance_documents \(id, workspace_id\)/i);
  assert.match(links, /ALTER TABLE control_governance_documents[\s\S]*ADD CONSTRAINT fk_control_gov_docs_control_workspace/i);
  assert.match(links, /ALTER TABLE control_governance_documents[\s\S]*ADD CONSTRAINT fk_control_gov_docs_document_workspace/i);
  assert.match(links, /ALTER TABLE control_training_courses[\s\S]*ADD CONSTRAINT fk_control_training_control_workspace/i);
  assert.match(links, /ALTER TABLE governance_document_training_courses[\s\S]*ADD CONSTRAINT fk_gov_doc_training_document_workspace/i);
  assert.match(links, /ADD CONSTRAINT chk_control_gov_docs_relation/i);
  assert.match(links, /ADD CONSTRAINT chk_control_training_relation/i);
  assert.match(links, /ADD CONSTRAINT chk_gov_doc_training_relation/i);
  assert.match(links, /REFERENCES controls\(id, workspace_id\)/i);
  assert.match(links, /REFERENCES governance_documents\(id, workspace_id\)/i);
  assert.match(links, /course_id TEXT NOT NULL REFERENCES training_courses\(id\)/i);
  assert.doesNotMatch(links, /INSERT\s+INTO/i);
  assert.doesNotMatch(links, /ws-001/i);
});

test('risk methodology mode rationale is added without rewriting historical events', async () => {
  const rationale = await readFile(path.join(migrationDirectory, '20261203-risk-methodology-decision-rationale.sql'), 'utf8');

  assert.match(rationale, /ALTER TABLE risk_methodology_mode_events/i);
  assert.match(rationale, /ADD COLUMN IF NOT EXISTS rationale TEXT/i);
  assert.match(rationale, /char_length\(btrim\(rationale\)\) BETWEEN 10 AND 2000/i);
  assert.doesNotMatch(rationale, /UPDATE\s+risk_methodology_mode_events/i);
  assert.doesNotMatch(rationale, /INSERT\s+INTO/i);
});
