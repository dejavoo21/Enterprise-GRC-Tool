// Pure, fail-closed protocol. No network, shell, secrets, billing or Git mutations.
// Production adapter must authenticate GitHub events and persist transitions atomically.
const SHA = /^[a-f0-9]{40}$/;
const ID = /^[A-Z][A-Z0-9-]{7,63}$/;
const STATES = Object.freeze({
  PROPOSED: 'Proposed', APPROVED: 'Approved for offline development',
  RUNNING: 'Running', VALIDATED: 'Offline Validated',
  BLOCKED: 'Blocked', REVIEW: 'Review Ready', GATE: 'Awaiting Approval',
});
const only = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k));
function fail(reason) { throw new Error(reason); }
function admit({event, project, approval, ledger}) {
  if (!project || project.enabled !== true || project.mode !== 'read-only-smoke') fail('Project disabled');
  if (!event || event.name !== 'issue_comment' || event.action !== 'created' || event.isPR !== false ||
      event.repo !== project.repo || event.issue !== project.issue ||
      event.actorId !== project.trustedActorId || event.actorType !== 'User' ||
      !Number.isSafeInteger(event.commentId) || event.commentId <= 0 ||
      event.ref !== 'refs/heads/main') fail('Untrusted intake');
  if (typeof event.body !== 'string' || event.body.length > 250 || !event.body.startsWith('/coordination ')) fail('Invalid command');
  let task;
  try { task = JSON.parse(event.body.slice('/coordination '.length)); } catch { fail('Invalid command'); }
  if (!only(task, ['taskId', 'task', 'sha']) || typeof task.taskId !== 'string' ||
      !ID.test(task.taskId) || task.task !== 'coordination-smoke' ||
      typeof task.sha !== 'string' || !SHA.test(task.sha) || task.sha !== event.sha ||
      task.sha !== project.approvedSha) fail('Invalid scope');
  if (!approval || approval.enabled !== true || approval.repo !== event.repo ||
      approval.taskId !== task.taskId || approval.sha !== task.sha ||
      approval.costBoundVerified !== true || approval.scope !== 'read-only-smoke') fail('Approval required');
  const key = event.repo + '/' + task.taskId;
  if (ledger[key] || Object.values(ledger).some(x => x.repo === event.repo && x.commentId === event.commentId)) fail('Duplicate task');
  if (Object.values(ledger).some(x => x.repo === event.repo && [STATES.APPROVED, STATES.RUNNING].includes(x.state))) fail('Project busy');
  return {key, repo: event.repo, issue: event.issue, taskId: task.taskId, task: task.task, sha: task.sha,
    commentId: event.commentId, state: STATES.APPROVED, attempt: 0};
}
function start(record, runId) {
  if (record.state !== STATES.APPROVED || record.attempt !== 0 || !Number.isSafeInteger(runId) || runId <= 0) fail('Not runnable');
  return {...record, state: STATES.RUNNING, attempt: 1, runId};
}
// result MUST be obtained from authenticated Actions metadata + validated job output,
// never trusted from a free-form issue comment or from a model alone.
function finish(record, result) {
  if (record.state !== STATES.RUNNING || !only(result, ['repo','sha','taskId','runId','execution','smoke']) ||
      result.repo !== record.repo || result.sha !== record.sha || result.taskId !== record.taskId ||
      result.runId !== record.runId || !['success','failure','cancelled'].includes(result.execution) ||
      !['PASS','BLOCKED','UNVERIFIED'].includes(result.smoke)) fail('Uncorrelated result');
  if (result.execution !== 'success' && result.smoke !== 'UNVERIFIED') fail('Inconsistent result');
  return {...record, state: result.execution === 'success' && result.smoke === 'PASS' ? STATES.VALIDATED : STATES.BLOCKED,
    execution: result.execution, smoke: result.smoke};
}
function review(record, verified) {
  if (record.state !== STATES.VALIDATED || verified !== true) fail('Independent verification required');
  return {...record, state: STATES.REVIEW};
}
function next(record) {
  if (record.state !== STATES.REVIEW) fail('Review required');
  // No approval inheritance; every next task gets an independently scoped approval.
  return {...record, state: STATES.GATE};
}
module.exports = {STATES, admit, start, finish, review, next};
