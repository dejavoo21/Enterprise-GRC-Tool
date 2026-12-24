// Include the operator utility's focused mocked tests in the existing
// server-free CI discovery glob; never invoke its CLI or connect to PostgreSQL.
require('../../scripts/reconcile-release-readonly.test.cjs');
require('../../scripts/audit-recovery-preflight.test.cjs');
