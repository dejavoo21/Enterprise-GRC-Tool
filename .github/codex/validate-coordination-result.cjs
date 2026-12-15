const fs = require('node:fs');
const paths = ['AGENTS.md', 'docs/development/LAFLO_TASK_QUEUE.md', '.github/workflows/enterprise-release-validation.yml'];
const exactKeys = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

function validateResult(o) {
  if (!exactKeys(o, ['status', 'verified_filename_presence', 'runner', 'next']) ||
      !exactKeys(o.verified_filename_presence, paths) ||
      !paths.every(p => typeof o.verified_filename_presence[p] === 'boolean') ||
      o.runner !== 'GitHub Actions read-only smoke test' ||
      o.next !== 'Human review of the run and security gates before enabling further tasks') return 'INVALID';
  const expected = paths.every(p => o.verified_filename_presence[p]) ? 'PASS' : 'BLOCKED';
  return o.status === expected ? expected : 'INVALID';
}
module.exports = { validateResult, paths };
if (require.main === module) {
  let status = 'INVALID';
  try {
    const filename = process.argv[2];
    if (fs.statSync(filename).size <= 8192) status = validateResult(JSON.parse(fs.readFileSync(filename, 'utf8')));
  } catch { /* Fail closed; never print arbitrary content. */ }
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'smoke_status=' + status + '\n');
  if (status === 'INVALID') process.exitCode = 1;
}
