import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RelationshipExplorer } from '../components/RelationshipExplorer';
import { EmptyStatePanel, PageHeader } from '../components';
import { useWorkspace } from '../context/WorkspaceContext';
import { getRelationshipContext } from '../services/relationships';
import type { EnterpriseRelationship } from '../types/relationships';

export function EnterpriseRelationshipDetail({ onNavigate }: { onNavigate: (key: string, search?: string) => void }) {
  const { workspaceId } = useWorkspace();
  const [params] = useSearchParams();
  const recordId = params.get('record')?.trim() || '';
  if (!recordId || !workspaceId) return <RelationshipUnavailable />;
  return <RelationshipRecord key={`${workspaceId}:${recordId}`} recordId={recordId} onNavigate={onNavigate} />;
}

function RelationshipUnavailable() {
  return <div style={{ display: 'grid', gap: 16 }}>
    <PageHeader title="Enterprise Relationship" description="Review a recorded direct relationship and its immutable history. No indirect dependency or impact score is inferred." />
    <EmptyStatePanel title="Relationship unavailable" description="The recorded relationship was not found in the active workspace or you do not have permission to view both related record types." />
  </div>;
}

function RelationshipRecord({ recordId, onNavigate }: { recordId: string; onNavigate: (key: string, search?: string) => void }) {
  const [relationship, setRelationship] = useState<EnterpriseRelationship | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const requestSequence = useRef(0);

  useEffect(() => {
    const sequence = ++requestSequence.current;
    let cancelled = false;
    void getRelationshipContext(recordId)
      .then(item => {
        if (cancelled || sequence !== requestSequence.current) return;
        setRelationship(item);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled && sequence === requestSequence.current) setStatus('unavailable');
      });
    return () => { cancelled = true; };
  }, [recordId]);

  return <div style={{ display: 'grid', gap: 16 }}>
    <PageHeader title="Enterprise Relationship" description="Review a recorded direct relationship and its immutable history. No indirect dependency or impact score is inferred." />
    {status === 'loading' ? <div role="status">Loading relationship...</div> : null}
    {status === 'unavailable' ? <EmptyStatePanel title="Relationship unavailable" description="The recorded relationship was not found in the active workspace or you do not have permission to view both related record types." /> : null}
    {status === 'ready' && relationship ? <RelationshipExplorer entityType={relationship.sourceEntityType} entityId={relationship.sourceEntityId} initialRelationshipId={relationship.id} onNavigate={onNavigate} /> : null}
  </div>;
}
