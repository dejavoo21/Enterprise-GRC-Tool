import { apiCall } from '../lib/api';
import type { AccessRequest, EnterpriseRoleKey } from '../types/rbac';

export interface RequestableAccessRole {
  id: EnterpriseRoleKey;
  name: string;
  description: string;
}

export interface SelfServiceAccessState {
  currentRoleId: EnterpriseRoleKey | null;
  roles: RequestableAccessRole[];
  requests: AccessRequest[];
}

const unwrap = <T>(response: { data: T }) => response.data;

export async function getMyAccessRequests() {
  return unwrap(await apiCall<{ data: SelfServiceAccessState }>('/api/v1/admin/access-requests/self'));
}

export async function createMyAccessRequest(requestedRoleId: EnterpriseRoleKey, businessReason: string) {
  return unwrap(await apiCall<{ data: AccessRequest }>('/api/v1/admin/access-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestedRoleId, businessReason }),
  }));
}
