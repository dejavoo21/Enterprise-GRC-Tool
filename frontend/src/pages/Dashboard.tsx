import { useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  AuditIcon,
  Badge,
  Button,
  Card,
  PolicyIcon,
  ReportsIcon,
  RiskIcon,
  TrainingIcon,
  VendorIcon,
} from '../components';
import { useFrameworks } from '../context/FrameworkContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiCall, fetchAiGovernanceState, fetchBusinessContinuityState, fetchEsgState, fetchPrivacyState, fetchReportingCenterState } from '../lib/api';
import { theme } from '../theme';
import {
  adaptDashboardDataToRisks,
  type DashboardIssue,
  type DashboardVendor,
} from '@/services/grcEngine/dashboardRiskAdapter';
import { createEnterpriseRiskPosture } from '@/services/grcEngine/riskEngine';
import {
  buildChangeSignals,
  buildDashboardMetrics,
  buildFrameworkRows,
  buildInfoSecRows,
  buildWeightedRiskProfile,
  frameworkMatchesSelection,
  normalizeFrameworkKey,
  type Snapshot,
} from '@/services/dashboard/dashboardMetrics';
import { calculateVendorExposureScore } from '@/lib/vendorExposureMetrics';
import { buildUpcomingReviews, calculateEvidenceHealth } from '@/services/dashboard/shellSummary';
import { countOverdueSupplierReviews } from '@/lib/supplierReviewMetrics';
import { getExecutiveContinuousAssuranceWidgets } from '@/services/continuousAssurance/continuousAssurance';
import type { ControlWithFrameworks } from '@/types/control';
import './Dashboard.css';
import type { EvidenceItem } from '@/types/evidence';
import type { Risk as AppRisk } from '@/types/risk';
import type { VendorRiskAssessment } from '@/types/tprm';
import type { RegulatoryDashboardSummary } from '@/types/regulatory';
import type { ReportingCenterState } from '@/types/reportingCenter';
import type { BusinessContinuityState } from '@/types/resilience';
import type { AiGovernanceState } from '@/types/aiGovernance';
import type { EsgState } from '@/types/esg';
import type { PrivacyState } from '@/types/privacy';
import {
  SectionContainer,
  WorkspaceEmptyState,
  border,
  severityVariant,
  titleCase,
  type Tone,
} from './dashboard/DashboardSections';
import { EnhancedRiskHeatmap } from './dashboard/DashboardEnterprisePanels';

interface DashboardProps {
  onNavigate?: (path: string) => void;
  variant?: 'overview' | 'dashboard';
}

const EXECUTIVE_DASHBOARD_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'risk-compliance', label: 'Risk & Compliance' },
  { id: 'assurance', label: 'Assurance' },
  { id: 'forecasts', label: 'Forecasts' },
  { id: 'intelligence', label: 'Intelligence' },
  { id: 'board-reporting', label: 'Board Reporting' },
] as const;

type ExecutiveDashboardTab = (typeof EXECUTIVE_DASHBOARD_TABS)[number]['id'];

interface TrainingDashboardSummary {
  overallCompletionRate?: number;
  overdueAssignments?: number;
  activeCampaigns?: number;
}

interface AuditSummaryItem {
  framework: string;
  readinessPercent: number;
  openItems: number;
}

type DashboardRegulatorySummary = RegulatoryDashboardSummary;

interface DashboardRiskIntelligenceSummary {
  summary: {
    appetiteBreaches: number;
    capacityBreaches: number;
    criticalKris: number;
  };
  executiveSummary: string[];
  topRisk?: { title: string; dynamicScore: number };
  topForecast?: { scopeLabel: string; predicted90DayScore: number };
}

interface DashboardRiskIntelligenceResponse {
  dashboard: {
    summary: {
      appetiteBreaches: number;
      capacityBreaches: number;
      criticalKris: number;
    };
    executiveSummary: string[];
    committeeView?: {
      topRisks?: Array<{ title: string; dynamicScore: number }>;
    };
    forecasts?: Array<{ scopeLabel: string; predicted90DayScore: number }>;
  };
}

type DashboardState = {
  controls: ControlWithFrameworks[];
  risks: AppRisk[];
  vendors: DashboardVendor[];
  vendorAssessments: VendorRiskAssessment[];
  evidence: EvidenceItem[];
  governanceDocuments: Array<{ id: string }>;
  reviewTasks: Array<{ id: string; status?: string }>;
  issues: DashboardIssue[];
};

const FRAMEWORK_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All Frameworks' },
  { value: 'CIS Controls', label: 'CIS Controls' },
  { value: 'COBIT', label: 'COBIT' },
  { value: 'Custom', label: 'Custom' },
  { value: 'EU AI Act', label: 'EU AI Act' },
  { value: 'GDPR', label: 'GDPR' },
  { value: 'HIPAA', label: 'HIPAA' },
  { value: 'HITRUST CSF', label: 'HITRUST CSF' },
  { value: 'ISO 27001', label: 'ISO 27001' },
  { value: 'ISO 27701', label: 'ISO 27701' },
  { value: 'ISO 42001 (AI)', label: 'ISO 42001 (AI)' },
  { value: 'NIST 800-53', label: 'NIST 800-53' },
  { value: 'NIST CSF', label: 'NIST CSF' },
  { value: 'NIS2', label: 'NIS2' },
  { value: 'PCI DSS', label: 'PCI DSS' },
  { value: 'SOC 1', label: 'SOC 1' },
  { value: 'SOC 2', label: 'SOC 2' },
];

const DEFAULT_DASHBOARD_FRAMEWORKS = [
  'ISO 27001',
  'ISO 27701',
  'ISO 42001 (AI)',
  'NIST CSF',
  'NIST 800-53',
  'CIS Controls',
  'SOC 2',
  'PCI DSS',
] as const;

function avg(values: number[]) {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function getToneFromScore(score: number, healthy = 75, attention = 55): Tone {
  if (score >= healthy) return 'success';
  if (score >= attention) return 'warning';
  return 'critical';
}

function getToneFromCount(count: number, warningAt = 1, criticalAt = 3): Tone {
  if (count >= criticalAt) return 'critical';
  if (count >= warningAt) return 'warning';
  return 'success';
}

function toneAccent(tone: Tone) {
  if (tone === 'critical') return theme.colors.semantic.danger;
  if (tone === 'warning') return theme.colors.semantic.warning;
  if (tone === 'success') return theme.colors.semantic.success;
  return theme.colors.primary;
}

function parseDate(value?: string | Date | null) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatPercent(value: number) {
  return `${clamp(value)}%`;
}

function formatOptionalPercent(value: number | null | undefined) {
  return value == null ? 'Not assessed' : formatPercent(value);
}

type TrendPoint = {
  label: string;
  value: number;
};

type ExecutiveAlertItem = {
  label: string;
  count: number;
  severity: Tone;
  routeKey: string;
  note: string;
};

type ExecutiveCalendarItem = {
  title: string;
  dueDate: string;
  owner: string;
  status: string;
  routeKey: string;
};

type CrossDomainLink = {
  label: string;
  count: number | 'Not assessed';
  status: Tone;
  affectedDomains: string;
  routeKey: string;
};

function buildMonthlySeries(
  values: Array<string | Date | null | undefined>,
  months = 6,
  accessor?: (date: Date) => number,
): TrendPoint[] {
  const now = new Date();
  const buckets = Array.from({ length: months }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (months - index - 1), 1);
    return {
      key: `${date.getFullYear()}-${date.getMonth()}`,
      label: date.toLocaleString('en-GB', { month: 'short' }),
      value: 0,
    };
  });
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  values.forEach((value) => {
    const parsed = parseDate(value);
    if (!parsed) return;
    const key = `${parsed.getFullYear()}-${parsed.getMonth()}`;
    const bucket = byKey.get(key);
    if (!bucket) return;
    bucket.value += accessor ? accessor(parsed) : 1;
  });

  return buckets;
}

function buildFixedTickValues(min: number, max: number, count = 4) {
  if (count <= 1) return [Math.round(max)];
  const step = (max - min) / (count - 1);
  return Array.from({ length: count }, (_, index) => Math.round((max - step * index) * 10) / 10);
}

function buildTrendDomain(
  values: number[],
  options?: {
    clampMin?: number;
    clampMax?: number;
    minPadding?: number;
    paddingRatio?: number;
    preferZeroFloor?: boolean;
  },
) {
  if (!values.length) {
    return {
      min: options?.clampMin ?? 0,
      max: options?.clampMax ?? 100,
    };
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const range = Math.max(1, rawMax - rawMin);
  const minPadding = options?.minPadding ?? 2;
  const padding = Math.max(minPadding, range * (options?.paddingRatio ?? 0.16));
  let min = rawMin - padding;
  let max = rawMax + padding;

  if (options?.preferZeroFloor && rawMin <= padding * 1.15) {
    min = 0;
  }

  if (typeof options?.clampMin === 'number') {
    min = Math.max(options.clampMin, min);
  }

  if (typeof options?.clampMax === 'number') {
    max = Math.min(options.clampMax, max);
  }

  if (max <= min) {
    max = min + Math.max(1, range);
  }

  return {
    min: Math.round(min * 10) / 10,
    max: Math.round(max * 10) / 10,
  };
}

function getKpiStatusLabel(label: string, score: number, tone: Tone) {
  if (label === 'Enterprise Risk Score') {
    if (score >= 80) return 'Good';
    if (score >= 65) return 'Medium High';
    return 'Needs Attention';
  }
  if (label === 'Audit Readiness') {
    return score >= 80 ? 'Good' : 'Needs Attention';
  }
  if (label === 'Vendor Exposure' || label === 'AI Governance Score') {
    return tone === 'success' ? 'Good' : 'Moderate';
  }
  if (label === 'Resilience Score') {
    return score >= 75 ? 'Good' : 'Moderate';
  }
  return tone === 'critical' ? 'Needs Attention' : tone === 'warning' ? 'Moderate' : 'Good';
}

function CompactPrimaryKpi({
  label,
  value,
  tone,
  statusLabel,
  delta,
  onClick,
}: {
  label: string;
  value: string | number;
  tone: Tone;
  statusLabel: string;
  delta?: string;
  onClick?: () => void;
}) {
  const accent =
    tone === 'critical'
      ? theme.colors.semantic.danger
      : tone === 'warning'
        ? theme.colors.semantic.warning
        : theme.colors.semantic.success;
  const resolvedValue =
    typeof value === 'number'
      ? `${Math.round(value)}${label.toLowerCase().includes('score') || label.toLowerCase().includes('readiness') || label.toLowerCase().includes('exposure') ? ' /100' : ''}`
      : value;
  const normalizedValue = typeof resolvedValue === 'string' ? resolvedValue.replace(' / 100', ' /100') : String(resolvedValue);
  const parts = typeof normalizedValue === 'string' ? normalizedValue.split(' /') : [String(normalizedValue)];
  const mainValue = parts[0];
  const suffixValue = parts.length > 1 ? `/${parts[1]}` : '';
  const padding = 14;
  const minHeight = 148;
  const labelSize = '12.5px';
  const valueSize = '2.5rem';
  const suffixSize = '0.95rem';
  const deltaSize = '10.5px';
  const cardShadow = '0 12px 24px rgba(15, 23, 42, 0.045)';
  const trendLabel = delta || 'No trend';

  return (
    <Card
      style={{
        border,
        background: theme.colors.surface,
        padding,
        minHeight,
        boxShadow: cardShadow,
        cursor: onClick ? 'pointer' : 'default',
      }}
      onClick={onClick}
    >
      <div style={{ display: 'grid', height: '100%', alignItems: 'stretch' }}>
        <div style={{ display: 'grid', gap: 14, minWidth: 0, alignContent: 'start' }}>
          <div
            style={{
              fontSize: labelSize,
              color: theme.colors.text.secondary,
              fontWeight: theme.typography.weights.medium,
              lineHeight: 1.2,
            }}
          >
            {label}
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, color: theme.colors.text.main, minWidth: 0, paddingTop: 2, paddingBottom: 4, minHeight: 50 }}>
            <span style={{ fontSize: valueSize, fontWeight: theme.typography.weights.bold, lineHeight: 0.92 }}>{mainValue}</span>
            {suffixValue ? <span style={{ fontSize: suffixSize, color: theme.colors.text.secondary, fontWeight: theme.typography.weights.semibold }}>{suffixValue}</span> : null}
          </div>
          <div style={{ display: 'grid', gap: 8, marginTop: 'auto', paddingTop: 2 }}>
            <Badge variant={tone === 'critical' ? 'danger' : tone === 'warning' ? 'warning' : 'success'} size="sm">
              {statusLabel}
            </Badge>
            <div style={{ fontSize: deltaSize, color: accent, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left' }}>
              {trendLabel}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function MetricRing({
  value,
  label,
  tone,
}: {
  value: number | null;
  label: string;
  tone: Tone;
}) {
  const bounded = value === null ? 0 : clamp(value);
  const circumference = 2 * Math.PI * 42;
  const accent = toneAccent(tone);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '168px minmax(0, 1fr)', gap: theme.spacing[2], alignItems: 'center' }}>
      <div style={{ position: 'relative', width: 160, height: 160, display: 'grid', placeItems: 'center', minWidth: 0 }}>
        <svg width="160" height="160" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="42" fill="none" stroke={theme.colors.borderLight} strokeWidth="10" />
          <circle
            cx="60"
            cy="60"
            r="42"
            fill="none"
            stroke={accent}
            strokeWidth="10"
            strokeDasharray={`${(bounded / 100) * circumference} ${circumference}`}
            strokeLinecap="round"
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <div style={{ transform: 'translateY(-2px)' }}>
            <div style={{ fontSize: value === null ? '1rem' : '2.2rem', fontWeight: theme.typography.weights.bold, color: theme.colors.text.main, lineHeight: 0.95 }}>{value === null ? 'Not assessed' : `${bounded}%`}</div>
            <div style={{ marginTop: 2, fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary, lineHeight: 1.05 }}>{label}</div>
          </div>
        </div>
      </div>
      <div />
    </div>
  );
}

function useTrendInteraction(pointCount: number, width: number, chartLeft: number, chartWidth: number) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const activeIndex = pinnedIndex ?? hoveredIndex;

  const resolveIndex = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (pointCount <= 1) return 0;
    const bounds = event.currentTarget.getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * width;
    const step = chartWidth / (pointCount - 1);
    return Math.max(0, Math.min(pointCount - 1, Math.round((svgX - chartLeft) / step)));
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'mouse' && pinnedIndex === null) setHoveredIndex(resolveIndex(event));
  };
  const onPointerLeave = () => setHoveredIndex(null);
  const onClick = (event: ReactPointerEvent<SVGSVGElement>) => {
    const nextIndex = resolveIndex(event);
    setPinnedIndex((current) => current === nextIndex ? null : nextIndex);
  };
  const onKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    if (event.key === 'Escape') {
      setPinnedIndex(null);
      setHoveredIndex(null);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    setPinnedIndex((current) => Math.max(0, Math.min(pointCount - 1, (current ?? 0) + direction)));
  };

  return { activeIndex, pinnedIndex, onPointerMove, onPointerLeave, onClick, onKeyDown };
}

function TrendTooltip({
  title,
  rows,
  leftPercent,
  pinned,
}: {
  title: string;
  rows: Array<{ label: string; value: string | number; color: string }>;
  leftPercent: number;
  pinned: boolean;
}) {
  return (
    <div className="executiveTrendTooltip" style={{ left: `${Math.max(18, Math.min(82, leftPercent))}%` }} role="status" aria-live="polite">
      <div className="executiveTrendTooltipTitle">{title}{pinned ? <span>Selected</span> : null}</div>
      {rows.map((row) => (
        <div key={row.label} className="executiveTrendTooltipRow">
          <span aria-hidden="true" style={{ background: row.color }} />
          <span>{row.label}</span>
          <strong>{row.value}</strong>
        </div>
      ))}
    </div>
  );
}

function MultiLineTrendChart({
  series,
  emptyMessage,
  minValue,
  maxValue,
}: {
  series: Array<{ label: string; color: string; points: TrendPoint[] }>;
  emptyMessage: string;
  minValue?: number;
  maxValue?: number;
}) {
  const normalized = series.filter((item) => item.points.length);
  const width = 720;
  const chartLeft = 38;
  const chartRight = 12;
  const chartWidth = width - chartLeft - chartRight;
  const interaction = useTrendInteraction(normalized[0]?.points.length || 0, width, chartLeft, chartWidth);
  const allValues = normalized.flatMap((item) => item.points.map((point) => point.value));
  const max = Math.max(...allValues);
  const min = Math.min(...allValues);
  if (!normalized.length || max === 0) return <EmptyChartState message={emptyMessage} />;

  const height = 260;
  const chartTop = 12;
  const chartBottom = 28;
  const paddedMin = minValue ?? Math.max(0, min - Math.max(1, (max - min) * 0.14));
  const paddedMax = maxValue ?? (max + Math.max(1, (max - min) * 0.08));
  const range = Math.max(paddedMax - paddedMin, 1);
  const tickValues = buildFixedTickValues(paddedMin, paddedMax, 4);

  return (
    <div style={{ display: 'grid', gap: theme.spacing[1] }}>
      <div aria-label="Risk severity legend" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
        {normalized.map((item) => (
          <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary, padding: '6px 11px', border: `1px solid ${theme.colors.borderLight}`, borderRadius: theme.borderRadius.full, background: theme.colors.surfaceHover }}>
            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: theme.borderRadius.full, background: item.color }} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
      <div className="executiveTrendChartInteractive">
      <svg role="img" aria-label="Twelve month risk record update activity by current severity. Use left and right arrow keys to inspect months, and Escape to dismiss the selection." viewBox={`0 0 ${width} ${height + 4}`} style={{ width: '100%', height: 250 }} tabIndex={0} onPointerMove={interaction.onPointerMove} onPointerLeave={interaction.onPointerLeave} onClick={interaction.onClick} onKeyDown={interaction.onKeyDown}>
        {normalized[0]?.points.map((point, index) => {
          const step = normalized[0].points.length > 1 ? chartWidth / (normalized[0].points.length - 1) : chartWidth;
          const x = chartLeft + index * step;
          return <line key={`risk-grid-${point.label}`} x1={x} y1={chartTop} x2={x} y2={height - chartBottom} stroke="rgba(148, 163, 184, 0.16)" strokeDasharray="2 6" />;
        })}
        {tickValues.map((tick) => {
          const y = chartTop + (height - chartTop - chartBottom) - ((tick - paddedMin) / range) * (height - chartTop - chartBottom);
          return (
            <g key={tick}>
              <line x1={chartLeft} y1={y} x2={width - chartRight} y2={y} stroke="rgba(148, 163, 184, 0.22)" strokeDasharray="2 6" />
              <text x={chartLeft - 8} y={y + 5} textAnchor="end" fontSize="11" fill={theme.colors.text.secondary}>
                {tick}
              </text>
            </g>
          );
        })}
        {normalized.map((item) => {
          const step = item.points.length > 1 ? chartWidth / (item.points.length - 1) : chartWidth;
          const line = item.points
            .map((point, index) => {
              const x = chartLeft + index * step;
              const y = chartTop + (height - chartTop - chartBottom) - ((point.value - paddedMin) / range) * (height - chartTop - chartBottom);
              return `${x},${Math.max(chartTop, y)}`;
            })
            .join(' ');

          return (
            <g key={item.label}>
              <polyline
                fill="none"
                stroke={item.color}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={line}
              />
              {item.points.map((point, index) => {
                const x = chartLeft + index * step;
                const y = chartTop + (height - chartTop - chartBottom) - ((point.value - paddedMin) / range) * (height - chartTop - chartBottom);
                return (
                  <circle
                    key={`${item.label}-${point.label}`}
                    cx={x}
                    cy={Math.max(chartTop, y)}
                    r="3.6"
                    fill={item.color}
                    stroke={theme.colors.surface}
                    strokeWidth="1.5"
                  />
                );
              })}
            </g>
          );
        })}
        {interaction.activeIndex !== null ? (() => {
          const index = interaction.activeIndex;
          const step = normalized[0].points.length > 1 ? chartWidth / (normalized[0].points.length - 1) : chartWidth;
          const x = chartLeft + index * step;
          return <g aria-hidden="true">
            <line x1={x} y1={chartTop} x2={x} y2={height - chartBottom} className="executiveTrendCrosshair" />
            {normalized.map((item) => {
              const point = item.points[index];
              if (!point) return null;
              const y = chartTop + (height - chartTop - chartBottom) - ((point.value - paddedMin) / range) * (height - chartTop - chartBottom);
              return <circle key={`active-${item.label}`} cx={x} cy={Math.max(chartTop, y)} r="6" fill={item.color} stroke={theme.colors.surface} strokeWidth="2.5" />;
            })}
          </g>;
        })() : null}
      </svg>
      {interaction.activeIndex !== null ? (() => {
        const index = interaction.activeIndex;
        const point = normalized[0].points[index];
        return point ? <TrendTooltip title={`Month: ${point.label}`} rows={normalized.map((item) => ({ label: item.label, value: item.points[index]?.value ?? '-', color: item.color }))} leftPercent={(chartLeft + index * (chartWidth / Math.max(normalized[0].points.length - 1, 1))) / width * 100} pinned={interaction.pinnedIndex !== null} /> : null;
      })() : null}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${normalized[0]?.points.length || 0}, minmax(0, 1fr))`,
          gap: theme.spacing[2],
          marginTop: 2,
          paddingLeft: chartLeft,
          paddingRight: chartRight,
        }}
      >
        {normalized[0]?.points.map((point) => (
          <div key={point.label} style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary, textAlign: 'center' }}>
            {point.label}
          </div>
        ))}
      </div>
    </div>
  );
}

function SecondaryIndicator({
  label,
  value,
  detail,
  tone,
  onClick,
}: {
  label: string;
  value: string | number;
  detail: string;
  tone: Tone;
  onClick?: () => void;
}) {
  return (
    <Card
      style={{ border, background: theme.colors.surface, padding: theme.spacing[2], cursor: onClick ? 'pointer' : 'default' }}
      onClick={onClick}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing[2] }}>
        <div>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</div>
          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.lg, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{value}</div>
        </div>
        <Badge variant={tone === 'critical' ? 'danger' : tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'default'} size="sm">
          {detail}
        </Badge>
      </div>
    </Card>
  );
}

function OverviewCard({
  icon,
  title,
  metric,
  trend,
  tone,
  cta,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  metric: string;
  trend: string;
  tone: Tone;
  cta: string;
  onClick: () => void;
}) {
  return (
    <Card style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing[2] }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2], color: theme.colors.primary }}>
          {icon}
          <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{title}</span>
        </div>
        <Badge variant={tone === 'critical' ? 'danger' : tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'default'} size="sm">{trend}</Badge>
      </div>
      <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{metric}</div>
      <div style={{ marginTop: theme.spacing[3] }}>
        <Button variant="secondary" onClick={onClick}>{cta}</Button>
      </div>
    </Card>
  );
}

function EmptyChartState({ message }: { message: string }) {
  return <div style={{ padding: `${theme.spacing[5]} 0`, textAlign: 'center', fontSize: theme.typography.sizes.sm, color: theme.colors.text.muted }}>{message}</div>;
}

function ChartPanel({
  title,
  subtitle,
  summary,
  children,
  priority = 'default',
  compact = false,
}: {
  title: string;
  subtitle: string;
  summary?: ReactNode;
  children: ReactNode;
  priority?: 'primary' | 'default' | 'supporting';
  compact?: boolean;
}) {
  return (
    <SectionContainer title={title} subtitle={subtitle} action={summary} priority={priority} compact={compact}>
      <div style={{ display: 'grid', gap: compact ? 3 : 6 }}>{children}</div>
    </SectionContainer>
  );
}

type ExecutiveTrendMetric = {
  label: string;
  value: string | number;
  color: string;
};

function ExecutiveTrendCard({
  title,
  subtitle,
  actionLabel,
  onAction,
  metrics,
  children,
}: {
  title: string;
  subtitle: string;
  actionLabel: string;
  onAction: () => void;
  metrics: ExecutiveTrendMetric[];
  children: ReactNode;
}) {
  return (
    <Card className="executiveTrendCard" style={{ padding: 0, overflow: 'hidden', border, background: theme.colors.surface }}>
      <div className="executiveTrendCardHeader">
        <div>
          <h2 className="executiveTrendCardTitle">{title}</h2>
          <p className="executiveTrendCardSubtitle">{subtitle}</p>
        </div>
        <Button variant="secondary" onClick={onAction} aria-label={actionLabel}>
          <span>{actionLabel}</span>
          <span aria-hidden="true" style={{ marginLeft: 8 }}>→</span>
        </Button>
      </div>
      <div className="executiveTrendCardChart">{children}</div>
      <div className="executiveTrendMetricStrip" aria-label={`${title} summary`}>
        {metrics.map((metric) => (
          <div key={metric.label} className="executiveTrendMetric">
            <span>{metric.label}</span>
            <strong style={{ color: metric.color }}>{metric.value}</strong>
          </div>
        ))}
      </div>
    </Card>
  );
}

function BarList({
  items,
  emptyMessage,
}: {
  items: Array<{ label: string; value: number; total?: number; color?: string; suffix?: string }>;
  emptyMessage: string;
}) {
  if (!items.length || items.every((item) => item.value === 0)) return <EmptyChartState message={emptyMessage} />;
  return (
    <div style={{ display: 'grid', gap: 8, height: '100%', alignContent: 'space-between' }}>
      {items.map((item) => {
        const total = item.total || 100;
        const percent = total > 0 ? Math.max(4, Math.round((item.value / total) * 100)) : 0;
        return (
          <div key={item.label}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], marginBottom: 4, fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>{item.label}</span>
              <strong
                style={{
                  color: item.color || theme.colors.text.main,
                  fontSize: theme.typography.sizes.sm,
                  fontWeight: theme.typography.weights.bold,
                  lineHeight: 1,
                }}
              >
                {item.value}{item.suffix || ''}
              </strong>
            </div>
            <div style={{ height: 10, borderRadius: theme.borderRadius.full, background: theme.colors.borderLight }}>
              <div style={{ width: `${percent}%`, height: '100%', borderRadius: theme.borderRadius.full, background: item.color || theme.colors.primary }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StackedStatusBar({
  segments,
  emptyMessage,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  emptyMessage: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  if (total === 0) return <EmptyChartState message={emptyMessage} />;
  return (
    <div style={{ display: 'grid', gap: theme.spacing[1] }}>
      <div style={{ display: 'flex', gap: 2, height: 12, borderRadius: theme.borderRadius.full, overflow: 'hidden', background: theme.colors.borderLight }}>
        {segments.map((segment) => <div key={segment.label} style={{ width: `${(segment.value / total) * 100}%`, background: segment.color }} />)}
      </div>
      <div style={{ display: 'grid', gap: 4 }}>
        {segments.map((segment) => (
          <div key={segment.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
            <span style={{ color: theme.colors.text.secondary }}>{segment.label}</span>
            <strong style={{ color: theme.colors.text.main }}>{segment.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function LineTrendChart({
  points,
  color,
  emptyMessage,
  minValue,
  maxValue,
  prominent = false,
  fillArea = false,
  ariaLabel = 'Trend over time',
  valueLabel = 'Value',
  valueSuffix = '',
  tooltipRows = [],
}: {
  points: TrendPoint[];
  color: string;
  emptyMessage: string;
  minValue?: number;
  maxValue?: number;
  prominent?: boolean;
  fillArea?: boolean;
  ariaLabel?: string;
  valueLabel?: string;
  valueSuffix?: string;
  tooltipRows?: Array<{ label: string; value: string | number; color: string }>;
}) {
  const width = prominent ? 720 : 600;
  const chartLeft = prominent ? 38 : 24;
  const chartRight = prominent ? 12 : 8;
  const chartWidth = width - chartLeft - chartRight;
  const interaction = useTrendInteraction(points.length, width, chartLeft, chartWidth);
  const max = Math.max(...points.map((point) => point.value));
  const min = Math.min(...points.map((point) => point.value));
  if (!points.length || max === 0) return <EmptyChartState message={emptyMessage} />;

  const height = prominent ? 260 : 228;
  const chartTop = 12;
  const chartBottom = 28;
  const step = points.length > 1 ? chartWidth / (points.length - 1) : chartWidth;
  const paddedMin = minValue ?? Math.max(0, min - Math.max(1, (max - min) * 0.14));
  const paddedMax = maxValue ?? (max + Math.max(1, (max - min) * 0.08));
  const range = Math.max(paddedMax - paddedMin, 1);
  const tickValues = paddedMin === 0 && paddedMax === 100 ? [100, 75, 50, 25, 0] : buildFixedTickValues(paddedMin, paddedMax, 4);
  const line = points
    .map((point, index) => {
      const x = chartLeft + index * step;
      const y = chartTop + (height - chartTop - chartBottom) - ((point.value - paddedMin) / range) * (height - chartTop - chartBottom);
      return `${x},${Math.max(chartTop, y)}`;
    })
    .join(' ');
  const baselineY = height - chartBottom;
  const area = `${chartLeft},${baselineY} ${line} ${chartLeft + (points.length - 1) * step},${baselineY}`;

  return (
    <div style={{ display: 'grid', gap: theme.spacing[1] }}>
      <div className="executiveTrendChartInteractive">
      <svg role="img" aria-label={`${ariaLabel}. Use left and right arrow keys to inspect months, and Escape to dismiss the selection.`} viewBox={`0 0 ${width} ${height + 4}`} style={{ width: '100%', height: prominent ? 250 : 224 }} tabIndex={0} onPointerMove={interaction.onPointerMove} onPointerLeave={interaction.onPointerLeave} onClick={interaction.onClick} onKeyDown={interaction.onKeyDown}>
        {fillArea ? <defs>
          <linearGradient id="complianceTrendArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.2" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs> : null}
        {prominent ? points.map((point, index) => {
          const x = chartLeft + index * step;
          return <line key={`compliance-grid-${point.label}`} x1={x} y1={chartTop} x2={x} y2={baselineY} stroke="rgba(148, 163, 184, 0.16)" strokeDasharray="2 6" />;
        }) : null}
        {tickValues.map((tick) => {
          const y = chartTop + (height - chartTop - chartBottom) - ((tick - paddedMin) / range) * (height - chartTop - chartBottom);
          return (
            <g key={tick}>
              <line x1={chartLeft} y1={y} x2={width - chartRight} y2={y} stroke="rgba(148, 163, 184, 0.22)" strokeDasharray="2 6" />
              <text x={chartLeft - 8} y={y + 5} textAnchor="end" fontSize="11" fill={theme.colors.text.secondary}>
                {tick}
              </text>
            </g>
          );
        })}
        {fillArea ? <polygon points={area} fill="url(#complianceTrendArea)" /> : null}
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={line}
        />
        {points.map((point, index) => {
          const x = chartLeft + index * step;
          const y = chartTop + (height - chartTop - chartBottom) - ((point.value - paddedMin) / range) * (height - chartTop - chartBottom);
          return (
            <circle
              key={point.label}
              cx={x}
              cy={Math.max(chartTop, y)}
              r="3.6"
              fill={color}
              stroke={theme.colors.surface}
              strokeWidth="1.5"
            />
          );
        })}
        {interaction.activeIndex !== null && points[interaction.activeIndex] ? (() => {
          const index = interaction.activeIndex;
          const point = points[index];
          const x = chartLeft + index * step;
          const y = chartTop + (height - chartTop - chartBottom) - ((point.value - paddedMin) / range) * (height - chartTop - chartBottom);
          return <g aria-hidden="true"><line x1={x} y1={chartTop} x2={x} y2={baselineY} className="executiveTrendCrosshair" /><circle cx={x} cy={Math.max(chartTop, y)} r="6" fill={color} stroke={theme.colors.surface} strokeWidth="2.5" /></g>;
        })() : null}
      </svg>
      {interaction.activeIndex !== null && points[interaction.activeIndex] ? <TrendTooltip title={`Month: ${points[interaction.activeIndex].label}`} rows={[{ label: valueLabel, value: `${points[interaction.activeIndex].value}${valueSuffix}`, color }, ...tooltipRows]} leftPercent={(chartLeft + interaction.activeIndex * step) / width * 100} pinned={interaction.pinnedIndex !== null} /> : null}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))`,
          gap: theme.spacing[1],
          marginTop: 2,
          paddingLeft: chartLeft,
          paddingRight: chartRight,
        }}
      >
        {points.map((point) => (
          <div key={point.label} style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary, textAlign: 'center' }}>
            <div>{point.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DonutBreakdown({
  total,
  segments,
  emptyMessage,
  centerLabel = 'In scope',
  layout = 'split',
  diameter = 176,
}: {
  total: number;
  segments: Array<{ label: string; value: number; color: string }>;
  emptyMessage: string;
  centerLabel?: string;
  layout?: 'split' | 'stacked';
  diameter?: number;
}) {
  if (total <= 0) return <EmptyChartState message={emptyMessage} />;

  const resolveSegmentColor = (segment: { label: string; color: string }) => {
    const normalizedLabel = segment.label.toLowerCase();
    if (normalizedLabel.includes('partially')) return '#F2C94C';
    if (normalizedLabel.includes('compliant') && !normalizedLabel.includes('non')) return '#16a34a';
    if (normalizedLabel.includes('non')) return '#ef4444';
    if (normalizedLabel.includes('assessed')) return '#94a3b8';
    return segment.color;
  };

  const circumference = 2 * Math.PI * 42;
  const segmentArcs = segments.map((segment, index) => {
    const previousTotal = segments
      .slice(0, index)
      .reduce((sum, current) => sum + current.value, 0);
    return {
      ...segment,
      resolvedColor: resolveSegmentColor(segment),
      strokeDasharray: `${(segment.value / total) * circumference} ${circumference}`,
      strokeDashoffset: -((previousTotal / total) * circumference),
    };
  });

  const donutSize = diameter;
  const donutColumn = donutSize;
  const ringStroke = 14;
  const legendSegments = segments;

  return (
    <div
      style={{
        display: layout === 'stacked' ? 'flex' : 'grid',
        gridTemplateColumns: layout === 'stacked' ? undefined : `${donutColumn}px minmax(0, 1fr)`,
        gap: 12,
        alignItems: 'center',
        justifyContent: layout === 'stacked' ? 'center' : 'space-between',
        minHeight: Math.max(126, donutSize - 16),
        height: '100%',
        paddingTop: 0,
        paddingBottom: 0,
      }}
    >
      <div style={{ position: 'relative', width: donutColumn, minWidth: donutColumn, height: donutSize, display: 'grid', placeItems: 'center', flexShrink: 0, alignSelf: 'center' }}>
        <svg width={donutSize} height={donutSize} viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="42" fill="none" stroke={theme.colors.borderLight} strokeWidth={ringStroke} />
          {segmentArcs
            .filter((segment) => segment.value > 0)
            .map((segment) => {
            return (
              <circle
                key={segment.label}
                cx="60"
                cy="60"
                r="42"
                fill="none"
                stroke={segment.resolvedColor}
                strokeWidth={ringStroke}
                strokeDasharray={segment.strokeDasharray}
                strokeDashoffset={segment.strokeDashoffset}
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
            );
          })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <div style={{ transform: 'translateY(-1px)' }}>
            <div style={{ fontSize: '2.45rem', fontWeight: theme.typography.weights.bold, color: theme.colors.text.main, lineHeight: 0.92 }}>{total}</div>
            <div style={{ marginTop: 2, fontSize: '11px', color: theme.colors.text.secondary, fontWeight: theme.typography.weights.medium, lineHeight: 1.05 }}>{centerLabel}</div>
          </div>
        </div>
      </div>
      <div
        style={{
          display: 'grid',
          gap: 7,
          alignContent: 'center',
          width: '100%',
          flex: layout === 'stacked' ? 1 : undefined,
          maxWidth: layout === 'stacked' ? 340 : 'none',
          paddingRight: 0,
          paddingLeft: 4,
          minWidth: 0,
        }}
      >
        {legendSegments.map((segment) => (
          <div key={segment.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 72px', gap: 10, alignItems: 'center', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ width: 10, height: 10, borderRadius: 2, background: resolveSegmentColor(segment), flexShrink: 0 }} />
              <span
                style={{
                  fontSize: '10.5px',
                  color: theme.colors.text.secondary,
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                  lineHeight: 1.15,
                }}
              >
                {segment.label}
              </span>
            </div>
            <strong style={{ fontSize: '10.5px', color: theme.colors.text.main, justifySelf: 'end', whiteSpace: 'nowrap', minWidth: 72, textAlign: 'right' }}>
              {segment.value} {total > 0 ? `(${Math.round((segment.value / total) * 100)}%)` : '(0%)'}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function TopRiskCategoryBreakdown({
  segments,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  if (total <= 0) return <EmptyChartState message="No categorized risks available yet" />;
  return <DonutBreakdown total={total} segments={segments} emptyMessage="No categorized risks available yet" centerLabel="Total Risks" diameter={152} />;
}

function ExecutiveRiskHeatmap({
  risks,
}: {
  risks: AppRisk[];
}) {
  const matrix = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 0));
  const cellRiskLabels = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => [] as string[]));
  const severityCounts = { critical: 0, high: 0, medium: 0, low: 0, veryLow: 0 };

  risks.forEach((risk) => {
    const likelihood = Math.max(1, Math.min(5, Math.round(Number(risk.residualLikelihood ?? risk.inherentLikelihood ?? 3))));
    const impact = Math.max(1, Math.min(5, Math.round(Number(risk.residualImpact ?? risk.inherentImpact ?? 3))));
    matrix[likelihood - 1][impact - 1] += 1;
    const riskIdentifier = risk.id.toUpperCase().startsWith('RISK-') ? risk.id : `R-${risk.id.slice(0, 4).toUpperCase()}`;
    cellRiskLabels[likelihood - 1][impact - 1].push(riskIdentifier);

    const severity = (risk.severity || '').toLowerCase();
    if (severity === 'critical') severityCounts.critical += 1;
    else if (severity === 'high') severityCounts.high += 1;
    else if (severity === 'medium') severityCounts.medium += 1;
    else if (severity === 'low') severityCounts.low += 1;
    else severityCounts.veryLow += 1;
  });

  const legend = [
    { label: 'Critical', value: severityCounts.critical, color: '#EF4444' },
    { label: 'High', value: severityCounts.high, color: '#F97316' },
    { label: 'Medium', value: severityCounts.medium, color: '#FACC15' },
    { label: 'Low', value: severityCounts.low, color: '#22C55E' },
    { label: 'Very Low', value: severityCounts.veryLow, color: '#15803D' },
  ];

  const toneMap = [
    ['#FACC15', '#F97316', '#EF4444', '#EF4444', '#EF4444'],
    ['#22C55E', '#FACC15', '#F97316', '#EF4444', '#EF4444'],
    ['#22C55E', '#FACC15', '#FACC15', '#F97316', '#EF4444'],
    ['#22C55E', '#22C55E', '#FACC15', '#F97316', '#F97316'],
    ['#15803D', '#22C55E', '#22C55E', '#FACC15', '#FACC15'],
  ];

  const cellTone = (likelihood: number, impact: number) => toneMap[5 - likelihood]?.[impact - 1] || '#31c56b';

  const cellSize = 'var(--executive-heatmap-cell-size)';
  const cellGap = 'var(--executive-heatmap-cell-gap)';
  const matrixHeight = `calc(${cellSize} * 5 + ${cellGap} * 4)`;
  const matrixWidth = `calc(${cellSize} * 5 + ${cellGap} * 4)`;
  const axisTextStyle: React.CSSProperties = {
    fontSize: '11px',
    fontWeight: 700,
    color: theme.colors.text.main,
    letterSpacing: '0.01em',
    lineHeight: 1,
  };

  return (
    <div className="executiveRiskHeatmap">
      <div
        className="executiveRiskHeatmapMatrix"
        style={{
          display: 'grid',
          gridTemplateColumns: '20px 14px max-content',
          columnGap: 4,
          alignItems: 'start',
          justifyContent: 'center',
          paddingBottom: 0,
        }}
      >
        <div style={{ height: matrixHeight, display: 'grid', placeItems: 'center', justifySelf: 'end' }}>
          <span
            style={{
              transform: 'rotate(-90deg)',
              transformOrigin: 'center',
              whiteSpace: 'nowrap',
              ...axisTextStyle,
            }}
          >
            Likelihood
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateRows: `repeat(5, ${cellSize})`, rowGap: cellGap, alignItems: 'center', justifyItems: 'center', height: matrixHeight }}>
          {[5, 4, 3, 2, 1].map((likelihood) => (
            <div key={`y-${likelihood}`} style={{ ...axisTextStyle, display: 'grid', placeItems: 'center', width: '100%', height: '100%' }}>
              {likelihood}
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', rowGap: 0, alignItems: 'start' }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(5, ${cellSize})`, gap: cellGap, width: matrixWidth }}>
            {[5, 4, 3, 2, 1].flatMap((likelihood) =>
              [1, 2, 3, 4, 5].map((impact) => {
                const count = matrix[likelihood - 1][impact - 1];
                return (
                  <div
                    key={`${likelihood}-${impact}`}
                    title={count > 0 ? `${count} risk${count === 1 ? '' : 's'}: ${cellRiskLabels[likelihood - 1][impact - 1].join(', ')}` : 'No risks in this cell'}
                    style={{
                      width: cellSize,
                      height: cellSize,
                      borderRadius: 9,
                      background: cellTone(likelihood, impact),
                      display: 'grid',
                      placeItems: 'center',
                      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.32)',
                      overflow: 'hidden',
                    }}
                  >
                    {count > 0 ? (
                        <span
                          style={{
                          width: 'min(30px, calc(var(--executive-heatmap-cell-size) - 6px))',
                          height: 'min(30px, calc(var(--executive-heatmap-cell-size) - 6px))',
                          borderRadius: theme.borderRadius.full,
                          background: '#1f2937',
                          color: '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          fontWeight: 600,
                          boxShadow: '0 6px 14px rgba(15, 23, 42, 0.34)',
                        }}
                      >
                        {count}
                      </span>
                    ) : null}
                  </div>
                );
              }),
            )}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(5, ${cellSize})`,
              gap: cellGap,
              marginTop: 5,
              justifyContent: 'start',
              width: matrixWidth,
            }}
          >
            {[1, 2, 3, 4, 5].map((impact) => (
              <div key={`impact-${impact}`} style={{ ...axisTextStyle, textAlign: 'center', display: 'grid', placeItems: 'center', width: cellSize, height: 13 }}>
                {impact}
              </div>
            ))}
          </div>
          <div
            style={{
              display: 'grid',
              placeItems: 'center',
              textAlign: 'center',
              marginTop: 1,
              width: matrixWidth,
              ...axisTextStyle,
            }}
          >
            <span>Impact</span>
          </div>
        </div>
      </div>
      <div className="executiveRiskHeatmapLegend" aria-label="Risk severity legend" role="list">
        {legend.map((item) => (
          <div key={item.label} className="executiveRiskHeatmapLegendItem" role="listitem">
            <span style={{ width: 9, height: 9, borderRadius: theme.borderRadius.full, background: item.color }} />
            <span className="executiveRiskHeatmapLegendLabel">{item.label}</span>
            <strong className="executiveRiskHeatmapLegendCount">{item.value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function FrameworkCoverageStrip({
  items,
  onItemClick,
}: {
  items: Array<{ label: string; coverage: number; tone: Tone; controlsMapped: number; complianceScore: number; trend: string }>;
  onItemClick?: (framework: string) => void;
}) {
  const visibleItems = items.filter((item) => normalizeFrameworkKey(item.label) !== 'CUSTOM');
  const toneLabel = (tone: Tone) => (
    tone === 'critical'
      ? 'Risk'
      : tone === 'warning'
        ? 'Moderate'
        : 'Good'
  );

  const trendLabel = (trend: string) => {
    const normalized = trend.toLowerCase();
    if (normalized.includes('current')) return 'Current snapshot';
    if (normalized.includes('improv')) return '↑ Improving';
    if (normalized.includes('declin') || normalized.includes('down')) return '↓ Watch';
    return '→ Stable';
  };

  const desktopColumns = Math.min(Math.max(visibleItems.length, 1), 8);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${desktopColumns}, minmax(0, 1fr))`,
        gap: 12,
      }}
    >
      {visibleItems.map((item) => (
        <Card
          key={item.label}
          style={{ border, background: theme.colors.surface, padding: '14px 14px 12px', cursor: onItemClick ? 'pointer' : 'default', minHeight: 168 }}
          onClick={onItemClick ? () => onItemClick(item.label) : undefined}
        >
          <div style={{ display: 'grid', gap: 10, height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start' }}>
              <div style={{ minWidth: 0, display: 'grid', gap: 8, flex: 1 }}>
                <div
                  style={{
                    fontSize: theme.typography.sizes.sm,
                    fontWeight: theme.typography.weights.bold,
                    color: theme.colors.text.main,
                    letterSpacing: '0.01em',
                    lineHeight: 1.15,
                    minHeight: 32,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {item.label}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '1.45rem', lineHeight: 1, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
                    {item.coverage}%
                  </span>
                  <Badge variant={item.tone === 'critical' ? 'danger' : item.tone === 'warning' ? 'warning' : 'success'} size="sm">
                    {toneLabel(item.tone)}
                  </Badge>
                </div>
              </div>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: theme.borderRadius.full,
                  border: `3px solid ${item.tone === 'critical' ? theme.colors.semantic.danger : item.tone === 'warning' ? theme.colors.semantic.warning : theme.colors.semantic.success}`,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '11px',
                  fontWeight: theme.typography.weights.bold,
                  color: theme.colors.text.main,
                  flexShrink: 0,
                  marginTop: 2,
                }}
              >
                {item.coverage}
              </div>
            </div>
            <div style={{ display: 'grid', gap: 6, marginTop: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Controls</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>{item.controlsMapped}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Trend</span>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.main, fontWeight: theme.typography.weights.semibold, whiteSpace: 'nowrap' }}>
                  {trendLabel(item.trend)}
                </span>
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

function ExecutiveSummaryStrip({
  items,
}: {
  items: Array<{ label: string; value: string; tone: Tone; routeKey: string; onClick: (routeKey: string) => void }>;
}) {
  return (
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => item.onClick(item.routeKey)}
          style={{
            border,
            borderRadius: theme.borderRadius.xl,
            background: theme.colors.surface,
            padding: '10px 12px',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: '10px', color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{item.label}</div>
          <div style={{ marginTop: 6, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {item.value}
          </div>
          <div style={{ marginTop: 6 }}>
            <Badge variant={item.tone === 'critical' ? 'danger' : item.tone === 'warning' ? 'warning' : 'success'} size="sm">
              {item.tone === 'critical' ? 'Watch' : item.tone === 'warning' ? 'Attention' : 'Healthy'}
            </Badge>
          </div>
        </button>
      ))}
    </section>
  );
}

function ExecutiveStatusBanner({
  title,
  subtitle,
  selectedFramework,
  frameworkOptions,
  onFrameworkChange,
  onOpenReporting,
}: {
  title: string;
  subtitle: string;
  selectedFramework: string;
  frameworkOptions: Array<{ value: string; label: string }>;
  onFrameworkChange: (value: string) => void;
  onOpenReporting: () => void;
}) {
  return (
    <Card style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ display: 'grid', gap: theme.spacing[1], minWidth: 0 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: theme.typography.sizes['2xl'], color: theme.colors.text.main }}>{title}</h2>
            <div style={{ marginTop: 2, fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              {subtitle}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap' }}>
          <select
            value={selectedFramework}
            onChange={(event) => onFrameworkChange(event.target.value)}
            style={{ border, borderRadius: theme.borderRadius.lg, padding: `10px ${theme.spacing[3]}`, background: theme.colors.surface, color: theme.colors.text.main, minWidth: 152 }}
          >
            {frameworkOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <Button variant="secondary" onClick={onOpenReporting}>Open Reporting Center</Button>
        </div>
      </div>
    </Card>
  );
}

function ExecutiveHealthCard({
  score,
  trend,
  inputCoverage,
  onClick,
}: {
  score: number | null;
  trend: string;
  inputCoverage: string;
  onClick?: () => void;
}) {
  const tone: Tone = score === null ? 'default' : getToneFromScore(score);
  const improving = score !== null && trend.toLowerCase().includes('improv');

  return (
    <Card
      style={{ border, background: theme.colors.surface, padding: theme.spacing[3], cursor: onClick ? 'pointer' : 'default', minHeight: 162 }}
      onClick={onClick}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr)', gap: theme.spacing[3], alignItems: 'center' }}>
        <div style={{ display: 'grid', placeItems: 'center' }}>
          <svg width="108" height="108" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="44" fill="none" stroke={theme.colors.borderLight} strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r="44"
              fill="none"
              stroke={toneAccent(tone)}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${score === null ? 0 : (clamp(score) / 100) * (2 * Math.PI * 44)} ${2 * Math.PI * 44}`}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div style={{ marginTop: -74, textAlign: 'center' }}>
            <div style={{ fontSize: score === null ? theme.typography.sizes.sm : theme.typography.sizes['2xl'], fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{score === null ? 'Not assessed' : clamp(score)}</div>
            <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Health Index</div>
          </div>
        </div>
        <div style={{ display: 'grid', gap: theme.spacing[2] }}>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Enterprise Health Index</div>
          <div style={{ fontSize: theme.typography.sizes.lg, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>
            {score === null ? 'Awaiting recorded assessments' : improving ? 'Improving' : 'Under observation'}
          </div>
          <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
            <Badge variant={tone === 'critical' ? 'danger' : tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'default'} size="sm">
              {trend}
            </Badge>
            <Badge variant="default" size="sm">Recorded inputs {inputCoverage}</Badge>
          </div>
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary, lineHeight: 1.5 }}>
            {score === null
              ? 'No recorded Executive Health components are available.'
              : 'Blended from enterprise risk, compliance, audit readiness, vendor exposure, resilience, and AI governance.'}
          </div>
        </div>
      </div>
    </Card>
  );
}

function ExecutiveAlertsPanel({
  items,
  onNavigate,
}: {
  items: ExecutiveAlertItem[];
  onNavigate: (routeKey: string) => void;
}) {
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => onNavigate(item.routeKey)}
          style={{ border, borderRadius: theme.borderRadius.xl, background: theme.colors.surface, padding: theme.spacing[2], textAlign: 'left', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
            <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{item.label}</span>
            <Badge variant={item.severity === 'critical' ? 'danger' : item.severity === 'warning' ? 'warning' : 'success'} size="sm">
              {item.count}
            </Badge>
          </div>
          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
            {item.note}
          </div>
        </button>
      ))}
    </div>
  );
}

function ExecutiveCalendarPanel({
  items,
  unavailableSources,
  onNavigate,
}: {
  items: ExecutiveCalendarItem[];
  unavailableSources: string[];
  onNavigate: (routeKey: string) => void;
}) {
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {unavailableSources.length > 0 ? (
        <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.xs }}>
          Calendar is partial because {unavailableSources.join(' and ')} data is unavailable.
        </div>
      ) : null}
      {items.map((item) => (
        <button
          key={`${item.title}-${item.dueDate}`}
          type="button"
          onClick={() => onNavigate(item.routeKey)}
          style={{ border, borderRadius: theme.borderRadius.xl, background: theme.colors.surface, padding: theme.spacing[2], textAlign: 'left', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
            <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{item.title}</span>
            <Badge variant={item.status.toLowerCase().includes('due') ? 'warning' : 'default'} size="sm">{item.status}</Badge>
          </div>
          <div style={{ marginTop: theme.spacing[1], display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
            <span>{new Date(item.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</span>
            <span>{item.owner}</span>
          </div>
        </button>
      ))}
      {items.length === 0 && unavailableSources.length === 0 ? (
        <div style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>No upcoming reviews are recorded.</div>
      ) : null}
    </div>
  );
}

function CrossDomainIntelligencePanel({
  items,
  onNavigate,
}: {
  items: CrossDomainLink[];
  onNavigate: (routeKey: string) => void;
}) {
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => onNavigate(item.routeKey)}
          style={{ border, borderRadius: theme.borderRadius.xl, background: theme.colors.surface, padding: theme.spacing[2], textAlign: 'left', cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
            <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{item.label}</span>
            <Badge variant={item.status === 'critical' ? 'danger' : item.status === 'warning' ? 'warning' : item.status === 'success' ? 'success' : 'default'} size="sm">{item.count}</Badge>
          </div>
          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.affectedDomains}</div>
        </button>
      ))}
    </div>
  );
}

function ExecutiveInsightGrid({
  items,
  onNavigate,
}: {
  items: Array<{ label: string; value: string; note: string; tone: Tone; routeKey: string; trend: string; action: string }>;
  onNavigate: (routeKey: string) => void;
}) {
  return (
    <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: theme.spacing[2] }}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => onNavigate(item.routeKey)}
          style={{
            border,
            borderRadius: theme.borderRadius.xl,
            background: theme.colors.surface,
            padding: theme.spacing[3],
            textAlign: 'left',
            cursor: 'pointer',
            minHeight: 108,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
            <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{item.label}</span>
            <Badge variant={item.tone === 'critical' ? 'danger' : item.tone === 'warning' ? 'warning' : 'success'} size="sm">
              {item.trend}
            </Badge>
          </div>
          <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>
            {item.value}
          </div>
          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary, lineHeight: 1.45 }}>
            {item.note}
          </div>
          <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.primary, fontWeight: theme.typography.weights.semibold }}>
            {item.action}
          </div>
        </button>
      ))}
    </section>
  );
}

function ForecastCard({
  title,
  currentValue,
  forecastValue,
  movement,
  confidence,
  tone,
  routeKey,
  onNavigate,
}: {
  title: string;
  currentValue: number | null;
  forecastValue: number | null;
  movement: string;
  confidence: string;
  tone: Tone;
  routeKey: string;
  onNavigate: (routeKey: string) => void;
}) {
  const status = forecastValue === null ? 'Not available' : tone === 'critical' ? 'Watchlist' : tone === 'warning' ? 'Monitor' : 'Healthy';
  const delta = forecastValue === null || currentValue === null ? null : forecastValue - currentValue;
  return (
    <Card style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{title}</div>
          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{movement}</div>
        </div>
        <Button variant="secondary" onClick={() => onNavigate(routeKey)}>Open</Button>
      </div>
      <div style={{ marginTop: theme.spacing[3], display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: theme.spacing[2] }}>
        <div>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase' }}>Current</div>
          <div style={{ marginTop: theme.spacing[1], fontSize: currentValue === null ? theme.typography.sizes.base : theme.typography.sizes['2xl'], fontWeight: theme.typography.weights.bold, color: currentValue === null ? theme.colors.text.muted : theme.colors.text.main }}>{currentValue === null ? 'Not assessed' : `${currentValue}%`}</div>
        </div>
        <div>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase' }}>Forecast</div>
          <div style={{ marginTop: theme.spacing[1], fontSize: forecastValue === null ? theme.typography.sizes.base : theme.typography.sizes['2xl'], fontWeight: theme.typography.weights.bold, color: forecastValue === null ? theme.colors.text.muted : theme.colors.text.main }}>{forecastValue === null ? 'Not available' : `${forecastValue}%`}</div>
        </div>
      </div>
      <div style={{ marginTop: theme.spacing[2], display: 'grid', gap: theme.spacing[2] }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
          <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Expected change</span>
          <strong style={{ color: delta === null ? theme.colors.text.muted : delta >= 0 ? theme.colors.semantic.success : theme.colors.semantic.danger }}>
            {delta === null ? 'No recorded forecast' : `${delta >= 0 ? '+' : ''}${delta} pts`}
          </strong>
        </div>
        <div style={{ height: 10, borderRadius: theme.borderRadius.full, background: theme.colors.borderLight }}>
          <div style={{ width: `${forecastValue ?? 0}%`, height: '100%', borderRadius: theme.borderRadius.full, background: toneAccent(tone) }} />
        </div>
      </div>
      <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
        <Badge variant={forecastValue === null ? 'default' : tone === 'critical' ? 'danger' : tone === 'warning' ? 'warning' : 'success'} size="sm">{status}</Badge>
        <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{forecastValue === null ? 'Forecast evidence not recorded' : `Confidence ${confidence}`}</span>
      </div>
    </Card>
  );
}

export function Dashboard({ onNavigate, variant = 'overview' }: DashboardProps) {
  const { currentWorkspace } = useWorkspace();
  const { frameworkOptions } = useFrameworks();
  const isExecutiveDashboard = variant === 'dashboard';
  const [data, setData] = useState<DashboardState>({
    controls: [],
    risks: [],
    vendors: [],
    vendorAssessments: [],
    evidence: [],
    governanceDocuments: [],
    reviewTasks: [],
    issues: [],
  });
  const [trainingSummary, setTrainingSummary] = useState<TrainingDashboardSummary | null>(null);
  const [auditSummary, setAuditSummary] = useState<AuditSummaryItem[]>([]);
  const [regulatorySummary, setRegulatorySummary] = useState<DashboardRegulatorySummary | null>(null);
  const [riskIntelligenceSummary, setRiskIntelligenceSummary] = useState<DashboardRiskIntelligenceSummary | null>(null);
  const [reportingCenterState, setReportingCenterState] = useState<ReportingCenterState | null>(null);
  const [businessContinuityState, setBusinessContinuityState] = useState<BusinessContinuityState | null>(null);
  const [aiGovernanceState, setAiGovernanceState] = useState<AiGovernanceState | null>(null);
  const [esgState, setEsgState] = useState<EsgState | null>(null);
  const [privacyState, setPrivacyState] = useState<PrivacyState | null>(null);
  const [unavailableDataSources, setUnavailableDataSources] = useState<string[]>([]);
  const [dataRefreshKey, setDataRefreshKey] = useState(0);
  const [selectedFramework, setSelectedFramework] = useState('ALL');
  const [scoringMode, setScoringMode] = useState<'inherent' | 'residual' | 'target' | 'appetite'>('residual');
  const [previousSnapshot, setPreviousSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeDashboardTab, setActiveDashboardTab] = useState<ExecutiveDashboardTab>('overview');

  const navigateTo = (path: string) => onNavigate?.(path);
  const showDashboardTab = (tab: ExecutiveDashboardTab) => !isExecutiveDashboard || activeDashboardTab === tab;
  const snapshotKey = currentWorkspace.id ? `dashboardSnapshot:${currentWorkspace.id}:${selectedFramework}` : '';
  const assuranceWidgets = currentWorkspace.id ? getExecutiveContinuousAssuranceWidgets(currentWorkspace.id) : [];

  const mergedFrameworkOptions = useMemo(() => {
    const merged = [...FRAMEWORK_FILTERS];
    frameworkOptions.forEach((option) => {
      if (!merged.some((item) => item.label === option.label)) merged.push({ value: option.value, label: option.label });
    });
    return merged;
  }, [frameworkOptions]);

  useEffect(() => {
    if (!snapshotKey) return;
    const saved = localStorage.getItem(snapshotKey);
    setPreviousSnapshot(saved ? (JSON.parse(saved) as Snapshot) : null);
  }, [snapshotKey]);

  useEffect(() => {
    async function fetchData() {
      if (!currentWorkspace.id) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const results = await Promise.allSettled([
          apiCall<{ data: ControlWithFrameworks[] }>('/api/v1/controls'),
          apiCall<{ data: AppRisk[] }>('/api/v1/risks'),
          apiCall<{ data: DashboardVendor[] }>('/api/v1/vendors'),
          apiCall<{ data: VendorRiskAssessment[] }>('/api/v1/tprm/assessments'),
          apiCall<{ data: EvidenceItem[] }>('/api/v1/evidence'),
          apiCall<{ data: Array<{ id: string }> }>('/api/v1/governance-documents'),
          apiCall<{ data: Array<{ id: string; status?: string }> }>('/api/v1/review-tasks'),
          apiCall<{ data: DashboardIssue[] }>('/api/v1/issues'),
          apiCall<{ data: TrainingDashboardSummary }>('/api/v1/training/dashboard'),
          apiCall<{ data: AuditSummaryItem[] }>('/api/v1/audit-readiness/summary'),
          apiCall<{ data: DashboardRegulatorySummary }>('/api/v1/regulatory/dashboard'),
          apiCall<{ data: DashboardRiskIntelligenceResponse }>('/api/v1/risk-intelligence/state'),
          fetchReportingCenterState(),
          fetchBusinessContinuityState(),
          fetchAiGovernanceState(),
          fetchEsgState(),
          fetchPrivacyState(),
        ]);

        const [
          controlsResult,
          risksResult,
          vendorsResult,
          vendorAssessmentsResult,
          evidenceResult,
          governanceResult,
          reviewTasksResult,
          issuesResult,
          trainingResult,
          auditResult,
          regulatoryResult,
          riskIntelligenceResult,
          reportingCenterResult,
          businessContinuityResult,
          aiGovernanceResult,
          esgResult,
          privacyResult,
        ] = results;

        const sourceLabels = [
          'Controls',
          'Risks',
          'Suppliers',
          'Supplier assessments',
          'Evidence',
          'Governance documents',
          'Review tasks',
          'Issues',
          'Training',
          'Audit readiness',
          'Regulatory compliance',
          'Risk intelligence',
          'Reporting Center',
          'Business Continuity',
          'AI Governance',
          'ESG Management',
          'Privacy Governance',
        ];
        setUnavailableDataSources(results.flatMap((result, index) => (
          result.status === 'rejected' ? [sourceLabels[index]] : []
        )));

        setData({
          controls: controlsResult.status === 'fulfilled' ? controlsResult.value.data || [] : [],
          risks: risksResult.status === 'fulfilled' ? risksResult.value.data || [] : [],
          vendors: vendorsResult.status === 'fulfilled' ? vendorsResult.value.data || [] : [],
          vendorAssessments: vendorAssessmentsResult.status === 'fulfilled' ? vendorAssessmentsResult.value.data || [] : [],
          evidence: evidenceResult.status === 'fulfilled' ? evidenceResult.value.data || [] : [],
          governanceDocuments: governanceResult.status === 'fulfilled' ? governanceResult.value.data || [] : [],
          reviewTasks: reviewTasksResult.status === 'fulfilled' ? reviewTasksResult.value.data || [] : [],
          issues: issuesResult.status === 'fulfilled' ? issuesResult.value.data || [] : [],
        });
        setTrainingSummary(trainingResult.status === 'fulfilled' ? trainingResult.value.data || null : null);
        setAuditSummary(auditResult.status === 'fulfilled' ? auditResult.value.data || [] : []);
        setRegulatorySummary(regulatoryResult.status === 'fulfilled' ? regulatoryResult.value.data || null : null);
        setRiskIntelligenceSummary(
          riskIntelligenceResult.status === 'fulfilled' && riskIntelligenceResult.value.data
            ? {
                summary: riskIntelligenceResult.value.data.dashboard.summary,
                executiveSummary: riskIntelligenceResult.value.data.dashboard.executiveSummary || [],
                topRisk: riskIntelligenceResult.value.data.dashboard.committeeView?.topRisks?.[0],
                topForecast: riskIntelligenceResult.value.data.dashboard.forecasts?.[0],
              }
            : null,
        );
        setReportingCenterState(reportingCenterResult.status === 'fulfilled' ? reportingCenterResult.value || null : null);
        setBusinessContinuityState(businessContinuityResult.status === 'fulfilled' ? businessContinuityResult.value || null : null);
        setAiGovernanceState(aiGovernanceResult.status === 'fulfilled' ? aiGovernanceResult.value || null : null);
        setEsgState(esgResult.status === 'fulfilled' ? esgResult.value || null : null);
        setPrivacyState(privacyResult.status === 'fulfilled' ? privacyResult.value || null : null);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [currentWorkspace.id, dataRefreshKey]);

  const executiveData = data;

  const selectedFrameworks = useMemo(() => {
    if (selectedFramework === 'ALL') {
      return mergedFrameworkOptions
        .filter((item) => item.label !== 'All Frameworks')
        .map((item) => item.value);
    }

    const matchingOption = mergedFrameworkOptions.find(
      (item) =>
        item.value === selectedFramework ||
        item.label === selectedFramework ||
        normalizeFrameworkKey(item.value) === normalizeFrameworkKey(selectedFramework) ||
        normalizeFrameworkKey(item.label) === normalizeFrameworkKey(selectedFramework),
    );

    return [matchingOption?.value || selectedFramework];
  }, [mergedFrameworkOptions, selectedFramework]);

  const effectiveTrainingSummary = useMemo(
    () => ({
      overallCompletionRate: trainingSummary?.overallCompletionRate ?? null,
      overdueAssignments: trainingSummary?.overdueAssignments || 0,
      activeCampaigns: trainingSummary?.activeCampaigns || 0,
    }),
    [trainingSummary],
  );

  const effectiveAuditSummary = auditSummary;

  const effectiveResilience = useMemo(
    () => ({
      score: businessContinuityState?.summary.resilienceScore ?? null,
      criticalServices: businessContinuityState?.criticalServices.length || 0,
      exercises: (businessContinuityState?.exercises || []).length,
    }),
    [businessContinuityState],
  );

  const effectiveAi = useMemo(
    () => ({
      score: aiGovernanceState?.summary.aiComplianceScore ?? null,
      systems: aiGovernanceState?.summary.aiSystems || 0,
      highRisk: aiGovernanceState?.summary.highRiskAi || 0,
    }),
    [aiGovernanceState],
  );

  const adaptedRisks = useMemo(
    () =>
      adaptDashboardDataToRisks({
        risks: executiveData.risks,
        controls: executiveData.controls,
        evidence: executiveData.evidence,
        issues: executiveData.issues,
        vendors: executiveData.vendors,
        vendorAssessments: executiveData.vendorAssessments,
      }),
    [executiveData],
  );

  const filteredEngineRisks = useMemo(
    () =>
      selectedFramework === 'ALL'
        ? adaptedRisks
        : adaptedRisks.filter((risk) =>
            risk.frameworks.some((mapping) =>
              frameworkMatchesSelection(mapping.framework, selectedFrameworks, mergedFrameworkOptions),
            ),
          ),
    [adaptedRisks, mergedFrameworkOptions, selectedFramework, selectedFrameworks],
  );

  const scopedRiskIds = useMemo(() => new Set(filteredEngineRisks.map((risk) => risk.id)), [filteredEngineRisks]);

  const scopedRisks = useMemo(
    () => executiveData.risks.filter((risk) => scopedRiskIds.has(risk.id)),
    [executiveData.risks, scopedRiskIds],
  );

  const scopedControls = useMemo(
    () =>
      selectedFramework === 'ALL'
        ? executiveData.controls
        : executiveData.controls.filter((control) =>
            (control.frameworks || []).some((framework) =>
              frameworkMatchesSelection(framework, selectedFrameworks, mergedFrameworkOptions),
            ),
          ),
    [executiveData.controls, mergedFrameworkOptions, selectedFramework, selectedFrameworks],
  );

  const scopedControlIds = useMemo(() => new Set(scopedControls.map((control) => control.id)), [scopedControls]);

  const scopedEvidence = useMemo(
    () =>
      selectedFramework === 'ALL'
        ? executiveData.evidence
        : executiveData.evidence.filter(
            (item) =>
              (item.controlId && scopedControlIds.has(item.controlId)) ||
              (item.riskId && scopedRiskIds.has(item.riskId)),
          ),
    [executiveData.evidence, scopedControlIds, scopedRiskIds, selectedFramework],
  );

  const scopedAuditSummary = useMemo(
    () =>
      selectedFramework === 'ALL'
        ? effectiveAuditSummary
        : effectiveAuditSummary.filter((item) =>
            frameworkMatchesSelection(item.framework, selectedFrameworks, mergedFrameworkOptions),
          ),
    [effectiveAuditSummary, mergedFrameworkOptions, selectedFramework, selectedFrameworks],
  );

  const auditAverage = scopedAuditSummary.length
    ? avg(scopedAuditSummary.map((item) => item.readinessPercent))
    : null;
  const enterprisePosture = useMemo(
    () =>
      createEnterpriseRiskPosture({
        risks: filteredEngineRisks,
        previousEnterpriseScore: previousSnapshot?.score,
        training: effectiveTrainingSummary.overallCompletionRate === null
          ? undefined
          : { completionScore: effectiveTrainingSummary.overallCompletionRate },
        audit: auditAverage === null ? undefined : { readinessScore: auditAverage },
        frameworks: selectedFrameworks,
        evidenceFreshnessDays: 90,
        vendorAssessmentMaxAgeDays: 365,
      }),
    [auditAverage, filteredEngineRisks, previousSnapshot?.score, selectedFrameworks, effectiveTrainingSummary.overallCompletionRate],
  );
  const enterpriseRiskScore = filteredEngineRisks.length > 0 ? enterprisePosture.enterpriseScore : null;
  const enterpriseTrendLabel = enterpriseRiskScore === null || previousSnapshot === null
    ? 'No trend'
    : enterprisePosture.trend > 0
      ? 'Improving'
      : enterprisePosture.trend < 0
        ? 'Under watch'
        : 'Stable';

  const metrics = useMemo(
    () =>
      buildDashboardMetrics({
        controls: scopedControls,
        risks: scopedRisks,
        evidence: scopedEvidence,
        issues: executiveData.issues,
        vendors: executiveData.vendors,
        vendorAssessments: executiveData.vendorAssessments,
        enterprisePosture,
        filteredEngineRisks,
        selectedFrameworks,
        previousSnapshot,
        auditAverage,
        frameworkOptions: mergedFrameworkOptions,
      }),
    [scopedControls, scopedRisks, scopedEvidence, executiveData.issues, executiveData.vendors, executiveData.vendorAssessments, enterprisePosture, filteredEngineRisks, selectedFrameworks, previousSnapshot, auditAverage, mergedFrameworkOptions],
  );
  const weightedProfile = useMemo(
    () =>
      buildWeightedRiskProfile({
        controls: scopedControls,
        risks: scopedRisks,
        evidence: scopedEvidence,
        vendors: executiveData.vendors,
        enterprisePosture,
        filteredEngineRisks,
        auditAverage,
        complianceCoverage: metrics.complianceCoverage,
      }),
    [scopedControls, scopedRisks, scopedEvidence, executiveData.vendors, enterprisePosture, filteredEngineRisks, auditAverage, metrics.complianceCoverage],
  );
  const infoSecRows = useMemo(() => buildInfoSecRows({ controls: scopedControls, risks: scopedRisks, evidence: scopedEvidence }), [scopedControls, scopedRisks, scopedEvidence]);
  const frameworkRows = useMemo(
    () =>
      buildFrameworkRows({
        controls: scopedControls,
        evidence: scopedEvidence,
        filteredEngineRisks,
        frameworkScores: enterprisePosture.frameworkScores,
        frameworkOptions: mergedFrameworkOptions,
        selectedFramework,
        auditSummary: scopedAuditSummary,
      }),
    [scopedControls, scopedEvidence, filteredEngineRisks, enterprisePosture.frameworkScores, mergedFrameworkOptions, selectedFramework, scopedAuditSummary],
  );
  const changeSignals = useMemo(
    () => buildChangeSignals({ enterprisePosture, previousSnapshot, complianceCoverage: metrics.complianceCoverage }),
    [enterprisePosture, previousSnapshot, metrics.complianceCoverage],
  );

  useEffect(() => {
    if (!snapshotKey || !filteredEngineRisks.length) return;
    const snapshot: Snapshot = {
      score: enterprisePosture.enterpriseScore,
      risksOutsideAppetite: enterprisePosture.exceptions.risksOutsideAppetite,
      failedControls: enterprisePosture.exceptions.failedControls,
      expiringEvidence: enterprisePosture.exceptions.expiringEvidence,
      highRiskVendors: enterprisePosture.exceptions.highRiskVendors,
      coverage: metrics.complianceCoverage,
    };
    localStorage.setItem(snapshotKey, JSON.stringify(snapshot));
  }, [snapshotKey, filteredEngineRisks.length, enterprisePosture, metrics.complianceCoverage]);

  const controlCounts = useMemo(
    () => ({
      implemented: scopedControls.filter((control) => control.status === 'implemented').length,
      inProgress: scopedControls.filter((control) => control.status === 'in_progress').length,
      failed: scopedControls.filter((control) => control.status === 'not_implemented').length,
      notApplicable: scopedControls.filter((control) => control.status === 'not_applicable').length,
    }),
    [scopedControls],
  );

  const evidenceHealth = useMemo(
    () => calculateEvidenceHealth(scopedEvidence, scopedControls.length),
    [scopedControls.length, scopedEvidence],
  );

  const openIssues = useMemo(() => executiveData.issues.filter((issue) => issue.status !== 'Resolved').length, [executiveData.issues]);
  const issuesUnavailable = unavailableDataSources.includes('Issues');
  const evidenceUnavailable = unavailableDataSources.includes('Evidence');
  const controlsUnavailable = unavailableDataSources.includes('Controls');
  const risksUnavailable = unavailableDataSources.includes('Risks');
  const suppliersUnavailable = unavailableDataSources.includes('Suppliers');
  const supplierAssessmentsUnavailable = unavailableDataSources.includes('Supplier assessments');
  const governanceDocumentsUnavailable = unavailableDataSources.includes('Governance documents');
  const reviewTasksUnavailable = unavailableDataSources.includes('Review tasks');
  const auditReadinessUnavailable = unavailableDataSources.includes('Audit readiness');
  const regulatoryComplianceUnavailable = unavailableDataSources.includes('Regulatory compliance');
  const riskIntelligenceUnavailable = unavailableDataSources.includes('Risk intelligence');
  const reportingCenterUnavailable = unavailableDataSources.includes('Reporting Center');
  const trainingUnavailable = unavailableDataSources.includes('Training');
  const businessContinuityUnavailable = unavailableDataSources.includes('Business Continuity');
  const aiGovernanceUnavailable = unavailableDataSources.includes('AI Governance');
  const esgManagementUnavailable = unavailableDataSources.includes('ESG Management');
  const privacyGovernanceUnavailable = unavailableDataSources.includes('Privacy Governance');
  const complianceUnavailableInputs = [
    ...(controlsUnavailable ? ['Control'] : []),
    ...(evidenceUnavailable ? ['Evidence'] : []),
    ...(auditReadinessUnavailable ? ['Audit readiness'] : []),
    ...(risksUnavailable ? ['Risk'] : []),
  ];
  const complianceUnavailableInputLabel = complianceUnavailableInputs.join(', ');
  const vendorTiers = useMemo(
    () => ({
      critical: executiveData.vendors.filter((vendor) => vendor.riskTier === 'critical').length,
      high: executiveData.vendors.filter((vendor) => vendor.riskTier === 'high').length,
      medium: executiveData.vendors.filter((vendor) => vendor.riskTier === 'medium').length,
      low: executiveData.vendors.filter((vendor) => vendor.riskTier === 'low').length,
    }),
    [executiveData.vendors],
  );
  const vendorExposureScore = useMemo(
    () => calculateVendorExposureScore(executiveData.vendors),
    [executiveData.vendors],
  );
  const resilienceScore = effectiveResilience.score;
  const aiGovernanceScore = effectiveAi.score;
  const recordedBoardPackStatus = reportingCenterState?.boardDashboard.boardPackStatus || 'Not assessed';
  const executiveHealthComponents = useMemo(
    () => [
      ...(enterpriseRiskScore === null ? [] : [{ value: enterpriseRiskScore, weight: 0.22 }]),
      ...(metrics.complianceCoverage === null ? [] : [{ value: metrics.complianceCoverage, weight: 0.2 }]),
      ...(auditAverage === null ? [] : [{ value: auditAverage, weight: 0.18 }]),
      ...(vendorExposureScore === null ? [] : [{ value: vendorExposureScore, weight: 0.14 }]),
      ...(resilienceScore === null ? [] : [{ value: resilienceScore, weight: 0.14 }]),
      ...(aiGovernanceScore === null ? [] : [{ value: aiGovernanceScore, weight: 0.12 }]),
    ],
    [enterpriseRiskScore, metrics.complianceCoverage, auditAverage, vendorExposureScore, resilienceScore, aiGovernanceScore],
  );
  const executiveHealthIndex = useMemo(() => {
    if (executiveHealthComponents.length === 0) return null;
    const totalWeight = executiveHealthComponents.reduce((sum, component) => sum + component.weight, 0);
    return clamp(executiveHealthComponents.reduce((sum, component) => sum + component.value * component.weight, 0) / totalWeight);
  }, [executiveHealthComponents]);
  const executiveHealthInputCoverage = `${executiveHealthComponents.length}/6`;
  const topRiskCategorySegments = useMemo(() => {
    const groups = [
      {
        label: 'Information Security',
        color: '#2563eb',
        match: (risk: AppRisk) => risk.category === 'information_security',
      },
      {
        label: 'Operational',
        color: '#16a34a',
        match: (risk: AppRisk) => risk.category === 'operational',
      },
      {
        label: 'Compliance',
        color: '#f59e0b',
        match: (risk: AppRisk) => risk.category === 'compliance' || risk.category === 'privacy',
      },
      {
        label: 'Financial',
        color: '#8b5cf6',
        match: (risk: AppRisk) => risk.category === 'vendor',
      },
      {
        label: 'Strategic',
        color: '#94a3b8',
        match: (risk: AppRisk) => risk.category === 'strategic',
      },
    ] as const;

    const liveSegments = groups
      .map((group) => ({
        label: group.label,
        value: scopedRisks.filter((risk) => risk.status !== 'closed' && group.match(risk)).length,
        color: group.color,
      }));

    return liveSegments;
  }, [scopedRisks]);

  const secondaryIndicators: Array<{ label: string; value: string | number; detail: string; tone: Tone }> = [
    { label: 'Evidence Health', value: executiveData.evidence.length ? formatPercent((evidenceHealth.valid / executiveData.evidence.length) * 100) : 'Not assessed', detail: evidenceUnavailable ? 'Evidence data unavailable' : executiveData.evidence.length ? `${evidenceHealth.expired} expired` : 'No Evidence records', tone: evidenceUnavailable || executiveData.evidence.length === 0 ? 'default' : evidenceHealth.expired > 0 ? 'warning' : 'success' as Tone },
    { label: 'Third-Party Exposure', value: suppliersUnavailable ? 'Not assessed' : metrics.vendorExposure, detail: suppliersUnavailable ? 'Supplier data unavailable' : executiveData.vendors.length ? `${enterprisePosture.exceptions.highRiskVendors} high-risk` : 'No supplier records', tone: suppliersUnavailable || metrics.vendorExposure === 'Not assessed' ? 'default' : metrics.vendorExposure === 'High' ? 'critical' : metrics.vendorExposure === 'Medium' ? 'warning' : 'success' as Tone },
    { label: 'Policy Reviews', value: reviewTasksUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'Not assessed' : executiveData.reviewTasks.filter((task) => task.status !== 'completed').length, detail: governanceDocumentsUnavailable ? 'Governance document data unavailable' : reviewTasksUnavailable ? 'Review task data unavailable' : executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0 ? 'No governance records' : `${executiveData.governanceDocuments.length} documents`, tone: reviewTasksUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'default' : executiveData.reviewTasks.some((task) => task.status !== 'completed') ? 'warning' : 'success' as Tone },
    { label: 'Training Completion', value: formatOptionalPercent(effectiveTrainingSummary.overallCompletionRate), detail: trainingSummary ? `${effectiveTrainingSummary.overdueAssignments} overdue` : 'Training data unavailable', tone: effectiveTrainingSummary.overallCompletionRate === null ? 'default' : getToneFromScore(effectiveTrainingSummary.overallCompletionRate) },
    { label: 'Open Issues', value: issuesUnavailable ? 'Not assessed' : openIssues, detail: issuesUnavailable ? 'Issue data unavailable' : `${metrics.criticalIssueCount} critical`, tone: issuesUnavailable ? 'default' : getToneFromCount(metrics.criticalIssueCount, 1, 2) },
  ];

  const topPriorities = metrics.decisions
    .filter((item) => item.count > 0)
    .sort((left, right) => right.count - left.count)
    .slice(0, 3)
    .map((item) => `${item.label}: ${item.nextAction}`);
  const auditReadinessPressureAreas = effectiveAuditSummary.filter((item) => item.openItems > 2).length;

  const executiveAlerts = useMemo<ExecutiveAlertItem[]>(
    () => [
      { label: 'Critical Risks', count: executiveData.risks.filter((risk) => risk.severity === 'critical').length, severity: risksUnavailable || executiveData.risks.length === 0 ? 'default' : getToneFromCount(executiveData.risks.filter((risk) => risk.severity === 'critical').length, 1, 3), routeKey: 'risks', note: risksUnavailable ? 'Risk data is unavailable for assessment.' : executiveData.risks.length === 0 ? 'No Risk records are available for assessment.' : 'Risks recorded with critical severity.' },
      { label: 'High/Critical Suppliers', count: enterprisePosture.exceptions.highRiskVendors, severity: suppliersUnavailable || executiveData.vendors.length === 0 ? 'default' : getToneFromCount(enterprisePosture.exceptions.highRiskVendors, 1, 2), routeKey: 'tprm-dashboard', note: suppliersUnavailable ? 'Supplier data is unavailable for assessment.' : executiveData.vendors.length === 0 ? 'No supplier records are available for assessment.' : 'Suppliers recorded at high or critical risk tiers.' },
      { label: 'Audit Areas with >2 Open Items', count: auditReadinessPressureAreas, severity: auditReadinessUnavailable || effectiveAuditSummary.length === 0 ? 'default' : getToneFromCount(auditReadinessPressureAreas, 1, 3), routeKey: 'audit-readiness', note: auditReadinessUnavailable ? 'Audit readiness data is unavailable for assessment.' : effectiveAuditSummary.length === 0 ? 'No recorded Audit readiness assessments.' : 'Readiness areas with more than two open items.' },
      { label: 'Expired Evidence', count: evidenceHealth.expired, severity: evidenceUnavailable || executiveData.evidence.length === 0 ? 'default' : getToneFromCount(evidenceHealth.expired, 1, 3), routeKey: 'evidence', note: evidenceUnavailable ? 'Evidence data is unavailable for assessment.' : executiveData.evidence.length === 0 ? 'No Evidence records are available for assessment.' : 'Evidence records outside their review date.' },
      { label: 'Failed Controls', count: controlCounts.failed, severity: controlsUnavailable || executiveData.controls.length === 0 ? 'default' : getToneFromCount(controlCounts.failed, 1, 3), routeKey: 'controls', note: controlsUnavailable ? 'Control data is unavailable for assessment.' : executiveData.controls.length === 0 ? 'No Control records are available for assessment.' : 'Controls recorded with failed status.' },
      { label: 'Pending Policy Reviews', count: executiveData.reviewTasks.filter((task) => task.status !== 'completed').length, severity: reviewTasksUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'default' : executiveData.reviewTasks.some((task) => task.status !== 'completed') ? 'warning' : 'success', routeKey: 'governance-documents', note: reviewTasksUnavailable ? 'Review task data is unavailable for assessment.' : governanceDocumentsUnavailable ? 'Governance document data is unavailable; recorded review tasks remain visible.' : executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0 ? 'No governance documents or review tasks are recorded.' : 'Recorded policy review tasks awaiting completion.' },
      { label: 'High-Risk AI Systems', count: effectiveAi.highRisk, severity: effectiveAi.score === null ? 'default' : getToneFromCount(effectiveAi.highRisk, 1, 2), routeKey: 'ai-governance', note: effectiveAi.score === null ? 'AI Governance data is unavailable for assessment.' : 'AI systems recorded with a high-risk classification.' },
    ],
    [auditReadinessPressureAreas, auditReadinessUnavailable, controlCounts.failed, controlsUnavailable, effectiveAi.highRisk, effectiveAi.score, effectiveAuditSummary.length, enterprisePosture.exceptions.highRiskVendors, evidenceHealth.expired, evidenceUnavailable, executiveData.controls.length, executiveData.evidence.length, executiveData.governanceDocuments.length, executiveData.reviewTasks, executiveData.risks, executiveData.vendors.length, governanceDocumentsUnavailable, reviewTasksUnavailable, risksUnavailable, suppliersUnavailable],
  );

  const executiveCalendar = useMemo<ExecutiveCalendarItem[]>(
    () =>
      buildUpcomingReviews(
        risksUnavailable ? [] : scopedRisks,
        supplierAssessmentsUnavailable ? [] : executiveData.vendorAssessments,
      ).map((item) => ({
        title: item.label,
        dueDate: item.dueDate,
        owner: item.routeKey === 'risks' ? 'Risk Office' : 'TPRM Office',
        status: item.count > 0 ? `${item.count} pending` : 'Scheduled',
        routeKey: item.routeKey,
      })),
    [executiveData.vendorAssessments, risksUnavailable, scopedRisks, supplierAssessmentsUnavailable],
  );
  const executiveCalendarUnavailableSources = [
    ...(risksUnavailable ? ['Risk review'] : []),
    ...(supplierAssessmentsUnavailable ? ['Supplier assessment'] : []),
  ];

  const crossDomainLinks = useMemo<CrossDomainLink[]>(
    () => [
      { label: 'Risk and Control posture', count: risksUnavailable || controlsUnavailable ? 'Not assessed' : executiveData.controls.length, status: risksUnavailable || controlsUnavailable || executiveData.controls.length === 0 ? 'default' : controlCounts.failed > 0 ? 'warning' : 'success', affectedDomains: risksUnavailable || controlsUnavailable ? 'Risk or Control data unavailable for assessment' : executiveData.controls.length === 0 ? 'No Control records available for assessment' : `${executiveData.risks.length} risks and ${executiveData.controls.length} Controls currently in scope`, routeKey: 'controls' },
      { label: 'Control Evidence posture', count: controlsUnavailable || evidenceUnavailable ? 'Not assessed' : executiveData.evidence.length, status: controlsUnavailable || evidenceUnavailable || (executiveData.evidence.length === 0 && executiveData.controls.length === 0) ? 'default' : evidenceHealth.missing > 0 ? 'warning' : 'success', affectedDomains: controlsUnavailable || evidenceUnavailable ? 'Control or Evidence data unavailable for assessment' : executiveData.evidence.length === 0 && executiveData.controls.length === 0 ? 'No Control or Evidence records' : `${evidenceHealth.missing} Control Evidence gaps by record count`, routeKey: 'evidence' },
      { label: 'Audit assurance workload', count: auditReadinessUnavailable ? 'Not assessed' : effectiveAuditSummary.reduce((sum, item) => sum + item.openItems, 0), status: auditReadinessUnavailable || effectiveAuditSummary.length === 0 ? 'default' : enterprisePosture.exceptions.auditBlockers > 0 ? 'warning' : 'success', affectedDomains: auditReadinessUnavailable ? 'Audit readiness data unavailable for assessment' : effectiveAuditSummary.length === 0 ? 'No recorded Audit readiness assessments' : `${enterprisePosture.exceptions.auditBlockers} Audit blockers recorded`, routeKey: 'audit-readiness' },
      { label: 'Framework assurance posture', count: controlsUnavailable ? 'Not assessed' : frameworkRows.length, status: controlsUnavailable || frameworkRows.length === 0 ? 'default' : frameworkRows.some((item) => item.coverage < 60) ? 'warning' : 'success', affectedDomains: controlsUnavailable ? 'Control data unavailable for framework assessment' : frameworkRows.length === 0 ? 'No assessed framework coverage' : `${frameworkRows.filter((item) => item.coverage < 80).length} frameworks require assurance uplift`, routeKey: 'reports' },
      { label: 'Reporting attestation workload', count: reportingCenterUnavailable || !reportingCenterState ? 'Not assessed' : reportingCenterState.generatedReports.length, status: reportingCenterUnavailable || !reportingCenterState ? 'default' : reportingCenterState.summary.awaitingAttestation > 0 ? 'warning' : 'success', affectedDomains: reportingCenterUnavailable || !reportingCenterState ? 'Reporting Center not assessed' : `${reportingCenterState.summary.awaitingAttestation} generated reports await attestation`, routeKey: 'reports' },
      { label: 'Supplier risk posture', count: suppliersUnavailable ? 'Not assessed' : executiveData.vendors.length, status: suppliersUnavailable || executiveData.vendors.length === 0 ? 'default' : vendorTiers.critical > 0 ? 'critical' : vendorTiers.high > 0 ? 'warning' : 'success', affectedDomains: suppliersUnavailable ? 'Supplier data unavailable for assessment' : executiveData.vendors.length === 0 ? 'No supplier records available for assessment' : `${vendorTiers.critical} critical and ${vendorTiers.high} high-risk suppliers recorded`, routeKey: 'tprm-dashboard' },
      { label: 'AI governance posture', count: aiGovernanceUnavailable || effectiveAi.score === null ? 'Not assessed' : effectiveAi.systems, status: aiGovernanceUnavailable || effectiveAi.score === null ? 'default' : effectiveAi.highRisk > 0 ? 'warning' : 'success', affectedDomains: aiGovernanceUnavailable ? 'AI Governance data unavailable for assessment' : effectiveAi.score === null ? 'AI governance not assessed' : `${effectiveAi.highRisk} high-risk AI systems under governance review`, routeKey: 'ai-governance' },
      { label: 'Privacy governance posture', count: privacyGovernanceUnavailable || !privacyState ? 'Not assessed' : privacyState.summary.openPrivacyRisks, status: privacyGovernanceUnavailable || !privacyState ? 'default' : privacyState.summary.openPrivacyRisks > 0 ? 'warning' : 'success', affectedDomains: privacyGovernanceUnavailable ? 'Privacy Governance data unavailable for assessment' : privacyState?.summary.retentionCompliance == null ? 'Retention compliance not assessed' : `${privacyState.summary.retentionCompliance}% recorded retention compliance`, routeKey: 'privacy-data-governance' },
    ],
    [aiGovernanceUnavailable, auditReadinessUnavailable, controlCounts.failed, controlsUnavailable, effectiveAi.highRisk, effectiveAi.score, effectiveAi.systems, effectiveAuditSummary, enterprisePosture.exceptions.auditBlockers, evidenceHealth.missing, evidenceUnavailable, executiveData.controls.length, executiveData.evidence.length, executiveData.risks.length, executiveData.vendors.length, frameworkRows, privacyGovernanceUnavailable, privacyState, reportingCenterState, reportingCenterUnavailable, risksUnavailable, suppliersUnavailable, vendorTiers.critical, vendorTiers.high],
  );

  const overviewCards: Array<{ icon: ReactNode; title: string; metric: string; trend: string; tone: Tone; cta: string; path: string }> = [
    { icon: <RiskIcon size={18} />, title: 'Risk Management', metric: enterpriseRiskScore === null ? 'Not assessed' : `${enterprisePosture.exceptions.risksOutsideAppetite} outside appetite`, trend: risksUnavailable ? 'Risk data unavailable' : enterpriseRiskScore === null ? 'No Risk records in scope' : enterprisePosture.appetiteStatus, tone: risksUnavailable || enterpriseRiskScore === null ? 'default' : enterprisePosture.appetiteStatus === 'Outside' ? 'warning' : 'success', cta: 'View risks', path: 'risks' },
    { icon: <ReportsIcon size={18} />, title: 'Compliance & Frameworks', metric: formatOptionalPercent(metrics.complianceCoverage), trend: complianceUnavailableInputs.length > 0 ? `Partial data: ${complianceUnavailableInputLabel} unavailable` : frameworkRows.length ? `${frameworkRows.length} mapped` : 'No assessed frameworks', tone: metrics.complianceCoverage === null || complianceUnavailableInputs.length > 0 ? 'default' : getToneFromScore(metrics.complianceCoverage), cta: 'Open compliance', path: 'reports' },
    { icon: <RiskIcon size={18} />, title: 'Controls & Assurance', metric: executiveData.controls.length ? `${controlCounts.implemented} implemented` : 'Not assessed', trend: controlsUnavailable ? 'Control data unavailable' : executiveData.controls.length ? `${controlCounts.inProgress} in progress` : 'No Control records', tone: controlsUnavailable || executiveData.controls.length === 0 ? 'default' : controlCounts.failed > 0 ? 'warning' : 'success', cta: 'Review controls', path: 'controls' },
    { icon: <ReportsIcon size={18} />, title: 'Evidence Management', metric: executiveData.evidence.length ? `${evidenceHealth.valid} valid` : 'Not assessed', trend: evidenceUnavailable ? 'Evidence data unavailable' : executiveData.evidence.length ? `${evidenceHealth.dueForReview} due` : 'No Evidence records', tone: evidenceUnavailable || executiveData.evidence.length === 0 ? 'default' : evidenceHealth.expired > 0 ? 'warning' : 'success', cta: 'Request evidence', path: 'evidence' },
    { icon: <AuditIcon size={18} />, title: 'Audit Readiness', metric: formatOptionalPercent(auditAverage), trend: auditReadinessUnavailable ? 'Audit readiness data unavailable' : auditAverage === null ? 'No recorded audit assessment' : `${enterprisePosture.exceptions.auditBlockers} blockers`, tone: auditAverage === null ? 'default' : getToneFromScore(auditAverage), cta: 'Open audit', path: 'audit-readiness' },
    { icon: <VendorIcon size={18} />, title: 'Third-Party Risk', metric: suppliersUnavailable ? 'Not assessed' : metrics.vendorExposure, trend: suppliersUnavailable ? 'Supplier data unavailable' : executiveData.vendors.length ? `${enterprisePosture.exceptions.highRiskVendors} high-risk` : 'No supplier records', tone: suppliersUnavailable || metrics.vendorExposure === 'Not assessed' ? 'default' : metrics.vendorExposure === 'High' ? 'critical' : metrics.vendorExposure === 'Medium' ? 'warning' : 'success', cta: 'Review vendors', path: 'tprm-dashboard' },
    { icon: <PolicyIcon size={18} />, title: 'Governance & Policies', metric: governanceDocumentsUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'Not assessed' : `${executiveData.governanceDocuments.length} documents`, trend: reviewTasksUnavailable ? 'Review task data unavailable' : governanceDocumentsUnavailable ? 'Governance document data unavailable' : executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0 ? 'No governance records' : `${executiveData.reviewTasks.filter((task) => task.status !== 'completed').length} pending reviews`, tone: governanceDocumentsUnavailable || reviewTasksUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'default' : executiveData.reviewTasks.some((task) => task.status !== 'completed') ? 'warning' : 'success', cta: 'Open governance', path: 'governance-documents' },
    { icon: <TrainingIcon size={18} />, title: 'Training & Awareness', metric: formatOptionalPercent(effectiveTrainingSummary.overallCompletionRate), trend: trainingSummary ? `${effectiveTrainingSummary.activeCampaigns} campaigns` : 'Training data unavailable', tone: effectiveTrainingSummary.overallCompletionRate === null ? 'default' : getToneFromScore(effectiveTrainingSummary.overallCompletionRate), cta: 'Open training', path: 'training' },
  ];

  const actionCenterItems: Array<{ label: string; value: number | string; tone: Tone; path: string }> = [
    { label: 'Risks outside appetite', value: unavailableDataSources.includes('Risks') ? 'Not assessed' : enterprisePosture.exceptions.risksOutsideAppetite, tone: unavailableDataSources.includes('Risks') ? 'default' : getToneFromCount(enterprisePosture.exceptions.risksOutsideAppetite, 1, 2), path: 'risks' },
    { label: 'Failed controls', value: unavailableDataSources.includes('Controls') ? 'Not assessed' : enterprisePosture.exceptions.failedControls, tone: unavailableDataSources.includes('Controls') ? 'default' : getToneFromCount(enterprisePosture.exceptions.failedControls, 1, 3), path: 'controls' },
    { label: 'Expired evidence', value: unavailableDataSources.includes('Evidence') ? 'Not assessed' : evidenceHealth.expired, tone: unavailableDataSources.includes('Evidence') ? 'default' : getToneFromCount(evidenceHealth.expired, 1, 3), path: 'evidence' },
    { label: 'Audit blockers', value: unavailableDataSources.includes('Audit readiness') ? 'Not assessed' : enterprisePosture.exceptions.auditBlockers, tone: unavailableDataSources.includes('Audit readiness') ? 'default' : getToneFromCount(enterprisePosture.exceptions.auditBlockers, 1, 2), path: 'audit-readiness' },
    { label: 'High-risk vendors', value: unavailableDataSources.includes('Suppliers') ? 'Not assessed' : enterprisePosture.exceptions.highRiskVendors, tone: unavailableDataSources.includes('Suppliers') ? 'default' : getToneFromCount(enterprisePosture.exceptions.highRiskVendors, 1, 2), path: 'tprm-dashboard' },
    { label: 'Pending policy reviews', value: reviewTasksUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'Not assessed' : executiveData.reviewTasks.filter((task) => task.status !== 'completed').length, tone: reviewTasksUnavailable || (executiveData.governanceDocuments.length === 0 && executiveData.reviewTasks.length === 0) ? 'default' : executiveData.reviewTasks.some((task) => task.status !== 'completed') ? 'warning' : 'success' as Tone, path: 'governance-documents' },
    { label: 'Overdue training', value: trainingSummary ? effectiveTrainingSummary.overdueAssignments : 'Not assessed', tone: trainingSummary ? getToneFromCount(effectiveTrainingSummary.overdueAssignments, 1, 3) : 'default', path: 'training' },
    { label: 'Unresolved critical issues', value: unavailableDataSources.includes('Issues') ? 'Not assessed' : metrics.criticalIssueCount, tone: unavailableDataSources.includes('Issues') ? 'default' : getToneFromCount(metrics.criticalIssueCount, 1, 2), path: 'issues' },
  ];

  const complianceTrendPoints = useMemo<TrendPoint[]>(() => [], []);
  const enterpriseRiskKpiTrend = useMemo<number[]>(() => [], []);
  const complianceKpiTrend = useMemo<number[]>(() => [], []);
  const auditKpiTrend = useMemo<number[]>(() => [], []);
  const vendorKpiTrend = useMemo<number[]>(() => [], []);
  const resilienceKpiTrend = useMemo<number[]>(() => [], []);
  const aiGovernanceKpiTrend = useMemo<number[]>(() => [], []);

  const riskTrendSeries = useMemo(
    () => {
      const series = [
        { label: 'Critical', color: theme.colors.semantic.danger, severity: 'critical' },
        { label: 'High', color: '#f97316', severity: 'high' },
        { label: 'Medium', color: theme.colors.semantic.warning, severity: 'medium' },
        { label: 'Low', color: theme.colors.semantic.success, severity: 'low' },
        { label: 'Very Low', color: '#64748b', severity: 'very_low' },
      ].map((item) => ({
        label: item.label,
        color: item.color,
        points: buildMonthlySeries(
          scopedRisks
            .filter((risk) => item.severity === 'very_low'
              ? !['critical', 'high', 'medium', 'low'].includes(risk.severity)
              : risk.severity === item.severity)
            .map((risk) => risk.updatedAt || risk.createdAt),
          12,
        ),
      }));
      return series.some((item) => item.points.some((point) => point.value > 0)) ? series : [];
    },
    [scopedRisks],
  );
  const riskTrendDomain = useMemo(
    () =>
      buildTrendDomain(
        riskTrendSeries.flatMap((series) => series.points.map((point) => point.value)),
        {
          clampMin: 0,
          minPadding: 2,
          paddingRatio: 0.14,
          preferZeroFloor: true,
        },
      ),
    [riskTrendSeries],
  );
  const complianceTrendDomain = useMemo(
    () => ({ min: 0, max: 100 }),
    [],
  );
  const evidenceTrendPoints = useMemo(() => {
    const points = buildMonthlySeries(scopedEvidence.map((item) => item.lastReviewedAt || item.collectedAt), 12);
    return points.some((point) => point.value > 0) ? points : [];
  }, [scopedEvidence]);
  const trainingTrendPoints = useMemo<TrendPoint[]>(() => [], []);
  const incidentTrendPoints = useMemo(() => {
    const points = buildMonthlySeries(executiveData.issues.map((issue) => issue.dueDate), 12);
    return points.some((point) => point.value > 0) ? points : [];
  }, [executiveData.issues]);

  const auditStatusItems = useMemo(
    () => [
      { label: 'Ready', value: scopedAuditSummary.filter((item) => item.readinessPercent >= 80).length, color: theme.colors.semantic.success },
      { label: 'Watch', value: scopedAuditSummary.filter((item) => item.readinessPercent >= 60 && item.readinessPercent < 80).length, color: theme.colors.primary },
      { label: 'At risk', value: scopedAuditSummary.filter((item) => item.readinessPercent < 60).length, color: theme.colors.semantic.warning },
      { label: 'Open items', value: scopedAuditSummary.reduce((sum, item) => sum + item.openItems, 0), color: theme.colors.semantic.danger },
    ],
    [scopedAuditSummary],
  );

  const primaryKpis: Array<{ label: string; value: string | number; tone: Tone; statusLabel: string; path?: string; delta: string; trendPoints: number[] }> = [
    {
      label: 'Enterprise Risk Score',
      value: enterpriseRiskScore === null ? 'Not assessed' : Math.round(enterpriseRiskScore),
      tone: enterpriseRiskScore === null ? 'default' : getToneFromScore(enterpriseRiskScore),
      statusLabel: risksUnavailable ? 'Risk data unavailable' : enterpriseRiskScore === null ? 'No Risk records in scope' : getKpiStatusLabel('Enterprise Risk Score', enterpriseRiskScore, getToneFromScore(enterpriseRiskScore)),
      path: 'risks',
      delta: risksUnavailable ? 'Data unavailable' : 'No trend',
      trendPoints: enterpriseRiskKpiTrend,
    },
    {
      label: 'Compliance Score',
      value: metrics.complianceCoverage === null ? 'Not assessed' : Math.round(clamp(metrics.complianceCoverage)),
      tone: metrics.complianceCoverage === null || complianceUnavailableInputs.length > 0 ? 'default' : getToneFromScore(metrics.complianceCoverage),
      statusLabel: complianceUnavailableInputs.length > 0 ? `Partial inputs: ${complianceUnavailableInputLabel} unavailable` : metrics.complianceCoverage === null ? 'No recorded compliance assessment' : getKpiStatusLabel('Compliance Score', metrics.complianceCoverage, getToneFromScore(metrics.complianceCoverage)),
      path: 'compliance-workspace',
      delta: complianceUnavailableInputs.length > 0 ? 'Partial data' : 'No trend',
      trendPoints: complianceKpiTrend,
    },
    {
      label: 'Audit Readiness',
      value: auditAverage === null ? 'Not assessed' : Math.round(clamp(auditAverage)),
      tone: auditAverage === null ? 'default' : getToneFromScore(auditAverage),
      statusLabel: auditReadinessUnavailable ? 'Audit readiness data unavailable' : auditAverage === null ? 'No recorded audit assessment' : getKpiStatusLabel('Audit Readiness', auditAverage, getToneFromScore(auditAverage)),
      path: 'audit-workspace',
      delta: auditReadinessUnavailable ? 'Data unavailable' : 'No trend',
      trendPoints: auditKpiTrend,
    },
    {
      label: 'Vendor Exposure',
      value: vendorExposureScore === null ? 'Not assessed' : Math.round(vendorExposureScore),
      tone: vendorExposureScore === null ? 'default' : getToneFromScore(vendorExposureScore),
      statusLabel: suppliersUnavailable ? 'Supplier data unavailable' : vendorExposureScore === null ? 'No supplier records' : getKpiStatusLabel('Vendor Exposure', vendorExposureScore, getToneFromScore(vendorExposureScore)),
      path: 'vendor-workspace',
      delta: suppliersUnavailable ? 'Data unavailable' : 'No trend',
      trendPoints: vendorKpiTrend,
    },
    {
      label: 'Resilience Score',
      value: resilienceScore === null ? 'Not assessed' : Math.round(resilienceScore),
      tone: resilienceScore === null ? 'default' : getToneFromScore(resilienceScore),
      statusLabel: businessContinuityUnavailable ? 'Business Continuity data unavailable' : resilienceScore === null ? 'No recorded resilience assessment' : getKpiStatusLabel('Resilience Score', resilienceScore, getToneFromScore(resilienceScore)),
      path: 'business-continuity',
      delta: businessContinuityUnavailable ? 'Data unavailable' : 'No trend',
      trendPoints: resilienceKpiTrend,
    },
    {
      label: 'AI Governance Score',
      value: aiGovernanceScore === null ? 'Not assessed' : Math.round(aiGovernanceScore),
      tone: aiGovernanceScore === null ? 'default' : getToneFromScore(aiGovernanceScore),
      statusLabel: aiGovernanceUnavailable ? 'AI Governance data unavailable' : aiGovernanceScore === null ? 'No recorded compliance assessment' : getKpiStatusLabel('AI Governance Score', aiGovernanceScore, getToneFromScore(aiGovernanceScore)),
      path: 'ai-governance',
      delta: aiGovernanceUnavailable ? 'Data unavailable' : 'No trend',
      trendPoints: aiGovernanceKpiTrend,
    },
  ];

  const auditTrendPoints = useMemo<TrendPoint[]>(() => [], []);
  const vendorTrendPoints = useMemo<TrendPoint[]>(() => [], []);

  const aiTrendPoints = useMemo<TrendPoint[]>(() => [], []);

  const reportingWidgets = [
    {
      label: 'Board Readiness',
      value: recordedBoardPackStatus,
      detail: 'Recorded board pack status',
      tone: recordedBoardPackStatus.toLowerCase().includes('approved') ? 'success' as Tone : 'default' as Tone,
      path: 'reports',
    },
    {
      label: 'Committee Reporting Readiness',
      value: reportingCenterState ? `${reportingCenterState.summary.awaitingAttestation} awaiting attestation` : 'Not assessed',
      detail: 'Recorded attestation queue',
      tone: reportingCenterState && reportingCenterState.summary.awaitingAttestation > 0 ? 'warning' as Tone : 'default' as Tone,
      path: 'reports',
    },
    {
      label: 'Executive Reporting Status',
      value: reportingCenterState ? `${reportingCenterState.summary.generatedThisMonth} generated this month` : 'Not assessed',
      detail: 'Recorded reporting activity',
      tone: reportingCenterState?.summary.generatedThisMonth ? 'success' as Tone : 'default' as Tone,
      path: 'reports',
    },
    {
      label: 'Board Pack Status',
      value: recordedBoardPackStatus,
      detail: 'Recorded status',
      tone: recordedBoardPackStatus.toLowerCase().includes('approved') ? 'success' as Tone : 'default' as Tone,
      path: 'reports',
    },
  ];

  const forecastWidgets = [
    {
      label: 'Predicted Risk Exposure',
      currentValue: enterpriseRiskScore,
      forecastValue: null,
      detail: risksUnavailable ? 'Risk data unavailable; no forecast can be assessed' : 'No recorded forecast model output',
      confidence: 'Unavailable',
      tone: 'default' as Tone,
      path: 'risks',
    },
    {
      label: 'Compliance Forecast',
      currentValue: metrics.complianceCoverage === null ? null : clamp(metrics.complianceCoverage),
      forecastValue: null,
      detail: complianceUnavailableInputs.length > 0
        ? `Partial current inputs: ${complianceUnavailableInputLabel} unavailable; no forecast can be assessed`
        : 'No recorded forecast model output',
      confidence: 'Unavailable',
      tone: 'default' as Tone,
      path: 'reports',
    },
    {
      label: 'Audit Readiness Forecast',
      currentValue: auditAverage === null ? null : clamp(auditAverage),
      forecastValue: null,
      detail: auditReadinessUnavailable ? 'Audit readiness data unavailable; no forecast can be assessed' : 'No recorded forecast model output',
      confidence: 'Unavailable',
      tone: 'default' as Tone,
      path: 'audit-readiness',
    },
    {
      label: 'Vendor Forecast',
      currentValue: vendorExposureScore === null ? null : clamp(vendorExposureScore),
      forecastValue: null,
      detail: suppliersUnavailable ? 'Supplier data unavailable; no forecast can be assessed' : 'No recorded forecast model output',
      confidence: 'Unavailable',
      tone: 'default' as Tone,
      path: 'tprm-dashboard',
    },
  ];
  const overdueSupplierReviews = countOverdueSupplierReviews(executiveData.vendors);

  const complianceBreakdown = useMemo(() => {
    if (controlsUnavailable) {
      return { total: 0, segments: [] };
    }
    const totalControls = Math.max(scopedControls.length, 0);
    const compliant = controlCounts.implemented;
    const partial = controlCounts.inProgress;
    const attention = controlCounts.failed;
    const notAssessed = controlCounts.notApplicable;
    const frameworkCompliant = frameworkRows.filter((row) => row.coverage >= 80).length;
    const frameworkPartial = frameworkRows.filter((row) => row.coverage >= 60 && row.coverage < 80).length;
    const frameworkAttention = frameworkRows.filter((row) => row.coverage < 60).length;

    const liveBreakdown = {
      total: totalControls > 0 ? totalControls : frameworkRows.length,
      segments: totalControls > 0
        ? [
            { label: 'Compliant', value: compliant, color: theme.colors.semantic.success },
            { label: 'Partially compliant', value: partial, color: theme.colors.semantic.warning },
            { label: 'Non compliant', value: attention, color: theme.colors.semantic.danger },
            { label: 'Not assessed', value: notAssessed, color: theme.colors.text.muted },
          ]
        : [
            { label: 'Compliant', value: frameworkCompliant, color: theme.colors.semantic.success },
            { label: 'Partially compliant', value: frameworkPartial, color: theme.colors.semantic.warning },
            { label: 'Non compliant', value: frameworkAttention, color: theme.colors.semantic.danger },
          ],
    };

    return liveBreakdown;
  }, [controlCounts.failed, controlCounts.implemented, controlCounts.inProgress, controlCounts.notApplicable, controlsUnavailable, scopedControls.length, frameworkRows]);

  const frameworkCoverageItems = useMemo(
    () => {
      const displayOrder = DEFAULT_DASHBOARD_FRAMEWORKS.map((framework) => normalizeFrameworkKey(framework));
      const items = frameworkRows
        .filter((row) => {
          const codeKey = normalizeFrameworkKey(row.frameworkCode);
          const labelKey = normalizeFrameworkKey(row.framework);
          if (codeKey === 'CUSTOM' || labelKey === 'CUSTOM') return false;
          return displayOrder.includes(codeKey) || displayOrder.includes(labelKey);
        })
        .sort((left, right) => {
          const leftKey = normalizeFrameworkKey(left.frameworkCode || left.framework);
          const rightKey = normalizeFrameworkKey(right.frameworkCode || right.framework);
          return displayOrder.indexOf(leftKey) - displayOrder.indexOf(rightKey);
        })
        .slice(0, DEFAULT_DASHBOARD_FRAMEWORKS.length)
        .map((row) => ({
          label: row.framework,
          coverage: row.coverage,
          tone: row.coverage >= 80 ? 'success' : row.coverage >= 60 ? 'warning' : 'critical' as Tone,
          controlsMapped: row.controlsMapped,
          complianceScore: row.coverage,
          trend: 'Current snapshot',
        }));

      const iso42001Key = normalizeFrameworkKey('ISO 42001 (AI)');
      const hasIso42001 = items.some((item) => normalizeFrameworkKey(item.label) === iso42001Key);
      const iso42001Program = aiGovernanceState?.compliancePrograms.find((program) => program.frameworkCode === 'ISO42001');
      const iso42001MappedControls = aiGovernanceState?.controls.filter((control) =>
        control.mappedFrameworks.some((framework) => normalizeFrameworkKey(framework) === iso42001Key),
      ).length || 0;

      if (!hasIso42001 && iso42001Program && (iso42001Program.controlCoveragePercent > 0 || iso42001MappedControls > 0)) {
        items.push({
          label: 'ISO 42001 (AI)',
          coverage: iso42001Program.controlCoveragePercent,
          tone: iso42001Program.status === 'healthy' ? 'success' : iso42001Program.status === 'watch' ? 'warning' : 'critical',
          controlsMapped: iso42001MappedControls,
          complianceScore: iso42001Program.score,
          trend: 'Current snapshot',
        });
      }

      return items.sort((left, right) =>
        displayOrder.indexOf(normalizeFrameworkKey(left.label)) - displayOrder.indexOf(normalizeFrameworkKey(right.label)),
      );
    },
    [aiGovernanceState, frameworkRows],
  );

  const executiveStatusValue = enterpriseRiskScore === null
    ? 'not assessed because no Risk records are in scope'
    : enterpriseRiskScore >= 75
      ? 'stable with manageable remediation pressure'
      : enterpriseRiskScore >= 55
        ? 'mixed with targeted remediation pressure'
        : 'under pressure from exposure and assurance gaps';

  const executiveSummaryStrip = [
    { label: 'Enterprise Status', value: executiveStatusValue, tone: enterpriseRiskScore === null ? 'default' as Tone : getToneFromScore(enterpriseRiskScore), routeKey: 'dashboard' },
    { label: 'Top Risk Domain', value: topRiskCategorySegments[0]?.value ? topRiskCategorySegments[0].label : 'Not assessed', tone: topRiskCategorySegments[0]?.value ? 'warning' as Tone : 'default' as Tone, routeKey: 'risks' },
    { label: 'Highest Compliance Gap', value: frameworkCoverageItems.length ? frameworkCoverageItems.slice().sort((left, right) => left.coverage - right.coverage)[0]?.label : 'Not assessed', tone: frameworkCoverageItems.length === 0 ? 'default' as Tone : frameworkCoverageItems.some((item) => item.tone === 'critical') ? 'critical' as Tone : 'success' as Tone, routeKey: 'reports' },
    { label: 'Board Readiness', value: recordedBoardPackStatus, tone: recordedBoardPackStatus.toLowerCase().includes('approved') ? 'success' as Tone : 'default' as Tone, routeKey: 'reports' },
    { label: 'Next Committee Action', value: topPriorities[0] || 'No recorded action', tone: topPriorities.length ? 'warning' as Tone : 'default' as Tone, routeKey: 'reports' },
  ];

  const executiveInsights = [
    {
      label: 'Risk Momentum',
      value: metrics.priorityRisks[0] ? metrics.priorityRisks[0].title : 'Risk posture not assessed',
      note: risksUnavailable ? 'Risk data is unavailable for assessment.' : metrics.priorityRisks[0] ? `${metrics.priorityRisks[0].residual} residual with ${metrics.priorityRisks[0].status.toLowerCase()} status.` : 'No Risk records are present in the current scope.',
      tone: metrics.priorityRisks[0] ? 'warning' as Tone : 'default' as Tone,
      routeKey: 'risks',
      trend: 'Current snapshot',
      action: 'Open risk workspace',
    },
    {
      label: 'Compliance Coverage',
      value: frameworkCoverageItems.slice().sort((left, right) => left.coverage - right.coverage)[0]?.label
        ? `${frameworkCoverageItems.slice().sort((left, right) => left.coverage - right.coverage)[0]?.label} at ${frameworkCoverageItems.slice().sort((left, right) => left.coverage - right.coverage)[0]?.coverage}%`
        : 'Compliance posture not assessed',
      note: frameworkCoverageItems.length ? `${frameworkCoverageItems.slice().sort((left, right) => left.coverage - right.coverage)[0]?.controlsMapped} mapped controls support the lowest-performing framework.` : 'No recorded framework coverage is available.',
      tone: frameworkCoverageItems.length === 0 ? 'default' as Tone : frameworkCoverageItems.some((item) => item.tone === 'critical') ? 'critical' as Tone : 'success' as Tone,
      routeKey: 'reports',
      trend: 'Current snapshot',
      action: 'Open compliance workspace',
    },
    {
      label: 'Evidence Pressure',
      value: evidenceUnavailable ? 'Evidence data unavailable' : executiveData.evidence.length === 0 ? 'Evidence posture not assessed' : evidenceHealth.expired > 0 ? `${evidenceHealth.expired} artifacts expired` : `${evidenceHealth.dueForReview} items nearing expiry`,
      note: evidenceUnavailable ? 'Evidence freshness cannot be assessed until the source is available.' : executiveData.evidence.length === 0 ? 'No Evidence records are available for freshness assessment.' : evidenceHealth.expired > 0 ? `${evidenceHealth.missing} missing and ${evidenceHealth.dueForReview} nearing expiry.` : 'Evidence freshness is within review tolerance.',
      tone: evidenceUnavailable || executiveData.evidence.length === 0 ? 'default' as Tone : evidenceHealth.expired > 0 ? 'critical' as Tone : evidenceHealth.dueForReview > 0 ? 'warning' as Tone : 'success' as Tone,
      routeKey: 'evidence',
      trend: 'Current snapshot',
      action: 'Open evidence workspace',
    },
    {
      label: 'Vendor Concentration',
      value: suppliersUnavailable ? 'Supplier data unavailable' : executiveData.vendors.length === 0 ? 'Vendor posture not assessed' : vendorTiers.critical > 0 ? 'Vendor concentration risk detected' : vendorTiers.high > 0 ? 'High-risk vendor pocket' : 'Vendor posture within tolerance',
      note: suppliersUnavailable ? 'Supplier concentration cannot be assessed until the source is available.' : executiveData.vendors.length === 0 ? 'No supplier records are available for assessment.' : `${enterprisePosture.exceptions.highRiskVendors} high-risk vendors currently tracked.`,
      tone: suppliersUnavailable || executiveData.vendors.length === 0 ? 'default' as Tone : enterprisePosture.exceptions.highRiskVendors > 0 ? 'warning' as Tone : 'success' as Tone,
      routeKey: 'tprm-dashboard',
      trend: 'Current snapshot',
      action: 'Open third-party workspace',
    },
    {
      label: 'Audit Readiness',
      value: auditReadinessUnavailable ? 'Audit readiness data unavailable' : auditAverage === null ? 'Audit readiness not assessed' : `${clamp(auditAverage)}% current readiness`,
      note: auditReadinessUnavailable ? 'Audit readiness cannot be assessed until the source is available.' : auditAverage === null ? 'No recorded audit readiness assessments.' : `${clamp(auditAverage)}% readiness across ${effectiveAuditSummary.length} frameworks.`,
      tone: auditAverage === null ? 'default' as Tone : enterprisePosture.exceptions.auditBlockers > 0 ? 'warning' as Tone : 'success' as Tone,
      routeKey: 'audit-readiness',
      trend: auditAverage === null ? 'Not assessed' : 'Current snapshot',
      action: 'Open audit workspace',
    },
    {
      label: 'AI Governance',
      value: aiGovernanceScore === null
        ? 'AI governance compliance is not assessed'
        : effectiveAi.highRisk > 0 ? `AI governance score is ${aiGovernanceScore}% with elevated systems in scope` : `AI governance score is ${aiGovernanceScore}%`,
      note: aiGovernanceState
        ? `${effectiveAi.systems} systems in scope with ${effectiveAi.highRisk} high-risk systems.`
        : 'AI Governance data is unavailable for assessment.',
      tone: aiGovernanceScore === null ? 'default' as Tone : effectiveAi.highRisk > 0 ? 'warning' as Tone : 'success' as Tone,
      routeKey: 'ai-governance',
      trend: aiGovernanceScore === null ? 'Not assessed' : 'Current snapshot',
      action: 'Open AI governance workspace',
    },
  ];

  if (loading) {
    return <div style={{ maxWidth: 1800, margin: '0 auto', padding: theme.spacing[8], textAlign: 'center', color: theme.colors.text.secondary }}>Loading Enterprise GRC Command Dashboard...</div>;
  }

  if (!currentWorkspace.id) {
    return <WorkspaceEmptyState onNavigate={navigateTo} />;
  }

  return (
    <div className="executiveDashboardRoot" style={{ width: '100%', display: 'grid' }}>
      <ExecutiveStatusBanner
        title={isExecutiveDashboard ? 'Executive Command Dashboard' : 'Executive Overview Dashboard'}
        subtitle={isExecutiveDashboard ? 'Focused command views for executive oversight and board decisions' : 'Current recorded enterprise posture and operational overview'}
        selectedFramework={selectedFramework}
        frameworkOptions={mergedFrameworkOptions}
        onFrameworkChange={setSelectedFramework}
        onOpenReporting={() => navigateTo('reports')}
      />

      {unavailableDataSources.length > 0 ? (
        <div
          role="alert"
          style={{
            padding: `${theme.spacing[3]} ${theme.spacing[4]}`,
            border: `1px solid ${theme.colors.semantic.warning}`,
            borderRadius: theme.borderRadius.md,
            background: theme.colors.semantic.warningLight,
            color: theme.colors.text.main,
            fontSize: theme.typography.sizes.sm,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap' }}>
            <span>
              <strong>Some Executive data is unavailable.</strong>{' '}
              Metrics that depend on {unavailableDataSources.join(', ')} may be incomplete or shown as not assessed.
            </span>
            <Button variant="secondary" onClick={() => setDataRefreshKey((current) => current + 1)}>
              Retry data
            </Button>
          </div>
        </div>
      ) : null}

      {isExecutiveDashboard ? (
        <div
          role="tablist"
          aria-label="Executive dashboard views"
          style={{
            display: 'flex',
            gap: 6,
            overflowX: 'auto',
            padding: '6px 2px 8px',
            scrollbarWidth: 'thin',
          }}
        >
          {EXECUTIVE_DASHBOARD_TABS.map((tab) => {
            const isActive = activeDashboardTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`executive-dashboard-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`executive-dashboard-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveDashboardTab(tab.id)}
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                  event.preventDefault();
                  const currentIndex = EXECUTIVE_DASHBOARD_TABS.findIndex((item) => item.id === activeDashboardTab);
                  const direction = event.key === 'ArrowRight' ? 1 : -1;
                  const nextIndex = (currentIndex + direction + EXECUTIVE_DASHBOARD_TABS.length) % EXECUTIVE_DASHBOARD_TABS.length;
                  const nextTab = EXECUTIVE_DASHBOARD_TABS[nextIndex];
                  setActiveDashboardTab(nextTab.id);
                  requestAnimationFrame(() => document.getElementById(`executive-dashboard-tab-${nextTab.id}`)?.focus());
                }}
                style={{
                  flex: '0 0 auto',
                  minHeight: 38,
                  padding: '8px 14px',
                  borderRadius: theme.borderRadius.full,
                  border: `1px solid ${isActive ? theme.colors.primary : theme.colors.border}`,
                  background: isActive ? theme.colors.primaryLight : theme.colors.surface,
                  color: isActive ? theme.colors.primary : theme.colors.text.secondary,
                  fontSize: theme.typography.sizes.sm,
                  fontWeight: isActive ? theme.typography.weights.bold : theme.typography.weights.semibold,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: isActive ? theme.shadows.card : 'none',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <section id="executive-dashboard-panel-overview" role={isExecutiveDashboard ? 'tabpanel' : undefined} aria-labelledby={isExecutiveDashboard ? 'executive-dashboard-tab-overview' : undefined} style={{ display: isExecutiveDashboard && showDashboardTab('overview') ? 'block' : 'none' }}>
        <ExecutiveSummaryStrip items={executiveSummaryStrip.map((item) => ({ ...item, onClick: navigateTo }))} />
      </section>

      <section style={{ display: showDashboardTab('overview') ? 'grid' : 'none', gap: 4, paddingTop: 0, marginBottom: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, width: '100%' }}>
          {primaryKpis.map((kpi) => (
            <CompactPrimaryKpi
              key={kpi.label}
              label={kpi.label}
              value={kpi.value}
              tone={kpi.tone}
              statusLabel={kpi.statusLabel}
              delta={kpi.delta}
              onClick={kpi.path ? () => navigateTo(kpi.path!) : undefined}
            />
          ))}
        </div>
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('overview') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: theme.spacing[2] }}>
        {secondaryIndicators.map((item) => <SecondaryIndicator key={item.label} label={item.label} value={item.value} detail={item.detail} tone={item.tone} />)}
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('overview') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: theme.spacing[2], alignItems: 'start' }}>
        <ExecutiveHealthCard score={executiveHealthIndex} trend={enterpriseTrendLabel} inputCoverage={executiveHealthInputCoverage} onClick={() => navigateTo('dashboard')} />
        <ChartPanel title="Executive Alerts" subtitle="Counts, severity, drill-down" summary={<Badge variant="warning" size="sm">{executiveAlerts.filter((item) => item.count > 0).length} active</Badge>}>
          <ExecutiveAlertsPanel items={executiveAlerts} onNavigate={navigateTo} />
        </ChartPanel>
        <ChartPanel title="Executive Calendar" subtitle="Upcoming reviews and meetings" summary={<Badge variant="default" size="sm">{executiveCalendar.length} {executiveCalendarUnavailableSources.length > 0 ? 'recorded · partial' : 'scheduled'}</Badge>}>
          <ExecutiveCalendarPanel items={executiveCalendar} unavailableSources={executiveCalendarUnavailableSources} onNavigate={navigateTo} />
        </ChartPanel>
      </section>

      <section style={{ display: 'none' }}>
        <ChartPanel title="Executive Insights" subtitle="Dynamic platform signals" summary={<Button variant="secondary" onClick={() => navigateTo('reports')}>Open Reporting</Button>}>
          <ExecutiveInsightGrid items={executiveInsights} onNavigate={navigateTo} />
        </ChartPanel>
      </section>

      <section id="executive-dashboard-panel-risk-compliance" role={isExecutiveDashboard ? 'tabpanel' : undefined} aria-labelledby={isExecutiveDashboard ? 'executive-dashboard-tab-risk-compliance' : undefined} style={{ display: showDashboardTab('risk-compliance') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'stretch', paddingTop: 0 }}>
        <SectionContainer title="Risk Heatmap" subtitle="Residual matrix" action={<Button variant="secondary" onClick={() => navigateTo('risks')}>View Risk Register</Button>} priority="primary" compact>
          <div style={{ minHeight: 174, height: '100%', display: 'grid', alignItems: 'start', paddingTop: 0, paddingBottom: 0 }}>
            {risksUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, textAlign: 'center', padding: theme.spacing[4] }}>Risk data unavailable for heatmap analysis</div> : <ExecutiveRiskHeatmap risks={scopedRisks} />}
          </div>
        </SectionContainer>
        <ChartPanel title="Top Risk Categories" subtitle="Risk mix" summary={<Button variant="secondary" onClick={() => navigateTo('risks')}>View All Risks</Button>} priority="primary" compact>
          <div style={{ minHeight: 174, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', paddingTop: 2, paddingBottom: 0, gap: 4 }}>
            <div style={{ minHeight: 0, display: 'grid', alignItems: 'center', marginTop: 2, flex: 1 }}>
              <TopRiskCategoryBreakdown segments={topRiskCategorySegments} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, borderTop: border, paddingTop: 6, marginTop: 'auto', marginBottom: 2 }}>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Domains</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: risksUnavailable ? theme.colors.text.muted : theme.colors.text.main, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{risksUnavailable ? 'Not assessed' : topRiskCategorySegments.filter((segment) => segment.value > 0).length}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Critical</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: risksUnavailable ? theme.colors.text.muted : theme.colors.semantic.danger, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{risksUnavailable ? 'Not assessed' : scopedRisks.filter((risk) => (risk.severity || '').toLowerCase() === 'critical').length}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Outside appetite</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: risksUnavailable ? theme.colors.text.muted : theme.colors.semantic.warning, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{risksUnavailable ? 'Not assessed' : enterprisePosture.exceptions.risksOutsideAppetite}</strong>
              </div>
            </div>
          </div>
        </ChartPanel>
        <ChartPanel title="Compliance Overview" subtitle="Control posture" summary={<Button variant="secondary" onClick={() => navigateTo('compliance-workspace')}>View Compliance</Button>} priority="primary" compact>
          <div style={{ minHeight: 174, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', paddingTop: 2, paddingBottom: 0, gap: 6 }}>
            <div style={{ minHeight: 0, display: 'grid', alignItems: 'center', marginTop: 2, flex: 1 }}>
              <DonutBreakdown
                total={complianceBreakdown.total}
                segments={complianceBreakdown.segments}
                emptyMessage={controlsUnavailable ? 'Control data unavailable' : 'No framework mappings available yet'}
                centerLabel="Total Controls"
                layout="split"
                diameter={152}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, borderTop: border, paddingTop: 6, marginTop: 'auto' }}>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Frameworks</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{frameworkRows.length}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Implemented</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.semantic.success, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{controlsUnavailable ? 'Not assessed' : controlCounts.implemented}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Exceptions</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.semantic.warning, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{controlsUnavailable ? 'Not assessed' : controlCounts.failed}</strong>
              </div>
            </div>
          </div>
        </ChartPanel>
      </section>

      <section id="executive-dashboard-panel-assurance" role={isExecutiveDashboard ? 'tabpanel' : undefined} aria-labelledby={isExecutiveDashboard ? 'executive-dashboard-tab-assurance' : undefined} style={{ display: showDashboardTab('assurance') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, paddingTop: 4 }}>
        <ChartPanel title="Open Actions" subtitle="Immediate items" summary={<Button variant="secondary" onClick={() => navigateTo('issues')}>View All</Button>} priority="supporting" compact>
          <div style={{ display: 'flex', minHeight: 92, height: '100%', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ display: 'grid', gap: 8, alignContent: 'start', flex: 1, paddingBottom: 6 }}>
              {actionCenterItems.slice(0, 5).map((item) => (
                <div key={item.label} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: theme.spacing[2], alignItems: 'center' }}>
                  <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.main }}>{item.label}</span>
                  <strong
                    style={{
                      color:
                        item.tone === 'critical'
                          ? theme.colors.semantic.danger
                          : item.tone === 'warning'
                            ? theme.colors.semantic.warning
                            : theme.colors.semantic.success,
                      fontSize: theme.typography.sizes.sm,
                      fontWeight: theme.typography.weights.bold,
                      lineHeight: 1,
                    }}
                  >
                    {item.value}
                  </strong>
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, borderTop: border, paddingTop: 8, marginTop: 'auto' }}>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Policies</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: reviewTasksUnavailable ? theme.colors.text.muted : theme.colors.semantic.success, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{reviewTasksUnavailable ? 'Not assessed' : executiveData.reviewTasks.filter((task) => task.status !== 'completed').length}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Training</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: trainingSummary ? theme.colors.semantic.danger : theme.colors.text.muted, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{trainingSummary ? effectiveTrainingSummary.overdueAssignments : 'Not assessed'}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Issues</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: issuesUnavailable ? theme.colors.text.muted : openIssues > 0 ? theme.colors.semantic.danger : theme.colors.semantic.success, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{issuesUnavailable ? 'Not assessed' : openIssues}</strong>
              </div>
            </div>
          </div>
        </ChartPanel>
        <ChartPanel title="Audit Status" subtitle="Readiness" summary={<Button variant="secondary" onClick={() => navigateTo('audit-workspace')}>View All</Button>} priority="supporting" compact>
          <div style={{ minHeight: 82, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingTop: 4, paddingBottom: 0 }}>
            <BarList items={auditReadinessUnavailable ? [] : auditStatusItems} emptyMessage={auditReadinessUnavailable ? 'Audit readiness data unavailable for status analysis' : 'No audit readiness data available yet'} />
          </div>
        </ChartPanel>
        <ChartPanel title="Evidence Overview" subtitle="Evidence health" summary={<Button variant="secondary" onClick={() => navigateTo('evidence-workspace')}>View All</Button>} priority="supporting" compact>
          <div style={{ display: 'flex', minHeight: 92, height: '100%', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            <div style={{ display: 'grid', gap: 8, alignContent: 'start', flex: 1, paddingBottom: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Total evidence</span><strong style={{ color: evidenceUnavailable ? theme.colors.text.muted : theme.colors.primary, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{evidenceUnavailable ? 'Not assessed' : executiveData.evidence.length.toLocaleString()}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Expiring (30 days)</span><strong style={{ color: evidenceUnavailable ? theme.colors.text.muted : theme.colors.semantic.warning, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.dueForReview}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Expired</span><strong style={{ color: evidenceUnavailable ? theme.colors.text.muted : theme.colors.semantic.danger, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.expired}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Missing evidence</span><strong style={{ color: evidenceUnavailable ? theme.colors.text.muted : '#8b5cf6', fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.missing}</strong></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, borderTop: border, paddingTop: 8, marginTop: 'auto' }}>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Valid</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: evidenceUnavailable ? theme.colors.text.muted : theme.colors.semantic.success, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.valid}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Freshness</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: evidenceUnavailable ? theme.colors.text.muted : theme.colors.primary, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{!evidenceUnavailable && executiveData.evidence.length ? `${Math.round((evidenceHealth.valid / executiveData.evidence.length) * 100)}%` : 'Not assessed'}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Controls</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.text.main, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{controlsUnavailable ? 'Not assessed' : controlCounts.implemented}</strong>
              </div>
            </div>
          </div>
        </ChartPanel>
        <ChartPanel title="Training Compliance" subtitle="Completion" summary={<Button variant="secondary" onClick={() => navigateTo('training-workspace')}>View All</Button>} priority="supporting" compact>
          <div style={{ display: 'flex', minHeight: 92, height: '100%', flexDirection: 'column', justifyContent: 'space-between', gap: 4 }}>
            {trainingUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.xs }}>Training data is unavailable for assessment.</div> : null}
            <div style={{ display: 'grid', gridTemplateColumns: '148px minmax(0, 1fr)', gap: theme.spacing[2], alignItems: 'center', flex: 1, paddingBottom: 6 }}>
              <MetricRing value={effectiveTrainingSummary.overallCompletionRate} label="Completion" tone={effectiveTrainingSummary.overallCompletionRate === null ? 'default' : getToneFromScore(effectiveTrainingSummary.overallCompletionRate)} />
              <div style={{ display: 'grid', gap: theme.spacing[1], alignContent: 'center' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Completion</span><strong style={{ color: effectiveTrainingSummary.overallCompletionRate === null ? theme.colors.text.muted : theme.colors.semantic.success, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{formatOptionalPercent(effectiveTrainingSummary.overallCompletionRate)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Overdue</span><strong style={{ color: trainingSummary ? theme.colors.semantic.danger : theme.colors.text.muted, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{trainingSummary ? effectiveTrainingSummary.overdueAssignments : 'Not assessed'}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.xs }}><span style={{ color: theme.colors.text.secondary }}>Active campaigns</span><strong style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{trainingSummary ? effectiveTrainingSummary.activeCampaigns : 'Not assessed'}</strong></div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, borderTop: border, paddingTop: 8, marginTop: 'auto' }}>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Campaigns</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{trainingSummary ? effectiveTrainingSummary.activeCampaigns : 'Not assessed'}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Overdue</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: trainingSummary ? theme.colors.semantic.danger : theme.colors.text.muted, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{trainingSummary ? effectiveTrainingSummary.overdueAssignments : 'Not assessed'}</strong>
              </div>
              <div style={{ display: 'grid', gap: 3 }}>
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Reviews</span>
                <strong style={{ fontSize: theme.typography.sizes.sm, color: reviewTasksUnavailable ? theme.colors.text.muted : theme.colors.semantic.success, fontWeight: theme.typography.weights.bold, lineHeight: 1 }}>{reviewTasksUnavailable ? 'Not assessed' : executiveData.reviewTasks.filter((task) => task.status !== 'completed').length}</strong>
              </div>
            </div>
          </div>
        </ChartPanel>
      </section>

      <section style={{ display: 'none' }}>
        <SectionContainer title="Risk Panel" subtitle="Compact heatmap and highest-priority risks. Risk remains visible without dominating the dashboard." action={<select value={scoringMode} onChange={(event) => setScoringMode(event.target.value as typeof scoringMode)} style={{ border, borderRadius: theme.borderRadius.lg, padding: `${theme.spacing[2]} ${theme.spacing[3]}`, background: theme.colors.surface, color: theme.colors.text.main }}><option value="inherent">Inherent</option><option value="residual">Residual</option><option value="target">Target</option><option value="appetite">Appetite Breach</option></select>}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px', gap: theme.spacing[3] }}>
            <EnhancedRiskHeatmap risks={filteredEngineRisks} scoringMode={scoringMode} onScoringModeChange={setScoringMode} />
            <div style={{ display: 'grid', gap: theme.spacing[2] }}>
              {metrics.priorityRisks.slice(0, 5).map((row) => (
                <Card key={row.id} style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                    <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{row.title}</div>
                    <Badge variant={row.appetiteStatus === 'Outside' ? 'danger' : 'success'} size="sm">{row.appetiteStatus}</Badge>
                  </div>
                  <div style={{ marginTop: theme.spacing[2], display: 'grid', gap: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                    <div>{row.category}</div>
                    <div>{row.status} • {row.residual}</div>
                    <div><Badge variant={severityVariant(row.severity)} size="sm">{titleCase(row.severity)}</Badge></div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="Action Center" subtitle="Cross-platform operational queue and decision pressure.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            <Card style={{ border, background: theme.colors.surfaceHover, padding: theme.spacing[3] }}>
              <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Weighted Priority Score</div>
              <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes['2xl'], fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{weightedProfile.finalScore}</div>
              <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{weightedProfile.driverExplanation}</div>
            </Card>
            {actionCenterItems.map((item) => <div key={item.label} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: theme.spacing[2], alignItems: 'center', paddingBottom: theme.spacing[2], borderBottom: border }}><span style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>{item.label}</span><Badge variant={item.tone === 'critical' ? 'danger' : item.tone === 'warning' ? 'warning' : item.tone === 'success' ? 'success' : 'default'} size="sm">{item.value}</Badge><Button variant="secondary" onClick={() => navigateTo(item.path)}>Open</Button></div>)}
          </div>
        </SectionContainer>
      </section>

      <section style={{ display: 'none' }}>
        <SectionContainer title="Controls & Evidence" subtitle="Assurance status across implementation and evidence upkeep.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Implemented controls</span><strong>{controlsUnavailable ? 'Not assessed' : controlCounts.implemented}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>In-progress controls</span><strong>{controlsUnavailable ? 'Not assessed' : controlCounts.inProgress}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Failed / ineffective</span><strong>{controlsUnavailable ? 'Not assessed' : controlCounts.failed}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Valid evidence</span><strong>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.valid}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Expired evidence</span><strong>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.expired}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Missing evidence</span><strong>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.missing}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Due for review</span><strong>{evidenceUnavailable ? 'Not assessed' : evidenceHealth.dueForReview}</strong></div>
          </div>
        </SectionContainer>
        <SectionContainer title="Audit & Governance" subtitle="Readiness, blockers, approvals, and review cadence.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {regulatoryComplianceUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>Regulatory compliance data is unavailable for assessment.</div> : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Audit readiness</span><strong>{auditReadinessUnavailable ? 'Not assessed' : formatOptionalPercent(auditAverage)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Open audit blockers</span><strong>{auditReadinessUnavailable ? 'Not assessed' : enterprisePosture.exceptions.auditBlockers}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Policies pending approval</span><strong>{reviewTasksUnavailable ? 'Not assessed' : data.reviewTasks.filter((task) => task.status !== 'completed').length}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Governance reviews overdue</span><strong>{reviewTasksUnavailable ? 'Not assessed' : data.reviewTasks.filter((task) => task.status === 'overdue').length}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Governance documents tracked</span><strong>{governanceDocumentsUnavailable ? 'Not assessed' : data.governanceDocuments.length}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>New regulations</span><strong>{regulatorySummary ? regulatorySummary.newRegulatoryChanges : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Open obligations</span><strong>{regulatorySummary ? regulatorySummary.activeObligations : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Upcoming reviews</span><strong>{regulatorySummary ? regulatorySummary.pendingReviews : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>High impact changes</span><strong>{regulatorySummary ? regulatorySummary.highImpactChanges : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Compliance exposure</span><strong>{regulatorySummary?.complianceExposure === null || !regulatorySummary ? 'Not assessed' : `${regulatorySummary.complianceExposure}%`}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Regulatory changes pending review</span><strong>{regulatorySummary ? regulatorySummary.pendingReviews : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Regulatory actions overdue</span><strong>{regulatorySummary ? regulatorySummary.overdueActions : 'Not assessed'}</strong></div>
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('regulatory-change')}>Open Regulatory Change</Button>
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="Third-Party & Training" subtitle="Vendor exposure, supplier review workload, and awareness cadence.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Vendors tracked</span><strong>{suppliersUnavailable ? 'Not assessed' : data.vendors.length}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>High-risk vendors</span><strong>{suppliersUnavailable ? 'Not assessed' : enterprisePosture.exceptions.highRiskVendors}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Supplier reviews overdue</span><strong>{suppliersUnavailable ? 'Not assessed' : overdueSupplierReviews}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Training completion</span><strong>{formatOptionalPercent(trainingSummary?.overallCompletionRate)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Overdue training</span><strong>{trainingSummary ? trainingSummary.overdueAssignments || 0 : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Active campaigns</span><strong>{trainingSummary ? trainingSummary.activeCampaigns || 0 : 'Not assessed'}</strong></div>
          </div>
        </SectionContainer>
        <SectionContainer title="Risk Intelligence" subtitle="Compact feed from the weighted scoring and forecasting engine.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {riskIntelligenceUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>Risk Intelligence data is unavailable for assessment.</div> : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Appetite breaches</span><strong>{riskIntelligenceSummary ? riskIntelligenceSummary.summary.appetiteBreaches : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Capacity breaches</span><strong>{riskIntelligenceSummary ? riskIntelligenceSummary.summary.capacityBreaches : 'Not assessed'}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}><span style={{ color: theme.colors.text.secondary }}>Critical KRIs</span><strong>{riskIntelligenceSummary ? riskIntelligenceSummary.summary.criticalKris : 'Not assessed'}</strong></div>
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              {riskIntelligenceUnavailable ? 'Risk Intelligence narrative and forecast data cannot be assessed until the source is available.' : riskIntelligenceSummary?.executiveSummary?.[0] || 'No recorded Risk Intelligence narrative is available.'}
            </div>
            {riskIntelligenceSummary?.topRisk ? (
              <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>
                Top risk: <strong>{riskIntelligenceSummary.topRisk.title}</strong> ({Math.round(riskIntelligenceSummary.topRisk.dynamicScore)})
              </div>
            ) : null}
            {riskIntelligenceSummary?.topForecast ? (
              <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>
                Forecast watch: <strong>{riskIntelligenceSummary.topForecast.scopeLabel}</strong> ({Math.round(riskIntelligenceSummary.topForecast.predicted90DayScore)} in 90 days)
              </div>
            ) : null}
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('risks')}>Open Risk Intelligence</Button>
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="AI Governance" subtitle="Compact posture view for AI inventory, model risk, incidents, and compliance readiness.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {aiGovernanceUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>AI Governance data is unavailable for assessment.</div> : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>AI systems</span>
              <strong>{aiGovernanceState ? aiGovernanceState.summary.aiSystems : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>High-risk AI</span>
              <strong>{aiGovernanceState ? aiGovernanceState.summary.highRiskAi : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Compliance score</span>
              <strong>{aiGovernanceState?.summary.aiComplianceScore === null || !aiGovernanceState ? 'Not assessed' : `${aiGovernanceState.summary.aiComplianceScore}%`}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Open AI incidents</span>
              <strong>{aiGovernanceState
                ? aiGovernanceState.incidents.filter((incident) => incident.status !== 'resolved').length
                : 'Not assessed'}</strong>
            </div>
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              {aiGovernanceUnavailable
                ? 'AI Governance data is unavailable for assessment.'
                : aiGovernanceState?.compliancePrograms.find((program) => program.frameworkCode === 'EU_AI_ACT')
                ? `EU AI Act score ${aiGovernanceState.compliancePrograms.find((program) => program.frameworkCode === 'EU_AI_ACT')?.score}% with ${aiGovernanceState.compliancePrograms.find((program) => program.frameworkCode === 'EU_AI_ACT')?.gapCount} gaps.`
                : 'Open AI Governance for inventory, model validation, incidents, and regulatory readiness.'}
            </div>
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('ai-governance')}>Open AI Governance</Button>
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="ESG Management" subtitle="Compact sustainability posture across score, carbon, supplier ESG, compliance, and board readiness.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {esgManagementUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>ESG Management data is unavailable for assessment.</div> : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Overall ESG score</span>
              <strong>{esgState ? `${esgState.summary.overallScore}%` : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Carbon footprint</span>
              <strong>{esgState ? `${esgState.summary.carbonFootprint} tCO2e` : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Supplier ESG rating</span>
              <strong>{esgState ? `${esgState.summary.supplierEsgRating}%` : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>ESG compliance</span>
              <strong>{esgState ? `${esgState.summary.complianceStatus}%` : 'Not assessed'}</strong>
            </div>
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              {esgManagementUnavailable
                ? 'ESG Management data is unavailable for assessment.'
                : esgState
                ? `${esgState.summary.portfolioIndicator}% operational portfolio indicator with ${esgState.boardView.openFindings} recorded open findings. Maturity is ${esgState.maturity.level.toLowerCase()}.`
                : 'Open ESG Management for recorded sustainability, carbon, supplier and risk information.'}
            </div>
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('esg-management')}>Open ESG Management</Button>
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="Privacy Governance" subtitle="Compact privacy posture across inventory, DSARs, DPIAs, incidents, and retention compliance.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {privacyGovernanceUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>Privacy Governance data is unavailable for assessment.</div> : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Privacy score</span>
              <strong>{privacyState?.summary.complianceScore == null ? 'Not assessed' : `${privacyState.summary.complianceScore}%`}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>PII assets</span>
              <strong>{privacyState ? privacyState.summary.piiAssets : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Open privacy risks</span>
              <strong>{privacyState ? privacyState.summary.openPrivacyRisks : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>DSAR requests</span>
              <strong>{privacyState ? privacyState.summary.dsarRequests : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Retention compliance</span>
              <strong>{privacyState?.summary.retentionCompliance == null ? 'Not assessed' : `${privacyState.summary.retentionCompliance}%`}</strong>
            </div>
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              {privacyGovernanceUnavailable
                ? 'Privacy Governance data is unavailable for assessment.'
                : privacyState
                ? `${privacyState.executiveView.thirdPartyExposure} with ${privacyState.summary.dataBreaches} active incidents and ${privacyState.summary.openDpias} open DPIAs.`
                : 'Open Privacy Governance for data inventory, RoPA, DSAR, breach, and transfer oversight.'}
            </div>
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('privacy-data-governance')}>Open Privacy Governance</Button>
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="Recent Reporting Activity" subtitle="Latest board and committee reporting output without expanding the dashboard footprint.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Generated this month</span>
              <strong>{reportingCenterState ? reportingCenterState.summary.generatedThisMonth : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Awaiting attestation</span>
              <strong>{reportingCenterState ? reportingCenterState.summary.awaitingAttestation : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Scheduled reports</span>
              <strong>{reportingCenterState ? reportingCenterState.summary.scheduledReports : 'Not assessed'}</strong>
            </div>
            {(reportingCenterState?.recentReports || []).slice(0, 3).map((report) => (
              <Card key={report.id} style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}>
                <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>
                  {report.title}
                </div>
                <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                  {report.scopeValue} · {report.status} · {new Date(report.createdAt).toLocaleDateString()}
                </div>
              </Card>
            ))}
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('reports')}>Open Reporting Center</Button>
            </div>
          </div>
        </SectionContainer>
        <SectionContainer title="Resilience & Recovery" subtitle="Compact BCM and operational resilience posture for continuity oversight.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {businessContinuityUnavailable ? <div role="status" style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.sm }}>Business Continuity data is unavailable for assessment.</div> : null}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Recovery readiness</span>
              <strong>{businessContinuityState?.summary.recoveryReadiness === null || !businessContinuityState ? 'Not assessed' : `${businessContinuityState.summary.recoveryReadiness}%`}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Critical services</span>
              <strong>{businessContinuityState ? businessContinuityState.criticalServices.length : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Upcoming exercises</span>
              <strong>{businessContinuityState
                ? businessContinuityState.exercises.filter((exercise) => new Date(exercise.exerciseDate).getTime() > Date.now()).length
                : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Plans due review</span>
              <strong>{businessContinuityState
                ? businessContinuityState.recoveryPlans.filter((plan) => plan.nextReviewAt && new Date(plan.nextReviewAt).getTime() < Date.now() + 30 * 86400000).length
                : 'Not assessed'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: theme.typography.sizes.sm }}>
              <span style={{ color: theme.colors.text.secondary }}>Resilience score</span>
              <strong>{businessContinuityState?.summary.resilienceScore ?? 'Not assessed'}</strong>
            </div>
            <div style={{ marginTop: theme.spacing[2] }}>
              <Button variant="secondary" onClick={() => navigateTo('business-continuity')}>Open BCM Dashboard</Button>
            </div>
          </div>
        </SectionContainer>
      </section>

      <section id="executive-dashboard-panel-forecasts" className="executiveTrendGrid" role={isExecutiveDashboard ? 'tabpanel' : undefined} aria-labelledby={isExecutiveDashboard ? 'executive-dashboard-tab-forecasts' : undefined} style={{ display: showDashboardTab('forecasts') ? 'grid' : 'none' }}>
        <ExecutiveTrendCard
          title="Risk Record Activity"
          subtitle="Records updated each month, grouped by current severity"
          actionLabel="View Risk Analytics"
          onAction={() => navigateTo('risks')}
          metrics={[
            { label: 'Critical', value: risksUnavailable ? 'Not assessed' : scopedRisks.filter((risk) => risk.severity === 'critical').length, color: risksUnavailable ? theme.colors.text.muted : theme.colors.semantic.danger },
            { label: 'High', value: risksUnavailable ? 'Not assessed' : scopedRisks.filter((risk) => risk.severity === 'high').length, color: risksUnavailable ? theme.colors.text.muted : '#f97316' },
            { label: 'Outside Appetite', value: risksUnavailable ? 'Not assessed' : enterprisePosture.exceptions.risksOutsideAppetite, color: risksUnavailable ? theme.colors.text.muted : theme.colors.semantic.warning },
            { label: 'Priority Risks', value: risksUnavailable ? 'Not assessed' : metrics.priorityRisks.length, color: risksUnavailable ? theme.colors.text.muted : theme.colors.text.main },
          ]}
        >
          <MultiLineTrendChart series={riskTrendSeries} emptyMessage={risksUnavailable ? 'Risk data unavailable for activity analysis' : 'No recent high-risk activity available yet'} minValue={riskTrendDomain.min} maxValue={riskTrendDomain.max} />
        </ExecutiveTrendCard>
        <ExecutiveTrendCard
          title="Compliance Trend"
          subtitle="Historical coverage snapshots"
          actionLabel="View Compliance Analytics"
          onAction={() => navigateTo('compliance-workspace')}
          metrics={[
            { label: 'Coverage', value: formatOptionalPercent(metrics.complianceCoverage), color: theme.colors.primary },
            { label: 'Implemented', value: controlsUnavailable ? 'Not assessed' : controlCounts.implemented, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.semantic.success },
            { label: 'Exceptions', value: controlsUnavailable ? 'Not assessed' : controlCounts.inProgress + controlCounts.failed, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.semantic.warning },
            { label: 'Frameworks', value: frameworkRows.length, color: theme.colors.text.main },
          ]}
        >
          <LineTrendChart points={complianceTrendPoints} color={theme.colors.primary} emptyMessage={controlsUnavailable ? 'Control data unavailable for compliance analysis' : 'No compliance coverage snapshots available yet'} minValue={complianceTrendDomain.min} maxValue={complianceTrendDomain.max} prominent fillArea ariaLabel="Historical compliance coverage snapshots" valueLabel="Coverage" valueSuffix="%" tooltipRows={[
            { label: 'Implemented', value: controlsUnavailable ? 'Not assessed' : controlCounts.implemented, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.semantic.success },
            { label: 'Exceptions', value: controlsUnavailable ? 'Not assessed' : controlCounts.inProgress + controlCounts.failed, color: controlsUnavailable ? theme.colors.text.muted : theme.colors.semantic.warning },
            { label: 'Frameworks', value: frameworkRows.length, color: theme.colors.text.main },
          ]} />
        </ExecutiveTrendCard>
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('forecasts') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: theme.spacing[2] }}>
        <ChartPanel title="Audit Trend" subtitle="Historical readiness snapshots" summary={<Button variant="secondary" onClick={() => navigateTo('audit-workspace')}>Open Audit Workspace</Button>}>
          <LineTrendChart points={auditTrendPoints} color={theme.colors.semantic.success} emptyMessage={auditReadinessUnavailable ? 'Audit readiness data unavailable for trend analysis' : 'No audit readiness trend available yet'} />
        </ChartPanel>
        <ChartPanel title="Vendor Risk Trend" subtitle="Historical exposure snapshots" summary={<Button variant="secondary" onClick={() => navigateTo('vendor-workspace')}>Open Third-Party Workspace</Button>}>
          <LineTrendChart points={vendorTrendPoints} color="#f97316" emptyMessage={suppliersUnavailable ? 'Supplier data unavailable for trend analysis' : 'No vendor exposure trend available yet'} />
        </ChartPanel>
        <ChartPanel title="AI Governance Trend" subtitle="12-month posture trend" summary={<Button variant="secondary" onClick={() => navigateTo('ai-governance')}>Open AI Governance</Button>}>
          <LineTrendChart points={aiTrendPoints} color={theme.colors.primary} emptyMessage={aiGovernanceUnavailable ? 'AI Governance data unavailable for trend analysis' : 'No AI governance trend available yet'} />
        </ChartPanel>
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('forecasts') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: theme.spacing[2] }}>
        <ChartPanel title="Evidence Record Activity" subtitle="Records collected or last reviewed each month" summary={<Button variant="secondary" onClick={() => navigateTo('evidence-workspace')}>Open Evidence</Button>}>
          <LineTrendChart points={evidenceTrendPoints} color="#8b5cf6" emptyMessage={evidenceUnavailable ? 'Evidence data unavailable for activity analysis' : 'No recent evidence record activity available yet'} ariaLabel="Twelve month evidence record activity by collection or latest review date" valueLabel="Records" />
        </ChartPanel>
        <ChartPanel title="Training Trend" subtitle="12-month completion trend" summary={<Button variant="secondary" onClick={() => navigateTo('training-workspace')}>Open Training</Button>}>
          <LineTrendChart points={trainingTrendPoints} color={theme.colors.semantic.success} emptyMessage={trainingUnavailable ? 'Training data unavailable for trend analysis' : 'No training trend available yet'} />
        </ChartPanel>
        <ChartPanel title="Incident Due Dates" subtitle="12-month due-date distribution" summary={<Button variant="secondary" onClick={() => navigateTo('issues')}>Open Incidents</Button>}>
          <LineTrendChart points={incidentTrendPoints} color={theme.colors.semantic.danger} emptyMessage={issuesUnavailable ? 'Issue data unavailable for due-date analysis' : 'No incident due dates available yet'} />
        </ChartPanel>
      </section>

      <section style={{ display: showDashboardTab('risk-compliance') ? 'block' : 'none', paddingTop: 4 }}>
        <ChartPanel title="Framework Coverage" subtitle="Coverage by framework" summary={<Badge variant="default" size="sm">{frameworkCoverageItems.length} shown</Badge>} priority="supporting">
          <FrameworkCoverageStrip items={frameworkCoverageItems} onItemClick={() => navigateTo('reports')} />
        </ChartPanel>
      </section>

      <section id="executive-dashboard-panel-board-reporting" role={isExecutiveDashboard ? 'tabpanel' : undefined} aria-labelledby={isExecutiveDashboard ? 'executive-dashboard-tab-board-reporting' : undefined} style={{ display: isExecutiveDashboard && showDashboardTab('board-reporting') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: theme.spacing[2] }}>
        {reportingWidgets.map((item) => (
          <SecondaryIndicator
            key={item.label}
            label={item.label}
            value={item.value}
            detail={item.detail}
            tone={item.tone}
            onClick={() => navigateTo(item.path)}
          />
        ))}
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('board-reporting') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: theme.spacing[2] }}>
        <ChartPanel
          title="Reporting Readiness"
          subtitle="Board, committee, and management reporting activity"
          summary={<Badge variant="default" size="sm">{reportingCenterUnavailable || !reportingCenterState ? 'Not assessed' : `${reportingCenterState.summary.generatedThisMonth} generated`}</Badge>}
        >
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {(reportingCenterState?.recentReports || []).slice(0, 4).map((report) => (
              <button
                key={report.id}
                type="button"
                onClick={() => navigateTo('reports')}
                style={{
                  border,
                  borderRadius: theme.borderRadius.lg,
                  background: theme.colors.surface,
                  padding: theme.spacing[3],
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: theme.spacing[3],
                  cursor: 'pointer',
                  textAlign: 'left',
                  color: theme.colors.text.main,
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: theme.typography.sizes.sm }}>{report.title}</strong>
                  <span style={{ display: 'block', marginTop: 4, fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{report.scopeValue}</span>
                </span>
                <Badge variant={report.status === 'approved' || report.status === 'distributed' ? 'success' : 'default'} size="sm">{titleCase(report.status)}</Badge>
              </button>
            ))}
            {(reportingCenterState?.recentReports || []).length === 0 ? (
              <div role={reportingCenterUnavailable || !reportingCenterState ? 'status' : undefined} style={{ padding: theme.spacing[4], textAlign: 'center', color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>
                {reportingCenterUnavailable || !reportingCenterState ? 'Reporting Center data is unavailable for assessment.' : 'No report packs have been generated.'}
              </div>
            ) : null}
          </div>
        </ChartPanel>
        <ChartPanel title="Report Pack Actions" subtitle="Prepare executive and governance outputs">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            <Button onClick={() => navigateTo('reports')}>Open Reporting Center</Button>
            <div style={{ paddingTop: theme.spacing[2], borderTop: border, fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
              {reportingCenterUnavailable || !reportingCenterState
                ? 'Reporting Center data unavailable'
                : `${reportingCenterState.summary.awaitingAttestation} awaiting attestation · ${reportingCenterState.summary.scheduledReports} scheduled`}
            </div>
          </div>
        </ChartPanel>
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('forecasts') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: theme.spacing[2] }}>
        {forecastWidgets.map((item) => (
          <ForecastCard
            key={item.label}
            title={item.label}
            currentValue={item.currentValue}
            forecastValue={item.forecastValue}
            movement={item.detail}
            confidence={item.confidence}
            tone={item.tone}
            routeKey={item.path}
            onNavigate={navigateTo}
          />
        ))}
      </section>

      <section style={{ display: 'none', gridTemplateColumns: 'minmax(320px, 0.95fr) minmax(280px, 1fr) minmax(280px, 1fr)', gap: theme.spacing[2], alignItems: 'start' }}>
        <ExecutiveHealthCard score={executiveHealthIndex} trend={enterpriseTrendLabel} inputCoverage={executiveHealthInputCoverage} onClick={() => navigateTo('dashboard')} />
        <ChartPanel title="Executive Alerts" subtitle="Counts, severity, drill-down" summary={<Badge variant="warning" size="sm">{executiveAlerts.filter((item) => item.count > 0).length} active</Badge>}>
          <ExecutiveAlertsPanel items={executiveAlerts} onNavigate={navigateTo} />
        </ChartPanel>
        <ChartPanel title="Executive Calendar" subtitle="Upcoming reviews and meetings" summary={<Badge variant="default" size="sm">{executiveCalendar.length} {executiveCalendarUnavailableSources.length > 0 ? 'recorded · partial' : 'scheduled'}</Badge>}>
          <ExecutiveCalendarPanel items={executiveCalendar} unavailableSources={executiveCalendarUnavailableSources} onNavigate={navigateTo} />
        </ChartPanel>
      </section>

      <section id="executive-dashboard-panel-intelligence" role={isExecutiveDashboard ? 'tabpanel' : undefined} aria-labelledby={isExecutiveDashboard ? 'executive-dashboard-tab-intelligence' : undefined} style={{ display: isExecutiveDashboard && showDashboardTab('intelligence') ? 'grid' : 'none', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: theme.spacing[2], alignItems: 'start' }}>
        <ChartPanel title="Executive Insights" subtitle="Dynamic platform signals" summary={<Button variant="secondary" onClick={() => navigateTo('reports')}>Open Reporting</Button>}>
          <ExecutiveInsightGrid items={executiveInsights} onNavigate={navigateTo} />
        </ChartPanel>
        <ChartPanel title="Cross-Domain Posture" subtitle="Current module posture and recorded workload" summary={<Badge variant="default" size="sm">{crossDomainLinks.length} signals</Badge>}>
          <CrossDomainIntelligencePanel items={crossDomainLinks} onNavigate={navigateTo} />
        </ChartPanel>
        <ChartPanel title="Top Risk Drivers" subtitle="Highest-priority enterprise risk signals" summary={<Button variant="secondary" onClick={() => navigateTo('risks')}>Open Risk Register</Button>}>
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {metrics.priorityRisks.slice(0, 5).map((risk) => (
              <button
                key={risk.id}
                type="button"
                onClick={() => navigateTo('risks')}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  border,
                  borderRadius: theme.borderRadius.lg,
                  background: theme.colors.surface,
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) auto',
                  alignItems: 'center',
                  gap: theme.spacing[2],
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: theme.colors.text.main, fontSize: theme.typography.sizes.sm }}>{risk.title}</strong>
                  <span style={{ display: 'block', marginTop: 3, color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{risk.category} · {risk.appetiteStatus} appetite</span>
                </span>
                <Badge variant={risk.severity === 'critical' ? 'danger' : risk.severity === 'high' ? 'warning' : 'default'} size="sm">{risk.residualScore}</Badge>
              </button>
            ))}
            {metrics.priorityRisks.length === 0 ? (
              <div style={{ padding: theme.spacing[4], textAlign: 'center', color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>No priority risk drivers are available for the current framework filter.</div>
            ) : null}
          </div>
        </ChartPanel>
      </section>

      <section style={{ display: 'none', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: theme.spacing[3] }}>
        <ChartPanel title="Vendor Exposure" subtitle="Distribution across third-party risk tiers." summary={<Badge variant="default" size="sm">{suppliersUnavailable ? 'Not assessed' : `${data.vendors.length} vendors`}</Badge>}>
          <StackedStatusBar segments={[{ label: 'Critical', value: vendorTiers.critical, color: theme.colors.semantic.danger }, { label: 'High', value: vendorTiers.high, color: theme.colors.semantic.warning }, { label: 'Medium', value: vendorTiers.medium, color: theme.colors.primary }, { label: 'Low', value: vendorTiers.low, color: theme.colors.semantic.success }]} emptyMessage={suppliersUnavailable ? 'Supplier data unavailable for tier analysis' : 'No vendor records available yet'} />
        </ChartPanel>
      </section>

      <section style={{ display: 'none', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: theme.spacing[2] }}>
        {overviewCards.slice(0, 4).map((card) => <OverviewCard key={card.title} icon={card.icon} title={card.title} metric={card.metric} trend={card.trend} tone={card.tone} cta={card.cta} onClick={() => navigateTo(card.path)} />)}
      </section>

      <section style={{ display: isExecutiveDashboard && showDashboardTab('assurance') ? 'block' : 'none' }}>
        <SectionContainer title="Continuous Assurance" subtitle="Compact widgets for recorded assurance posture without expanding the dashboard footprint.">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: theme.spacing[2] }}>
            {assuranceWidgets.map((item) => (
              <Card key={item.label} style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}>
                <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{item.label}</div>
                <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{item.value}</div>
                <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                  <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.detail}</span>
                  <Badge variant={item.tone === 'danger' ? 'danger' : item.tone === 'warning' ? 'warning' : item.tone === 'success' ? 'success' : 'default'} size="sm">{item.tone}</Badge>
                </div>
              </Card>
            ))}
          </div>
        </SectionContainer>
      </section>

      <section style={{ display: 'none' }}>
        <SectionContainer title="What Changed" subtitle="Recent movement across posture, assurance, third-party risk, and framework coverage.">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: theme.spacing[2] }}>
            {changeSignals.map((item) => <Card key={item.label} style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}><div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{item.label}</div><div style={{ marginTop: theme.spacing[2] }}><Badge variant={item.tone === 'critical' ? 'danger' : item.tone === 'warning' ? 'warning' : 'success'} size="sm">{item.delta > 0 ? `+${item.delta}` : item.delta}</Badge></div><div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.action}</div></Card>)}
          </div>
          <details style={{ marginTop: theme.spacing[4] }}>
            <summary style={{ cursor: 'pointer', fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>Information security linkage</summary>
            <div style={{ marginTop: theme.spacing[3], display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: theme.spacing[2] }}>
              {infoSecRows.map((row) => <Card key={row.label} style={{ border, background: theme.colors.surface, padding: theme.spacing[3] }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}><span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{row.label}</span><Badge variant={row.status === 'critical' ? 'danger' : row.status === 'warning' ? 'warning' : 'success'} size="sm">{row.remediation}%</Badge></div><div style={{ marginTop: theme.spacing[2], display: 'grid', gap: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Linked risks</span><strong>{row.linkedRisks}</strong></div><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Control gaps</span><strong>{row.controlGaps}</strong></div><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Evidence gaps</span><strong>{row.evidenceGaps}</strong></div></div></Card>)}
            </div>
          </details>
        </SectionContainer>
      </section>
    </div>
  );
}
