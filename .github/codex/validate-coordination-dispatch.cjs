const CONTRACT = Object.freeze({
  actor: 'dejavoo21',
  repository: 'dejavoo21/Enterprise-GRC-Tool',
  eventName: 'workflow_dispatch',
  ref: 'refs/heads/main',
  task: 'coordination-smoke',
});

const TASK_ID_PATTERN = /^LAFLO-CODEX-SMOKE-\d{8}-[A-Z0-9]{6,16}$/;
const SHA_PATTERN = /^[0-9a-f]{40}$/;

function validateCoordinationDispatch(input) {
  const errors = [];

  for (const [key, expected] of Object.entries(CONTRACT)) {
    if (input[key] !== expected) errors.push(`${key} is not authorised`);
  }

  if (!TASK_ID_PATTERN.test(input.taskId ?? '')) {
    errors.push('taskId does not match the approved unique ID format');
  }
  if (!SHA_PATTERN.test(input.expectedSha ?? '')) {
    errors.push('expectedSha must be a lowercase 40-character commit SHA');
  }
  if (input.sha !== input.expectedSha) {
    errors.push('expectedSha does not match the dispatched workflow commit');
  }
  if (input.runAttempt !== '1') {
    errors.push('GitHub reruns are disabled for v1; dispatch a reviewed new task ID');
  }
  if (input.costApproved !== 'true') {
    errors.push('the external API and Actions spending cap has not been acknowledged');
  }

  return errors;
}

function fromEnvironment(env) {
  return {
    actor: env.LAFLO_ACTOR,
    repository: env.LAFLO_REPOSITORY,
    eventName: env.LAFLO_EVENT_NAME,
    ref: env.LAFLO_REF,
    sha: env.LAFLO_SHA,
    task: env.LAFLO_TASK,
    taskId: env.LAFLO_TASK_ID,
    expectedSha: env.LAFLO_EXPECTED_SHA,
    costApproved: env.LAFLO_COST_APPROVED,
    runAttempt: env.LAFLO_RUN_ATTEMPT,
  };
}

module.exports = { validateCoordinationDispatch };

if (require.main === module) {
  const errors = validateCoordinationDispatch(fromEnvironment(process.env));
  if (errors.length > 0) {
    for (const error of errors) console.error(`::error::${error}`);
    process.exitCode = 1;
  } else {
    console.log('Trusted LAFLO read-only dispatch contract validated.');
  }
}
