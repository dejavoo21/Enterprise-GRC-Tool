import type { AuditFindingRecord, AuditPriority, AuditRiskLevel } from '../types/auditManagement.js';

export class AuditRemediationValidationError extends Error {
  constructor(message:string){super(message);this.name='AuditRemediationValidationError';}
}

const findingFields=new Set(['engagementId','findingId','title','description','rootCause','riskLevel','businessImpact','owner','targetDate']);
const recommendationFields=new Set(['findingRecordId','recommendation','owner','priority','dueDate']);
const actionFields=new Set(['findingRecordId','actionTitle','owner','deadline','dependencies']);
const riskLevels=new Set<AuditRiskLevel>(['low','medium','high','critical']);
const priorities=new Set<AuditPriority>(['low','medium','high','critical']);

function object(input:unknown,label:string){if(!input||typeof input!=='object'||Array.isArray(input))throw new AuditRemediationValidationError(`${label} input must be an object.`);return input as Record<string,unknown>;}
function text(value:unknown,label:string,max:number){if(typeof value!=='string'||!value.trim())throw new AuditRemediationValidationError(`${label} is required.`);const normalized=value.trim();if(normalized.length>max)throw new AuditRemediationValidationError(`${label} must be ${max} characters or fewer.`);return normalized;}
function allowed(record:Record<string,unknown>,fields:Set<string>,label:string){const unknown=Object.keys(record).filter(key=>!fields.has(key));if(unknown.length)throw new AuditRemediationValidationError(`Unsupported ${label} fields: ${unknown.join(', ')}.`);}
function date(value:unknown,label:string){const normalized=text(value,label,64);const parsed=new Date(normalized);if(Number.isNaN(parsed.getTime()))throw new AuditRemediationValidationError(`${label} must be a valid date.`);return parsed.toISOString();}
function stringList(value:unknown,label:string,maxItems=50){if(value==null)return[];if(!Array.isArray(value)||value.length>maxItems||value.some(item=>typeof item!=='string'||!item.trim()))throw new AuditRemediationValidationError(`${label} must contain no more than ${maxItems} text values.`);const normalized=value.map(item=>String(item).trim());if(new Set(normalized).size!==normalized.length)throw new AuditRemediationValidationError(`${label} values must be unique.`);return normalized;}

export type AuditFindingIntake=Pick<AuditFindingRecord,'engagementId'|'findingId'|'title'|'description'|'rootCause'|'riskLevel'|'businessImpact'|'owner'|'targetDate'>;
export function normalizeAuditFindingInput(input:unknown):AuditFindingIntake{
  const record=object(input,'Audit finding');allowed(record,findingFields,'audit finding');
  const riskLevel=text(record.riskLevel,'Risk level',20) as AuditRiskLevel;if(!riskLevels.has(riskLevel))throw new AuditRemediationValidationError('Risk level is not supported.');
  return{engagementId:text(record.engagementId,'Engagement',128),findingId:text(record.findingId,'Finding ID',128),title:text(record.title,'Title',500),description:text(record.description,'Description',4000),rootCause:text(record.rootCause,'Root cause',2000),riskLevel,businessImpact:text(record.businessImpact,'Business impact',4000),owner:text(record.owner,'Owner',500),targetDate:date(record.targetDate,'Target date')};
}

export type AuditRecommendationIntake={findingRecordId:string;recommendation:string;owner:string;priority:AuditPriority;dueDate:string};
export function normalizeAuditRecommendationInput(input:unknown):AuditRecommendationIntake{
  const record=object(input,'Audit recommendation');allowed(record,recommendationFields,'audit recommendation');
  const priority=text(record.priority,'Priority',20) as AuditPriority;if(!priorities.has(priority))throw new AuditRemediationValidationError('Priority is not supported.');
  return{findingRecordId:text(record.findingRecordId,'Finding',128),recommendation:text(record.recommendation,'Recommendation',4000),owner:text(record.owner,'Owner',500),priority,dueDate:date(record.dueDate,'Due date')};
}

export type AuditCorrectiveActionIntake={findingRecordId:string;actionTitle:string;owner:string;deadline:string;dependencies:string[]};
export function normalizeAuditCorrectiveActionInput(input:unknown):AuditCorrectiveActionIntake{
  const record=object(input,'Corrective action');allowed(record,actionFields,'corrective action');
  return{findingRecordId:text(record.findingRecordId,'Finding',128),actionTitle:text(record.actionTitle,'Action title',1000),owner:text(record.owner,'Owner',500),deadline:date(record.deadline,'Deadline'),dependencies:stringList(record.dependencies,'Dependencies')};
}
