import { NextFunction, Request, Response } from 'express';
import {
  EnterpriseRoleKey,
  PermissionAction,
  PermissionModule,
  RolePermissionRecord,
  SodConflictRecord,
  StepUpPurpose,
} from '../types/accessGovernance.js';
import * as governanceRepo from '../repositories/accessGovernanceRepo.js';
import { appendGovernanceAuditLog, buildGovernanceAuditFromRequest } from '../services/governanceAuditService.js';
import { verifyStepUpVerificationToken } from '../services/authService.js';
import { getStepUpWindowMinutes } from '../services/authService.js';
import { findActiveSessionById } from '../repositories/authRepo.js';
import { delegatedPermissionAllowed, delegationPermissionKey } from '../services/groupGovernanceRules.js';
import {
  GOVERNANCE_PERMISSION_ACTIONS,
  GOVERNANCE_PERMISSION_MODULES,
} from '../services/accessGovernanceDefaults.js';

declare global {
  namespace Express {
    interface Request {
      enterpriseRoleId?: EnterpriseRoleKey | null;
    }
  }
}

export async function resolveEnterpriseRole(req: Request): Promise<EnterpriseRoleKey | null> {
  if (!req.authUser) {
    return null;
  }
  if (req.enterpriseRoleId) {
    return req.enterpriseRoleId;
  }
  const roleId = await governanceRepo.getEffectiveRoleForUser(req.authUser.workspaceId, req.authUser.userId);
  req.enterpriseRoleId = roleId;
  return roleId;
}

export async function hasRequestPermission(
  req: Request,
  moduleName: PermissionModule,
  action: PermissionAction,
): Promise<boolean> {
  if (!req.authUser) return false;
  if (req.authUser.delegationId) {
    if (['Users', 'Settings'].includes(moduleName)) return false;
    const sourceWorkspaceId = req.authUser.delegatedSourceWorkspaceId;
    if (!sourceWorkspaceId) return false;
    const sourceRoleId = await governanceRepo.getEffectiveRoleForUser(sourceWorkspaceId, req.authUser.userId);
    const providerRoleAllows = Boolean(
      sourceRoleId && await governanceRepo.hasPermission(sourceWorkspaceId, sourceRoleId as any, moduleName, action),
    );
    return delegatedPermissionAllowed({
      permissions: req.authUser.delegatedPermissions ?? [],
      moduleName,
      action,
      providerRoleAllows,
    });
  }
  const roleId = await resolveEnterpriseRole(req);
  return Boolean(roleId && await governanceRepo.hasPermission(req.authUser.workspaceId, roleId as any, moduleName, action));
}

function approvalBlocked(moduleName: PermissionModule, conflicts: Awaited<ReturnType<typeof governanceRepo.getUserSodConflicts>>) {
  return conflicts.some((conflict) => conflict.ruleTitle.toLowerCase().includes(moduleName.toLowerCase()));
}

export function filterEffectivePermissionKeys(input: {
  roleId: EnterpriseRoleKey;
  records: RolePermissionRecord[];
  conflicts: SodConflictRecord[];
  delegatedPermissions?: string[] | null;
}): string[] {
  const allowed = new Set(
    input.records
      .filter((record) => record.roleId === input.roleId && record.allowed)
      .map((record) => `${record.module}.${record.action}`),
  );

  return GOVERNANCE_PERMISSION_MODULES.flatMap((moduleName) =>
    GOVERNANCE_PERMISSION_ACTIONS.flatMap((action) => {
      if (!allowed.has(`${moduleName}.${action}`)) return [];
      if (action === 'approve' && approvalBlocked(moduleName, input.conflicts)) return [];
      if (
        input.delegatedPermissions &&
        !delegatedPermissionAllowed({
          permissions: input.delegatedPermissions,
          moduleName,
          action,
          providerRoleAllows: true,
        })
      ) return [];
      return [`${moduleName}.${action}`];
    }),
  );
}

export async function listRequestPermissionKeys(req: Request): Promise<string[]> {
  if (!req.authUser) return [];

  const sourceWorkspaceId = req.authUser.delegationId
    ? req.authUser.delegatedSourceWorkspaceId
    : req.authUser.workspaceId;
  if (!sourceWorkspaceId) return [];

  const roleId = req.authUser.delegationId
    ? await governanceRepo.getEffectiveRoleForUser(sourceWorkspaceId, req.authUser.userId)
    : await resolveEnterpriseRole(req);
  if (!roleId) return [];

  const [records, conflicts] = await Promise.all([
    governanceRepo.listRolePermissions(sourceWorkspaceId),
    governanceRepo.getUserSodConflicts(sourceWorkspaceId, req.authUser.userId),
  ]);
  return filterEffectivePermissionKeys({
    roleId,
    records,
    conflicts,
    delegatedPermissions: req.authUser.delegationId ? req.authUser.delegatedPermissions ?? [] : null,
  });
}

async function deny(req: Request, res: Response, message: string, action: string, permissionKey?: string) {
  if (req.authUser) {
    await appendGovernanceAuditLog(
      buildGovernanceAuditFromRequest(req, {
        action,
        targetType: 'permission',
        targetId: permissionKey ?? null,
        targetName: permissionKey ?? null,
        previousValue: null,
        newValue: null,
        outcome: 'Denied',
        notes: message,
      }),
    );
  }

  return res.status(403).json({
    data: null,
    error: {
      code: 'FORBIDDEN',
      message,
    },
  });
}

export function requirePermission(moduleName: PermissionModule, action: PermissionAction) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({
        data: null,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
      });
    }

    if (req.authUser.delegationId) {
      const key=delegationPermissionKey(moduleName,action);
      const sourceWorkspaceId=req.authUser.delegatedSourceWorkspaceId;
      if (!sourceWorkspaceId) return deny(req,res,'Delegated source workspace is unavailable.','delegated_permission_denied',key);
      const sourceRoleId=await governanceRepo.getEffectiveRoleForUser(sourceWorkspaceId,req.authUser.userId);
      const providerRoleAllows=Boolean(sourceRoleId&&await governanceRepo.hasPermission(sourceWorkspaceId,sourceRoleId as any,moduleName,action));
      if(!delegatedPermissionAllowed({permissions:req.authUser.delegatedPermissions??[],moduleName,action,providerRoleAllows})) return deny(req,res,['Users','Settings'].includes(moduleName)?'Administrative permissions cannot be delegated.':`Delegation or provider role does not grant ${moduleName}.${action}`,'delegated_permission_denied',key);
      if(action==='approve'){
        const conflicts=await governanceRepo.getUserSodConflicts(sourceWorkspaceId,req.authUser.userId);
        if(approvalBlocked(moduleName, conflicts)) return deny(req,res,`Segregation of duties conflict blocks ${moduleName}.${action}`,'sod_conflict_denied',key);
      }
      await appendGovernanceAuditLog(buildGovernanceAuditFromRequest(req,{action:'delegated_permission_used',targetType:'delegation',targetId:req.authUser.delegationId,targetName:key,previousValue:null,newValue:key,outcome:'Allowed',notes:`Provider workspace ${sourceWorkspaceId} used delegated permission ${key}.`}));
      return next();
    }

    const roleId = await resolveEnterpriseRole(req);
    if (!roleId) {
      return deny(req, res, 'No enterprise role is assigned for this workspace.', 'permission_denied');
    }

    const allowed = await governanceRepo.hasPermission(req.authUser.workspaceId, roleId as any, moduleName, action);
    if (!allowed) {
      return deny(req, res, `Missing permission ${moduleName}.${action}`, 'permission_denied', `${moduleName}.${action}`);
    }

    if (action === 'approve') {
      const conflicts = await governanceRepo.getUserSodConflicts(req.authUser.workspaceId, req.authUser.userId);
      if (approvalBlocked(moduleName, conflicts)) {
        return deny(req, res, `Segregation of duties conflict blocks ${moduleName}.${action}`, 'sod_conflict_denied', `${moduleName}.${action}`);
      }
    }

    next();
  };
}

export function requireModulePermissions(
  moduleName: PermissionModule,
  overrides?: Partial<Record<string, PermissionAction>>,
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const action = overrides?.[req.method] || defaultActionForMethod(req.method);
    return requirePermission(moduleName, action)(req, res, next);
  };
}

function defaultActionForMethod(method: string): PermissionAction {
  switch (method.toUpperCase()) {
    case 'GET':
      return 'view';
    case 'POST':
      return 'create';
    case 'PATCH':
    case 'PUT':
      return 'edit';
    case 'DELETE':
      return 'delete';
    default:
      return 'view';
  }
}

export function requireStepUp(purpose: StepUpPurpose) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser?.sessionId) {
      return res.status(401).json({
        data: null,
        error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
      });
    }

    const stepUpToken = (req.headers['x-step-up-token'] as string | undefined) || req.body?.stepUpToken;
    if (stepUpToken) {
      const payload = verifyStepUpVerificationToken(stepUpToken);
      if (
        payload &&
        payload.sub === req.authUser.userId &&
        payload.workspaceId === req.authUser.workspaceId &&
        payload.sessionId === req.authUser.sessionId &&
        payload.actionPurpose === purpose
      ) {
        const challenge = await governanceRepo.findValidStepUpChallenge(
          req.authUser.workspaceId,
          req.authUser.userId,
          req.authUser.sessionId,
          payload.stepUpTokenId,
          purpose,
        );
        if (challenge) {
          await governanceRepo.consumeStepUpChallenge(challenge.id);
          return next();
        }
      }
    }

    const session = await findActiveSessionById(req.authUser.sessionId);
    if (session?.lastStepUpAt) {
      const windowMs = getStepUpWindowMinutes() * 60 * 1000;
      if (new Date(session.lastStepUpAt).getTime() + windowMs > Date.now()) {
        return next();
      }
    }

    return res.status(428).json({
      data: null,
      error: {
        code: 'STEP_UP_REQUIRED',
        message: 'Step-up verification is required for this action.',
      },
    });
  };
}
