import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from './index';
import { useWorkspace } from '../context/WorkspaceContext';
import { createMyAccessRequest, getMyAccessRequests, type SelfServiceAccessState } from '../services/accessRequests';
import type { EnterpriseRoleKey } from '../types/rbac';

const emptyState: SelfServiceAccessState = { currentRoleId: null, roles: [], requests: [] };

export function MyAccessRequests() {
  const { currentWorkspace } = useWorkspace();
  const workspaceRef = useRef(currentWorkspace.id);
  workspaceRef.current = currentWorkspace.id;
  const requestSequence = useRef(0);
  const submissionLock = useRef(false);
  const [state, setState] = useState(emptyState);
  const [requestedRoleId, setRequestedRoleId] = useState<EnterpriseRoleKey | ''>('');
  const [businessReason, setBusinessReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    const workspaceId = currentWorkspace.id;
    setLoading(true);
    setError('');
    try {
      const next = await getMyAccessRequests();
      if (sequence === requestSequence.current && workspaceId === workspaceRef.current) setState(next);
    } catch (cause) {
      if (sequence === requestSequence.current && workspaceId === workspaceRef.current) setError(cause instanceof Error ? cause.message : 'Your access requests could not be loaded.');
    } finally {
      if (sequence === requestSequence.current && workspaceId === workspaceRef.current) setLoading(false);
    }
  }, [currentWorkspace.id]);

  useEffect(() => {
    requestSequence.current += 1;
    submissionLock.current = false;
    setState(emptyState);
    setRequestedRoleId('');
    setBusinessReason('');
    setSubmitting(false);
    setSuccess('');
    void load();
    return () => { requestSequence.current += 1; };
  }, [load]);

  const requestableRoles = useMemo(() => state.roles.filter(role => role.id !== state.currentRoleId), [state.currentRoleId, state.roles]);
  const selectedRole = requestableRoles.find(role => role.id === requestedRoleId);
  const canSubmit = Boolean(requestedRoleId) && businessReason.trim().length >= 10 && businessReason.trim().length <= 1000;

  const submit = async () => {
    if (!canSubmit || !requestedRoleId || submissionLock.current) return;
    const workspaceId = currentWorkspace.id;
    submissionLock.current = true;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await createMyAccessRequest(requestedRoleId, businessReason.trim());
      if (workspaceId !== workspaceRef.current) return;
      setRequestedRoleId('');
      setBusinessReason('');
      setSuccess('Your request was submitted for independent review. Access has not changed.');
      await load();
    } catch (cause) {
      if (workspaceId === workspaceRef.current) setError(cause instanceof Error ? cause.message : 'Your access request could not be submitted.');
    } finally {
      submissionLock.current = false;
      if (workspaceId === workspaceRef.current) setSubmitting(false);
    }
  };

  return <section className="workflowAccessRequests" aria-labelledby="my-access-requests-title">
    <div className="workflowAccessRequestHeader"><div><h2 id="my-access-requests-title">My access requests</h2><p>Request a different role for this workspace. Submission does not grant access; an authorised independent reviewer must decide it.</p></div><Button variant="outline" disabled={loading || submitting} onClick={() => void load()}>Refresh requests</Button></div>
    {error && <div className="workflowNotice error" role="alert">{error}</div>}
    {success && <div className="workflowNotice success" role="status">{success}</div>}
    <form className="workflowAccessRequestForm" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label>Requested role<select required disabled={loading || submitting} value={requestedRoleId} onChange={event => setRequestedRoleId(event.target.value as EnterpriseRoleKey | '')}><option value="">Select a different active role</option>{requestableRoles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
      <label>Business reason<textarea required minLength={10} maxLength={1000} disabled={loading || submitting} value={businessReason} onChange={event => setBusinessReason(event.target.value)} placeholder="Explain why this role is required for your responsibilities" /></label>
      {selectedRole && <p className="workflowAccessRoleDescription">{selectedRole.description || 'No role description has been recorded.'}</p>}
      <Button type="submit" disabled={!canSubmit || loading || submitting}>{submitting ? 'Submitting request...' : 'Submit for review'}</Button>
    </form>
    <div className="workflowTableScroll"><table><thead><tr><th>Role</th><th>Submitted</th><th>Status</th><th>Reviewer</th><th>Decision notes</th></tr></thead><tbody>{state.requests.map(request => <tr key={request.id}><td>{request.requestedRoleName}</td><td>{new Date(request.requestDate).toLocaleString()}</td><td><span className="workflowBadge">{request.status.replaceAll('_', ' ')}</span></td><td>{request.reviewer || 'Awaiting review'}</td><td>{request.decisionNotes || 'No decision recorded'}</td></tr>)}</tbody></table></div>
    {!loading && state.requests.length === 0 && <p className="workflowEmpty">You have not submitted an access request in this workspace.</p>}
  </section>;
}
