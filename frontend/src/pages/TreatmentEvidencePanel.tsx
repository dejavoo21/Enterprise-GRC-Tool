import { useEffect, useMemo, useRef, useState } from 'react';
import { apiCall, API_BASE } from '../lib/api';
import { Button } from '../components';

interface Evidence { id: string; name: string; type: string; linked_at?: string; last_reviewed_at?: string | null }
export function TreatmentEvidencePanel({ workspaceId, treatmentId }: { workspaceId?: string | null; treatmentId: string }) {
  const [links,setLinks] = useState<Evidence[]>([]);
  const [choices,setChoices] = useState<Evidence[]>([]);
  const [selected,setSelected] = useState('');
  const [search,setSearch] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [retry,setRetry] = useState(0);
  const generation = useRef(0);
  const mutationSequence = useRef(0);
  const mutationLock = useRef(false);
  useEffect(() => {
    const request=++generation.current;
    mutationSequence.current += 1;
    mutationLock.current = false;
    setLinks([]);setChoices([]);setSelected('');setSearch('');setError('');setNotice('');setLoading(true);setSaving(false);
    Promise.all([
      apiCall<{data:Evidence[]}>(`${API_BASE}/risk-treatments/${encodeURIComponent(treatmentId)}/evidence`),
      apiCall<{data:Evidence[]}>(`${API_BASE}/evidence`),
    ]).then(([linked,available])=>{if(request===generation.current){setLinks(linked.data);setChoices(available.data);setError('');}})
      .catch(e=>{if(request===generation.current)setError(e instanceof Error?e.message:'Unable to load evidence.');})
      .finally(()=>{if(request===generation.current)setLoading(false);});
    return ()=>{generation.current=request+1;};
  },[workspaceId,treatmentId,retry]);
  async function change(id:string,linked:boolean) {
    if (mutationLock.current) return;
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
    {loading && <p role="status">Loading evidence...</p>}
    {error && <div role="alert"><p>{error}</p><Button disabled={saving} onClick={()=>{setLoading(true);setRetry(value=>value+1);}}>Retry evidence</Button></div>}
    {notice && <p role="status">{notice}</p>}
    {!loading && !error && !links.length && <p>No evidence linked yet.</p>}
    <ul className="rdList">{links.map(item=><li key={item.id}><strong>{item.name}</strong><span>{item.type} · {item.last_reviewed_at?`Last reviewed ${new Date(item.last_reviewed_at).toLocaleDateString()}`:'Review not recorded'}</span><Button variant="ghost" disabled={saving} onClick={()=>void change(item.id,false)} aria-label={`Unlink ${item.name}`}>Unlink</Button></li>)}</ul>
    <label>Search available evidence<input type="search" value={search} disabled={loading||saving||Boolean(error)} placeholder="Search by name, type or ID" onChange={event=>{setSearch(event.target.value);setSelected('');}} /></label>
    <p role="status">Showing {visibleChoices.length} of {matchedChoices.length} matching records ({availableChoices.length} available).{matchedChoices.length>visibleChoices.length?' Refine the search to narrow the list.':''}</p>
    <label>Evidence record<select aria-label="Evidence to link" value={selected} disabled={loading||saving||Boolean(error)||!visibleChoices.length} onChange={event=>setSelected(event.target.value)}><option value="">Select existing evidence</option>{visibleChoices.map(item=><option key={item.id} value={item.id}>{item.name} ({item.type})</option>)}</select></label>
    <Button disabled={!selected||saving||Boolean(error)} onClick={()=>void change(selected,true)}>{saving?'Saving...':'Link evidence'}</Button>
  </div>;
}
