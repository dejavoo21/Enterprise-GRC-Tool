import * as auditRepo from '../repositories/auditManagementRepo.js';
import type { AuditManagementState } from '../types/auditManagement.js';
import type { ReadinessArea, ReadinessItem, ReadinessSummary } from '../types/models.js';

export async function ensureAuditManagementWorkspaceState(workspaceId: string): Promise<AuditManagementState> {
  return auditRepo.getAuditManagementState(workspaceId);
}

export async function getLegacyReadinessSummary(workspaceId: string): Promise<ReadinessSummary[]> {
  const [areas, items] = await Promise.all([
    auditRepo.listReadinessAreas(workspaceId),
    auditRepo.listReadinessItems(workspaceId),
  ]);
  return Array.from(new Set(areas.map((area) => area.framework))).map((framework) => {
    const frameworkAreas = areas.filter((area) => area.framework === framework);
    const areaIds = new Set(frameworkAreas.map((area) => area.id));
    return {
      framework,
      readinessPercent: frameworkAreas.length
        ? Math.round(frameworkAreas.reduce((sum, area) => sum + area.score, 0) / frameworkAreas.length)
        : 0,
      totalAreas: frameworkAreas.length,
      readyAreas: frameworkAreas.filter((area) => area.status === 'ready').length,
      openItems: items.filter((item) => areaIds.has(item.areaId) && item.status !== 'ready').length,
    };
  });
}

export async function getLegacyReadinessAreas(workspaceId: string, framework?: string): Promise<ReadinessArea[]> {
  return auditRepo.listReadinessAreas(workspaceId, framework);
}

export async function getLegacyReadinessGaps(workspaceId: string, framework?: string): Promise<Array<ReadinessItem & { framework?: string; domain?: string }>> {
  return auditRepo.listReadinessItems(workspaceId, framework);
}
