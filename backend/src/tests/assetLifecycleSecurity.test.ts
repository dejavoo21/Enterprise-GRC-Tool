import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('asset routes apply action-specific permissions', () => {
  const routes = read('src/routes/assets.ts');
  const index = read('src/index.ts');
  assert.match(routes, /router\.use\(requirePermission\('Controls', 'view'\)\)/);
  assert.match(routes, /router\.post\('\/', requirePermission\('Controls', 'create'\)/);
  assert.match(routes, /router\.patch\('\/:id', requirePermission\('Controls', 'edit'\)/);
  assert.match(routes, /router\.post\('\/:id\/reviews', requirePermission\('Controls', 'approve'\)/);
  assert.match(routes, /router\.post\('\/:id\/verify', requirePermission\('Controls', 'approve'\)/);
  assert.doesNotMatch(index, /assets'.*requireModulePermissions\('Controls'\)/);
});

test('asset workspace actions consume the effective permission snapshot', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(page, /useAuth/);
  assert.match(page, /hasPermission\('Controls', 'create'\)/);
  assert.match(page, /hasPermission\('Controls', 'edit'\)/);
  assert.match(page, /hasPermission\('Controls', 'approve'\)/);
  assert.match(page, /hasPermission\('Risks', 'view'\)/);
  assert.match(page, /if \(!canCreate\) throw new Error\('Controls\.create permission is required\.'\)/);
  assert.match(page, /if \(!canEdit\) throw new Error\('Controls\.edit permission is required\.'\)/);
  assert.match(page, /if \(!canApprove \|\| !selectedAsset\) return/);
  assert.match(page, /disabled=\{!canEdit \|\| !canViewRisks\}/);
});

test('asset relationships derive target labels from workspace-scoped records', () => {
  const repository = read('src/repositories/assetsRepo.ts');
  const routes = read('src/routes/assets.ts');
  assert.match(repository, /target\.workspace_id = \$2 AND target\.id::text = \$5/);
  assert.match(repository, /target\.\$\{target\.label\}/);
  assert.doesNotMatch(routes, /targetName are required/);
  assert.doesNotMatch(routes, /targetName\s*}\s*=\s*req\.body/);
});

test('asset reviews commit the review, posture date and lifecycle event atomically', () => {
  const repository = read('src/repositories/assetsRepo.ts');
  const review = repository.slice(repository.indexOf('export async function createAssetReview'), repository.indexOf('export async function getAssetReviews'));
  assert.match(review, /SELECT id FROM assets WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(review, /INSERT INTO asset_reviews/);
  assert.match(review, /UPDATE assets SET last_review_date/);
  assert.match(review, /INSERT INTO asset_lifecycle_events/);
  assert.match(review, /await client\.query\('COMMIT'\)/);
  assert.match(review, /await client\.query\('ROLLBACK'\)/);
});

test('asset review identity and completion metadata are server owned', () => {
  const routes = read('src/routes/assets.ts');
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(routes, /reviewer: req\.authUser!\.email/);
  assert.match(routes, /status: 'completed' as const/);
  assert.match(routes, /completedAt: new Date\(\)\.toISOString\(\)/);
  assert.doesNotMatch(routes, /reviewType \|\| !req\.body\?\.reviewer/);
  assert.doesNotMatch(page, />Reviewer<input/);
  assert.match(page, /Reviewer identity and completion time are recorded from your signed-in approver account/);
});

test('asset auxiliary mutations validate exact supported values before persistence', () => {
  const routes = read('src/routes/assets.ts');
  assert.match(routes, /assetReviewTypes = new Set\(\['quarterly', 'annual', 'ad_hoc'\]\)/);
  assert.match(routes, /assetRelationshipTypes = new Set\(\['risk', 'control', 'evidence', 'policy', 'vendor', 'issue', 'audit'\]\)/);
  assert.match(routes, /assetBarcodeTypes = new Set\(\['code128', 'code39', 'ean13'\]\)/);
  assert.match(routes, /Review validation fields must be boolean values/);
  assert.match(routes, /Review notes must be a string no longer than 4000 characters/);
  assert.match(routes, /targetId: targetId\.trim\(\)/);
  assert.match(routes, /A supported barcodeType is required/);
  assert.doesNotMatch(routes, /const reviewInput = \{\s*\.\.\.req\.body/);
});

test('asset scan provenance is request-owned and the payload is bounded', () => {
  const routes = read('src/routes/assets.ts');
  const scan = routes.slice(routes.indexOf("router.post('/scan'"), routes.indexOf("router.get('/:id/events'"));
  assert.match(scan, /code\.length > 2048/);
  assert.match(scan, /const device = req\.get\('user-agent'\)/);
  assert.doesNotMatch(scan, /const \{ code, device \} = req\.body/);
  assert.doesNotMatch(scan, /typeof device === 'string'/);
});

test('asset location capture is atomic and server owns provenance metadata', () => {
  const repository = read('src/repositories/assetsRepo.ts');
  const routes = read('src/routes/assets.ts');
  const page = read('../frontend/src/pages/Assets.tsx');
  const location = repository.slice(repository.indexOf('export async function createAssetLocation'), repository.indexOf('export async function getAssetLocationHistory'));
  assert.match(location, /SELECT id FROM assets WHERE id=\$1 AND workspace_id=\$2 FOR UPDATE/);
  assert.match(location, /INSERT INTO asset_location_history/);
  assert.match(location, /UPDATE assets/);
  assert.match(location, /await client\.query\('COMMIT'\)/);
  assert.match(location, /await client\.query\('ROLLBACK'\)/);
  assert.match(routes, /capturedAt = new Date\(\)\.toISOString\(\)/);
  assert.match(routes, /source: 'browser_geolocation'/);
  assert.match(routes, /device = req\.get\('user-agent'\)/);
  assert.doesNotMatch(routes, /source: typeof req\.body\?\.source/);
  assert.doesNotMatch(page, /capturedAt: new Date\(\)\.toISOString\(\)/);
  assert.doesNotMatch(page, /source: 'browser_geolocation'/);
  assert.doesNotMatch(page, /device: navigator\.userAgent/);
});

test('asset location capture reports browser and persistence outcomes truthfully', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(page, /locationCaptureState/);
  assert.match(page, /Location capture is unavailable in this browser/);
  assert.match(page, /Location permission was denied/);
  assert.match(page, /Location capture timed out/);
  assert.match(page, /Unable to save the captured location/);
  assert.match(page, /Location captured successfully/);
  assert.match(page, /role="alert"/);
  assert.match(page, /role="status"/);
  assert.match(page, /timeout: 10_000/);
  assert.match(page, /const locationCaptureSequence = useRef\(0\)/);
  assert.match(page, /sequence !== locationCaptureSequence\.current/);
});

test('asset detail actions lock duplicate requests and report outcomes', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(page, /const runDetailAction = async/);
  assert.match(page, /const detailActionLock = useRef\(false\)/);
  assert.match(page, /if \(detailActionLock\.current\) return/);
  assert.match(page, /detailActionLock\.current = true/);
  assert.match(page, /detailActionLock\.current = false/);
  assert.match(page, /const detailActionSequence = useRef\(0\)/);
  assert.match(page, /Unable to \$\{action\}/);
  assert.match(page, /Asset verification recorded/);
  assert.match(page, /QR code regenerated/);
  assert.match(page, /Barcode regenerated/);
  assert.match(page, /Asset retired/);
  assert.match(page, /Asset disposed/);
});

test('asset risk linking uses a reviewed accessible dialog', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.doesNotMatch(page, /window\.(prompt|alert|confirm)/);
  assert.match(page, /function LinkRiskModal/);
  assert.match(page, /<Modal accessibleDialog/);
  assert.match(page, /No risk record will be created/);
  assert.match(page, /role="alert"/);
  assert.match(page, /const requestClose = \(\) => \{ if \(!submitting && !submitLock\.current\) onClose\(\); \};/);
  assert.match(page, /onClose=\{requestClose\} title="Link existing risk"/);
  assert.match(page, /apiCall<ApiResponse<Risk\[\]>>\('\/api\/v1\/risks'\)/);
  assert.match(page, /Search reference, title, owner or category/);
  assert.match(page, /Existing risk<select[\s\S]*disabled=\{submitting \|\| loadingRisks \|\| Boolean\(riskLoadError\)\}/);
  assert.doesNotMatch(page, /placeholder="Risk record ID"/);
});

test('asset mutation workflows use labelled accessible dialogs', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(page, /title="Add Enterprise Asset"/);
  assert.match(page, /title="Bulk Update Assets"/);
  assert.match(page, /title="Complete Asset Review"/);
  assert.equal((page.match(/<Modal accessibleDialog/g) || []).length, 4);
  assert.match(page, />Asset name<input/);
  assert.match(page, />Platform owner<input/);
  assert.match(page, />Lifecycle status<select/);
  assert.match(page, /Reviewer identity and completion time are recorded from your signed-in approver account/);
  assert.match(page, /if \(submitLock\.current \|\| !formData\.name\.trim\(\) \|\| !formData\.owner\.trim\(\)\) return;/);
  assert.match(page, /disabled=\{submitting \|\| !formData\.name\.trim\(\) \|\| !formData\.owner\.trim\(\)\}/);
  assert.doesNotMatch(page, /position: 'fixed', inset: 0/);
});

test('asset mutations synchronously lock captured values during persistence', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.equal((page.match(/const submitLock = useRef\(false\);/g) || []).length, 4);
  assert.equal((page.match(/if \(submitLock\.current\) return;/g) || []).length, 3);
  assert.equal((page.match(/submitLock\.current = true;/g) || []).length, 4);
  assert.equal((page.match(/submitLock\.current = false;/g) || []).length, 8);
  assert.equal((page.match(/const submitSequence = useRef\(0\);/g) || []).length, 4);
  assert.equal((page.match(/submitSequence\.current \+= 1;/g) || []).length, 4);
  assert.equal((page.match(/submission === submitSequence\.current/g) || []).length, 6);
  assert.equal((page.match(/submission !== submitSequence\.current/g) || []).length, 6);
  assert.equal((page.match(/!submitting && !submitLock\.current/g) || []).length, 4);
  assert.equal((page.match(/aria-busy=\{submitting\}/g) || []).length, 3);
  assert.equal((page.match(/<fieldset disabled=\{submitting\} style=\{\{ display: 'contents' \}\}>/g) || []).length, 3);
  assert.match(page, /\{submitting \? 'Creating\.\.\.' : 'Create Asset'\}/);
  assert.match(page, /\{submitting \? 'Updating\.\.\.' : 'Apply Changes'\}/);
  assert.match(page, /\{submitting \? 'Saving\.\.\.' : 'Complete Review'\}/);
  assert.match(page, /const reviewedPayload = \{ \.\.\.formData/);
  assert.match(page, /const reviewedNotes = notes;/);
  assert.match(page, /const reviewedRiskId = riskId\.trim\(\);/);
  assert.equal((page.match(/role="alert"/g) || []).length, 8);
});

test('asset bulk updates require a selection and at least one reviewed change', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(page, /if \(selectedCount === 0\) \{\s*setSubmitError\('Select at least one asset before applying a bulk update\.'\)/);
  assert.match(page, /if \(!Object\.values\(formData\)\.some/);
  assert.match(page, /disabled=\{submitting \|\| selectedCount === 0 \|\| !Object\.values\(formData\)\.some/);
  assert.match(page, /if \(selectedIds\.length === 0\) throw new Error\('Select at least one asset before applying a bulk update\.'\)/);
  assert.doesNotMatch(page, /title="No assets in the register yet"[\s\S]*?onClick=\{\(\) => setIsBulkModalOpen\(true\)\}>Bulk Update<\/Button>[\s\S]*?\) : \(/);
});

test('asset register refresh uses stable selection identity and restores route search', () => {
  const page = read('../frontend/src/pages/Assets.tsx');
  assert.match(page, /const selectedAssetId = selectedAsset\?\.asset\.id;/);
  assert.match(page, /else if \(selectedAssetId\) \{\s*const detail = await apiCall<ApiResponse<AssetDetailResponse>>\(`\$\{API_BASE\}\/\$\{selectedAssetId\}`\)/);
  assert.match(page, /\[currentWorkspace\.id, routeRecordId, search, statusFilter, typeFilter, selectedAssetId\]/);
  assert.doesNotMatch(page, /\[search, statusFilter, typeFilter, selectedAsset\]/);
  assert.match(page, /if \(routeSearch !== routeSearchRef\.current\) \{\s*routeSearchRef\.current = routeSearch;\s*setSearch\(routeSearch\)/);
  assert.match(page, /const requestSequence = useRef\(0\);/);
  assert.match(page, /const sequence = \+\+requestSequence\.current;/);
  assert.match(page, /if \(sequence !== requestSequence\.current \|\| requestedWorkspace !== workspaceRef\.current\) return;/);
  assert.match(page, /return \(\) => \{ sequenceRef\.current\+\+; \};/);
});
