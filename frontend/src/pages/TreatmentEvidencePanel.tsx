import { useEffect, useMemo, useRef, useState } from 'react';
import { apiCall, API_BASE } from '../lib/api';
import { Button, Modal } from '../components';
import { useAuth } from '../context/AuthContext';

interface Evidence { id: string; name: string; type: string; linked_at?: string; last_reviewed_at?: string | null }
export function TreatmentEvidencePanel({ workspaceId, treatmentId }: { workspaceId?: string | null; treatmentId: string }) {
  const { hasPermission } = useAuth();
  const canViewEvidence = hasPermission('Evidence', 'view');
  const canEditLinks = canViewEvidence && hasPermission('Risks', 'edit');
  const [links,setLinks] = useState<Evidence[]>([]);
  const [choices,setChoices] = useState<Evidence[]>([]);
  const [selected,setSelected] = useState('');
  const [search,setSearch] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [retry,setRetry] = useState(0);
  const [unlinkCandidate,setUnlinkCandidate] = useState<Evidence|null>(null);
  const generation = useRef(0);
  const mutationSequence = useRef(0);
  const mutationLock = useRef(false);
  useEffect(() => {
    const request=++generation.current;
    mutationSequence.current += 1;
    mutationLock.current = false;
    setLinks([]);setChoices([]);setSelected('');setSearch('');setError('');setNotice('');setLoading(true);setSaving(false);setUnlinkCandidate(null);
    if (!canViewEvidence) { setLoading(false); return; }
    Promise.all([
      apiCall<{data:Evidence[]}>(`${API_BASE}/risk-treatments/${encodeURIComponent(treatmentId)}/evidence`),
      apiCall<{data:Evidence[]}>(`${API_BASE}/evidence`),
    ]).then(([linked,available])=>{if(request===generation.current){setLinks(linked.data);setChoices(available.data);setError('');}})
      .catch(e=>{if(request===generation.current)setError(e instanceof Error?e.message:'Unable to load evidence.');})
      .finally(()=>{if(request===generation.current)setLoading(false);});
    return ()=>{generation.current=request+1;};
  },[workspaceId,treatmentId,retry,canViewEvidence]);
  async function change(id:string,linked:boolean) {
    if (!canEditLinks || mutationLock.current) return;
    mutationLock.current = true;
    const request=++generation.current;
    const mutation=++mutationSequence.current;
    const capturedWorkspaceId=workspaceId;
    const capturedTreatmentId=treatmentId;
    const payload=JSON.stringify({evidenceId:id,linked});
    setSaving(true);setError('');setNotice('');
    try {
      const result=await apiCall<{data:Evidence[]}>(`${API_BASE}/risk-treatments/${encodeURIComponent(capturedTreatmentId)}/evidence`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:payload});
      if(request===generation.current&&capturedWorkspaceId===workspaceId&&capturedTreatmentId===treatmentId){setLinks(result.data);setSelected('');setNotice(linked?'Evidence linked. This does not certify its effectiveness.':'Evidence unlinked. The original record is unchanged.');}
    } catch(e){if(request===generation.current&&capturedWorkspaceId===workspaceId&&capturedTreatmentId===treatmentId)setError(e instanceof Error?e.message:'Unable to update evidence.');}
    finally{if(mutation===mutationSequence.current){mutationLock.current=false;if(request===generation.current)setSaving(false);}}
  }
  const availableChoices = useMemo(() => choices.filter(item=>!links.some(link=>link.id===item.id)),[choices,links]);
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchedChoices = useMemo(() => normalizedSearch
    ? availableChoices.filter(item=>`${item.name} ${item.type} ${item.id}`.toLocaleLowerCase().includes(normalizedSearch))
    : availableChoices,[availableChoices,normalizedSearch]);
  const visibleChoices = matchedChoices.slice(0,100);
  return <div className="rdEvidencePanel">
    <h3>Linked evidence ({links.length})</h3>
    <p>Link existing workspace evidence. Linking does not verify the content or complete the treatment.</p>
    {!canViewEvidence && <p role="status">Evidence is unavailable because Evidence.view permission is required.</p>}
    {loading && <p role="status">Loading evidence...</p>}
    {error && <div role="alert"><p>{error}</p><Button disabled={saving} onClick={()=>{setLoading(true);setRetry(value=>value+1);}}>Retry evidence</Button></div>}
    {notice && <p role="status">{notice}</p>}
    {!loading && !error && !links.length && <p>No evidence linked yet.</p>}
    <ul className="rdList">{links.map(item=><li key={item.id}><strong>{item.name}</strong><span>{item.type} · {item.last_reviewed_at?`Last reviewed ${new Date(item.last_reviewed_at).toLocaleDateString()}`:'Review not recorded'}</span><Button variant="ghost" disabled={saving||!canEditLinks} title={!canEditLinks?'Evidence linking requires Risks.edit and Evidence.view permissions.':undefined} onClick={()=>setUnlinkCandidate(item)} aria-label={`Review unlinking ${item.name}`}>Unlink</Button></li>)}</ul>
    <label>Search available evidence<input type="search" value={search} disabled={loading||saving||Boolean(error)||!canEditLinks} placeholder="Search by name, type or ID" onChange={event=>{setSearch(event.target.value);setSelected('');}} /></label>
    <p role="status">Showing {visibleChoices.length} of {matchedChoices.length} matching records ({availableChoices.length} available).{matchedChoices.length>visibleChoices.length?' Refine the search to narrow the list.':''}</p>
    <label>Evidence record<select aria-label="Evidence to link" value={selected} disabled={loading||saving||Boolean(error)||!visibleChoices.length||!canEditLinks} onChange={event=>setSelected(event.target.value)}><option value="">Select existing evidence</option>{visibleChoices.map(item=><option key={item.id} value={item.id}>{item.name} ({item.type})</option>)}</select></label>
    <Button disabled={!selected||saving||Boolean(error)||!canEditLinks} title={!canEditLinks?'Evidence linking requires Risks.edit and Evidence.view permissions.':undefined} onClick={()=>void change(selected,true)}>{saving?'Saving...':'Link evidence'}</Button>
    <Modal accessibleDialog isOpen={Boolean(unlinkCandidate)} title="Unlink treatment evidence" onClose={()=>{if(!saving)setUnlinkCandidate(null);}} footer={<><Button variant="ghost" disabled={saving} onClick={()=>setUnlinkCandidate(null)}>Cancel</Button><Button variant="primary" disabled={saving} onClick={()=>{const candidate=unlinkCandidate;if(candidate){setUnlinkCandidate(null);void change(candidate.id,false);}}}>{saving?'Unlinking...':'Confirm unlink'}</Button></>}><p>{unlinkCandidate?`Remove ${unlinkCandidate.name} from this treatment plan?`:''}</p><p>The Evidence record and its review history will remain unchanged. This action removes only the explicit treatment relationship and records an unlink event.</p></Modal>
  </div>;
}
