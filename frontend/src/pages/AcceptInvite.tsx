import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { WorkspaceInvitationPreview } from '../types/workspace';
import './Login.css';

const API_BASE = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? 'https://enterprise-grc-tool-backend.up.railway.app' : '');

async function invitationRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}/api/v1/auth/invitations/${path}`, init);
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(result.error?.message || 'Unable to process invitation');
  return result.data as T;
}

export default function AcceptInvite() {
  const [params] = useSearchParams();
  const token = params.get('token')?.trim() || '';
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useAuth();
  const [preview, setPreview] = useState<WorkspaceInvitationPreview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const request = useRef(0);

  useEffect(() => {
    const current = ++request.current;
    if (!token) { setError('This invitation link is incomplete. Request a new invitation from your workspace administrator.'); return; }
    void invitationRequest<WorkspaceInvitationPreview>(`preview?token=${encodeURIComponent(token)}`)
      .then((data) => { if (current === request.current) setPreview(data); })
      .catch((caught) => { if (current === request.current) setError(caught instanceof Error ? caught.message : 'Invitation unavailable'); });
  }, [token]);

  const acceptExisting = async () => {
    if (!auth.token) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
      return;
    }
    setBusy(true); setError('');
    try {
      const accepted = await invitationRequest<{ workspaceId: string }>('accept', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ token }) });
      await auth.switchWorkspace(accepted.workspaceId);
      setComplete(true);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to accept invitation'); }
    finally { setBusy(false); }
  };

  const acceptNew = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await invitationRequest<{ workspaceId: string }>('accept-new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password, fullName }) });
      setComplete(true);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to accept invitation'); }
    finally { setBusy(false); }
  };

  return <main className="loginPage">
    <div className="loginBackdrop" aria-hidden="true" />
    <header className="loginHeader"><img src="/laflo-logo.png" alt="LAFLO" /><span aria-hidden="true" /><strong>Enterprise GRC Tool</strong></header>
    <section className="loginMain" aria-labelledby="invite-title">
      <aside className="loginMessage"><p className="loginEyebrow">Governed workspace access</p><h1 id="invite-title">Join your LAFLO workspace.</h1><p>Invitation access is verified, workspace-scoped, and recorded in the activity ledger.</p></aside>
      <section className="loginCard" aria-label="Workspace invitation">
        <header className="loginCardHeader"><span>Workspace invitation</span><h2>{complete ? 'Invitation accepted' : preview?.workspaceName || 'Review invitation'}</h2><p>{complete ? 'Your governed workspace access is ready.' : preview ? `${preview.email} · ${preview.role}` : 'Validating this invitation securely...'}</p></header>
        {error ? <div className="loginAlert loginAlertError" role="alert">{error}</div> : null}
        {complete ? <button className="loginPrimaryButton" type="button" onClick={() => navigate(auth.isAuthenticated ? '/' : '/login', { replace: true })}>{auth.isAuthenticated ? 'Open workspace' : 'Sign in'}</button> : null}
        {preview && !complete && preview.existingAccount ? <><div className="loginAlert loginAlertInfo">Sign in as {preview.email} using your normal MFA process, then return here to accept.</div><button className="loginPrimaryButton" type="button" disabled={busy} onClick={() => void acceptExisting()}>{busy ? 'Accepting...' : auth.isAuthenticated ? 'Accept invitation' : 'Sign in to accept'}</button></> : null}
        {preview && !complete && !preview.existingAccount ? <form className="loginForm" onSubmit={acceptNew}><fieldset className="loginFormFieldset" disabled={busy}><div className="loginField"><label htmlFor="invite-name">Full name</label><input id="invite-name" value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" /></div><div className="loginField"><label htmlFor="invite-password">Create password</label><input id="invite-password" type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /><small>Use at least 8 characters.</small></div><button className="loginPrimaryButton" type="submit" disabled={busy}>{busy ? 'Creating account...' : 'Create account and accept'}</button></fieldset></form> : null}
        {preview ? <p className="loginSupport">Invitation expires {new Date(preview.expiresAt).toLocaleString()}.</p> : null}
      </section>
      <aside className="loginCapabilityList"><section className="loginCapabilityDetail"><strong>Access is derived from the invitation</strong><p>The workspace and role cannot be changed from this page.</p><div><span>Workspace scoped</span><span>Audited</span><span>MFA preserved</span></div></section></aside>
    </section>
  </main>;
}
