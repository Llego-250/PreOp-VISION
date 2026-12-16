import { useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  Activity,
  AlertCircle,
  Award,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  MousePointer,
  Plus,
  Trash2,
} from 'lucide-react';
import type { SimulationRun } from '@/api/schemas';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Eyebrow,
  Notice,
  PageTitle,
  ProgressBar,
  Skeleton,
  StaticChip,
} from '@/components/ui';
import {
  CASE_SEVERITY_INFO,
  DEFAULT_REFERENCE_BENCHMARK,
  EDUCATIONAL_DISCLAIMER,
  type CaseSeverity,
  type ScenarioOutcome,
} from './procedureConfig';
import type { ReferenceBenchmark } from './scoringEngine';
import styles from './Simulator.module.css';

type SeverityFilter = 'all' | CaseSeverity;

const OUTCOME_META: Record<ScenarioOutcome, { label: string; className: string }> = {
  uncomplicated_completion: {
    label: 'Uncomplicated completion',
    className: styles.outcomeGood ?? '',
  },
  complication_flag: {
    label: 'Complication flag',
    className: styles.outcomeWarn ?? '',
  },
  critical_event: {
    label: 'Critical event',
    className: styles.outcomeBad ?? '',
  },
};

function formatDuration(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function formatRunDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function readNum(obj: Record<string, unknown>, key: string): number | null {
  const val = obj[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function readString(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === 'string' && val.trim() ? val : null;
}

export function SimulationOverview({
  runs,
  isLoading,
  isError,
  onRetryLoad,
  benchmark = DEFAULT_REFERENCE_BENCHMARK,
  deletingId,
  onDeleteRun,
  onNewSimulation,
}: {
  runs: SimulationRun[];
  isLoading: boolean;
  isError: boolean;
  onRetryLoad: () => void;
  benchmark?: ReferenceBenchmark;
  deletingId: string | null;
  onDeleteRun: (runId: string) => void;
  onNewSimulation: () => void;
}) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (runs.length === 0) {
      return {
        total: 0,
        bestScore: null as number | null,
        avgScore: null as number | null,
        avgEbl: null as number | null,
        avgDurationSec: null as number | null,
        bySeverity: { uncomplicated: 0, gangrenous: 0, perforated: 0 },
      };
    }
    let best = -1;
    let sumScore = 0;
    let sumEbl = 0;
    let sumDuration = 0;
    const bySeverity: Record<CaseSeverity, number> = {
      uncomplicated: 0,
      gangrenous: 0,
      perforated: 0,
    };
    for (const r of runs) {
      if (r.overallScore > best) best = r.overallScore;
      sumScore += r.overallScore;
      sumEbl += r.estimatedBloodLossMl;
      sumDuration += r.durationSeconds;
      bySeverity[r.caseSeverity] += 1;
    }
    return {
      total: runs.length,
      bestScore: best,
      avgScore: Math.round(sumScore / runs.length),
      avgEbl: Math.round(sumEbl / runs.length),
      avgDurationSec: Math.round(sumDuration / runs.length),
      bySeverity,
    };
  }, [runs]);

  const filteredRuns = useMemo(
    () => (severityFilter === 'all' ? runs : runs.filter((r) => r.caseSeverity === severityFilter)),
    [runs, severityFilter],
  );

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className={styles.overviewPage} aria-labelledby="sim-overview-title">
      <div className={styles.overviewHeader}>
        <div>
          <Eyebrow>PreOp Vision · Surgical Training Overview</Eyebrow>
          <PageTitle
            as="h1"
            id="sim-overview-title"
            light="Simulation"
            strong="Overview"
            lead="Review all saved Open Appendectomy training runs, track your scores against the reference benchmark, or launch a new scenario."
          />
        </div>
        <div className={styles.overviewHeaderActions}>
          <Button variant="primary" iconLeft={<Plus size={16} />} onClick={onNewSimulation}>
            New Simulation
          </Button>
        </div>
      </div>

      {/* Summary KPI strip */}
      <div className={styles.overviewKpiGrid} role="region" aria-label="Simulation summary metrics">
        <Card variant="raised" padding="md" className={styles.overviewKpiCard}>
          <div className={styles.overviewKpiLabel}>
            <Activity size={14} aria-hidden="true" />
            <span>Simulations Made</span>
          </div>
          <strong className={styles.overviewKpiValue}>{summary.total}</strong>
          <span className={styles.overviewKpiHint}>Saved assessed runs</span>
        </Card>

        <Card variant="raised" padding="md" className={styles.overviewKpiCard}>
          <div className={styles.overviewKpiLabel}>
            <Award size={14} aria-hidden="true" />
            <span>Best Score</span>
          </div>
          <strong className={styles.overviewKpiValue}>
            {summary.bestScore !== null ? `${summary.bestScore}/100` : '—'}
          </strong>
          <span className={styles.overviewKpiHint}>Ref. benchmark: {benchmark.overallScore}/100</span>
        </Card>

        <Card variant="raised" padding="md" className={styles.overviewKpiCard}>
          <div className={styles.overviewKpiLabel}>
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>Average Score</span>
          </div>
          <strong className={styles.overviewKpiValue}>
            {summary.avgScore !== null ? `${summary.avgScore}/100` : '—'}
          </strong>
          <span className={styles.overviewKpiHint}>Formative training score</span>
        </Card>

        <Card variant="raised" padding="md" className={styles.overviewKpiCard}>
          <div className={styles.overviewKpiLabel}>
            <Droplets size={14} aria-hidden="true" />
            <span>Avg EBL &amp; Time</span>
          </div>
          <strong className={styles.overviewKpiValue}>
            {summary.avgEbl !== null && summary.avgDurationSec !== null
              ? `${summary.avgEbl} mL · ${formatDuration(summary.avgDurationSec)}`
              : '—'}
          </strong>
          <span className={styles.overviewKpiHint}>
            Ref. ≤{benchmark.maxBloodLossMl} mL · {formatDuration(benchmark.durationSeconds)}
          </span>
        </Card>
      </div>

      {/* Filter bar */}
      {runs.length > 0 && (
        <div className={styles.overviewToolbar}>
          <div className={styles.overviewFilters} role="group" aria-label="Filter simulations by case severity">
            <Chip
              size="sm"
              pill
              active={severityFilter === 'all'}
              onClick={() => setSeverityFilter('all')}
            >
              All ({summary.total})
            </Chip>
            {(['uncomplicated', 'gangrenous', 'perforated'] as CaseSeverity[]).map((sev) => (
              <Chip
                key={sev}
                size="sm"
                pill
                active={severityFilter === sev}
                onClick={() => setSeverityFilter(sev)}
              >
                {CASE_SEVERITY_INFO[sev].label} ({summary.bySeverity[sev]})
              </Chip>
            ))}
          </div>
        </div>
      )}

      {/* Runs list / states */}
      {isLoading ? (
        <div className={styles.overviewList} aria-label="Loading saved simulations">
          {[0, 1, 2].map((i) => (
            <Card key={i} variant="raised" padding="md">
              <Skeleton width="35%" height={18} />
              <div style={{ marginTop: 10 }}>
                <Skeleton width="70%" height={14} />
              </div>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card variant="raised" padding="lg">
          <ErrorState title="Could not load your simulation history." onRetry={onRetryLoad} />
        </Card>
      ) : runs.length === 0 ? (
        <Card variant="raised" padding="lg">
          <EmptyState
            icon={<Activity size={24} />}
            title="No saved simulations yet"
            action={
              <Button variant="primary" iconLeft={<Plus size={16} />} onClick={onNewSimulation}>
                New Simulation
              </Button>
            }
          >
            Complete an assessed Open Appendectomy run and click <strong>Save Training Run</strong>{' '}
            in the post-op debrief to review your full run history and score breakdown here.
          </EmptyState>
        </Card>
      ) : filteredRuns.length === 0 ? (
        <Card variant="raised" padding="lg">
          <EmptyState
            title={`No ${CASE_SEVERITY_INFO[severityFilter as CaseSeverity].label.toLowerCase()} runs saved`}
            action={
              <Button size="sm" variant="secondary" onClick={() => setSeverityFilter('all')}>
                Show all simulations
              </Button>
            }
          >
            Try another severity filter or start a new simulation with this case severity.
          </EmptyState>
        </Card>
      ) : (
        <ul className={styles.overviewList} aria-label="Saved simulations">
          {filteredRuns.map((run) => {
            const expanded = Boolean(expandedIds[run.id]);
            const outcome = OUTCOME_META[run.scenarioOutcome];
            const severityInfo = CASE_SEVERITY_INFO[run.caseSeverity];
            const hr = readNum(run.vitalsSummary, 'hr');
            const sbp = readNum(run.vitalsSummary, 'sbp');
            const dbp = readNum(run.vitalsSummary, 'dbp');
            const spo2 = readNum(run.vitalsSummary, 'spo2');
            const confirmingDelete = confirmDeleteId === run.id;

            return (
              <li key={run.id}>
                <Card variant="raised" padding="md" className={styles.runCard}>
                  <div className={styles.runCardTop}>
                    <div className={styles.runCardTitleGroup}>
                      <div className={styles.runCardHeadingRow}>
                        <h2 className={styles.runCardTitle}>Open Appendectomy</h2>
                        <Badge tone="brand">{severityInfo.badge}</Badge>
                        <span className={clsx(styles.runOutcomePill, outcome.className)}>
                          {run.scenarioOutcome === 'uncomplicated_completion' ? (
                            <CheckCircle2 size={12} aria-hidden="true" />
                          ) : (
                            <AlertCircle size={12} aria-hidden="true" />
                          )}
                          <span>{outcome.label}</span>
                        </span>
                      </div>
                      <span className={styles.runDate}>{formatRunDate(run.createdAt)}</span>
                    </div>

                    <div className={styles.runScorePill} aria-label={`Score ${run.overallScore} out of 100`}>
                      <span className={styles.runScoreVal}>{run.overallScore}</span>
                      <span className={styles.runScoreMax}>/ 100</span>
                    </div>
                  </div>

                  <div className={styles.runMetaRow}>
                    <StaticChip size="sm" pill>
                      {run.completedSteps}/{run.totalSteps} steps
                    </StaticChip>
                    <StaticChip size="sm" pill icon={<Droplets size={12} />}>
                      {run.estimatedBloodLossMl} mL EBL · Class {run.peakAtlsClass}
                    </StaticChip>
                    <StaticChip size="sm" pill icon={<Clock size={12} />}>
                      {formatDuration(run.durationSeconds)}
                    </StaticChip>
                    <StaticChip
                      size="sm"
                      pill
                      icon={
                        run.inputMode === 'webcam' ? (
                          <Camera size={12} />
                        ) : (
                          <MousePointer size={12} />
                        )
                      }
                    >
                      {run.inputMode === 'webcam' ? 'Webcam' : 'Mouse'}
                    </StaticChip>
                    {run.assistedSteps > 0 && (
                      <StaticChip size="sm" pill>
                        Assisted: {run.assistedSteps}
                      </StaticChip>
                    )}
                    <StaticChip size="sm" pill>
                      {run.antibioticGiven ? 'Antibiotic given' : 'Antibiotic skipped'}
                    </StaticChip>
                    <StaticChip size="sm" pill>
                      {run.criticalErrors.length === 0
                        ? '0 errors'
                        : `${run.criticalErrors.length} error${run.criticalErrors.length === 1 ? '' : 's'}`}
                    </StaticChip>
                  </div>

                  {expanded && (
                    <Card variant="inset" padding="md" className={styles.runBreakdown}>
                      <div className={styles.subscoreGrid}>
                        {(
                          [
                            ['Safety (35%)', run.subscores.safety],
                            ['Procedure (25%)', run.subscores.procedure],
                            ['Efficiency (15%)', run.subscores.efficiency],
                            ['Dexterity (10%)', run.subscores.dexterity],
                            ['Outcome (15%)', run.subscores.outcome],
                          ] as const
                        ).map(([label, value]) => (
                          <div key={label} className={styles.subscoreItem}>
                            <div className={styles.subscoreRow}>
                              <span>{label}</span>
                              <strong>{value === null ? 'Not measured' : `${value}/100`}</strong>
                            </div>
                            <ProgressBar value={value ?? 0} label={label} thin />
                          </div>
                        ))}
                      </div>

                      {hr !== null && sbp !== null && dbp !== null && (
                        <div className={styles.runVitalsLine}>
                          <strong>Final simulated vitals:</strong> HR {hr} bpm · BP {sbp}/{dbp} mmHg
                          {spo2 !== null ? ` · SpO₂ ${spo2}%` : ''} · Status:{' '}
                          {run.finalSimulatedStatus}
                        </div>
                      )}

                      {run.criticalErrors.length > 0 ? (
                        <div className={styles.errorListBox}>
                          <h4>Recorded Errors &amp; Warnings ({run.criticalErrors.length})</h4>
                          <ul>
                            {run.criticalErrors.map((err, idx) => {
                              const title = readString(err, 'title') ?? 'Recorded safety warning';
                              const why = readString(err, 'whyItMatters') ?? readString(err, 'why_it_matters');
                              const ts = readNum(err, 'timestampSec') ?? readNum(err, 'timestamp_sec');
                              return (
                                <li key={`${run.id}-err-${idx}`}>
                                  <strong>
                                    {ts !== null ? `[${ts}s] ` : ''}
                                    {title}
                                  </strong>
                                  {why && <p>{why}</p>}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ) : (
                        <p className={styles.cleanErrors}>
                          No critical surgical errors recorded in this run.
                        </p>
                      )}
                    </Card>
                  )}

                  <div className={styles.runCardFooter}>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-expanded={expanded}
                      iconLeft={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      onClick={() => toggleExpanded(run.id)}
                    >
                      {expanded ? 'Hide breakdown' : 'View breakdown'}
                    </Button>

                    <div className={styles.runDeleteGroup}>
                      {confirmingDelete ? (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={deletingId === run.id}
                            onClick={() => {
                              onDeleteRun(run.id);
                              setConfirmDeleteId(null);
                            }}
                          >
                            {deletingId === run.id ? 'Deleting…' : 'Confirm delete'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          iconLeft={<Trash2 size={14} />}
                          aria-label={`Delete simulation from ${formatRunDate(run.createdAt)}`}
                          onClick={() => setConfirmDeleteId(run.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Notice tone="shield" inset>
        {EDUCATIONAL_DISCLAIMER}
      </Notice>
    </section>
  );
}
