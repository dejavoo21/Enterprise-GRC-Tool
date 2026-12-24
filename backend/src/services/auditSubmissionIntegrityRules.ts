// Compare the persisted submission, canonical Evidence link rows and displayed
// record before accepting an independent decision. No legacy snapshot is inferred.
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canonicalSet(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) return null;
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== 'string' || !uuidPattern.test(id)) return null;
    ids.push(id.toLowerCase());
  }
  if (new Set(ids).size !== ids.length) return null;
  return ids.sort();
}

export function sameAuditEvidenceReferences(...collections: unknown[]): boolean {
  if (collections.length < 2) return false;
  const first = canonicalSet(collections[0]);
  return first !== null && collections.slice(1).every(collection => {
    const ids = canonicalSet(collection);
    return ids !== null && ids.length === first.length && ids.every((id, index) => id === first[index]);
  });
}

type EvidenceSubmission = {
  actor_user_id: string;
  evidence_ids_snapshot: string[] | null;
};

type TestSubmission = EvidenceSubmission & {
  testing_result: string | null;
  conclusion_snapshot: string | null;
};

export function matchesAuditTestSubmission(
  current: { executed_by_user_id: string | null; testing_result: string; conclusion: string | null; evidence: string[] | null },
  canonicalLinks: string[],
  submissions: readonly TestSubmission[],
): boolean {
  if (submissions.length !== 1) return false;
  const submission = submissions[0];
  return Boolean(
    current.executed_by_user_id &&
    submission.actor_user_id === current.executed_by_user_id &&
    ['pass', 'fail', 'exception', 'observation'].includes(current.testing_result) &&
    submission.testing_result === current.testing_result &&
    typeof current.conclusion === 'string' &&
    current.conclusion === current.conclusion.trim() &&
    current.conclusion.length >= 10 && current.conclusion.length <= 4000 &&
    submission.conclusion_snapshot === current.conclusion &&
    sameAuditEvidenceReferences(current.evidence, canonicalLinks, submission.evidence_ids_snapshot)
  );
}

export function matchesAuditEvidenceSubmission(
  current: { submitted_by_user_id: string | null; linked_evidence: string[] | null; evidence_reuse_count: number },
  canonicalLinks: string[],
  submissions: readonly EvidenceSubmission[],
): boolean {
  if (submissions.length !== 1) return false;
  const submission = submissions[0];
  return Boolean(
    current.submitted_by_user_id &&
    submission.actor_user_id === current.submitted_by_user_id &&
    current.evidence_reuse_count === canonicalLinks.length &&
    sameAuditEvidenceReferences(current.linked_evidence, canonicalLinks, submission.evidence_ids_snapshot)
  );
}
