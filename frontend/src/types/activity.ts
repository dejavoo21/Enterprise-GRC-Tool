/**
 * Activity Log Types
 */

export type ActivityEntityType =
  | 'control'
  | 'risk'
  | 'governance_document'
  | 'soa_document'
  | 'training_course'
  | 'training_engagement'
  | 'training_assignment'
  | 'awareness_campaign'
  | 'evidence'
  | 'link'
  | 'asset'
  | 'vendor'
  | 'vendor_assessment'
  | 'vendor_questionnaire'
  | 'vendor_subprocessor'
  | 'vendor_contract'
  | 'vendor_incident';

export type ActivityActionType =
  | 'create'
  | 'update'
  | 'delete'
  | 'status_change'
  | 'link'
  | 'unlink'
  | 'review'
  | 'other';

export interface ActivityLogEntry {
  id: string;
  workspaceId: string;
  userId: string;
  userEmail: string;
  entityType: ActivityEntityType;
  entityId: string;
  action: ActivityActionType;
  summary: string;
  details?: Record<string, unknown> | null;
  createdAt: string;
}

export interface ActivityLogFilters {
  entityType?: ActivityEntityType;
  entityId?: string;
  userId?: string;
  before?: string;
  limit?: number;
}
