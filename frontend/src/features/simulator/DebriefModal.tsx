import { AlertCircle, ArrowLeft, BookOpen, CheckCircle2, RotateCcw, Save } from 'lucide-react';
import { Button, Card, Eyebrow, Notice, PageTitle, ProgressBar, StaticChip } from '@/components/ui';
import { useSimulatorStore } from '@/stores/simulatorStore';
import {
  DEFAULT_REFERENCE_BENCHMARK,
  EDUCATIONAL_DISCLAIMER,
  PROCEDURE_STEPS,
  WSES_2020_CONTEXT,
  type ScenarioOutcome,
} from './procedureConfig';
import type { ReferenceBenchmark } from './scoringEngine';
import styles from './Simulator.module.css';

const OUTCOME_BADGES: Record<ScenarioOutcome, { label: string; className: string }> = {
  uncomplicated_completion: {
    label: 'Uncomplicated Scenario Completion',
    className: styles.outcomeGood ?? '',
  },
  complication_flag: {
    label: 'Complication Flag Raised in Scenario',
    className: styles.outcomeWarn ?? '',
  },
  critical_event: {
    label: 'Critical Event Occurred in Scenario',
    className: styles.outcomeBad ?? '',
  },
};

/**
 * 3-Part Honest Post-Op Debrief (SRS v2.1 SIM-006), styled with PreOp Vision's
 * warm neumorphic surface, PageTitle, ProgressBar, Notice, and StaticChip components.
 */
export function DebriefModal({
  benchmark = DEFAULT_REFERENCE_BENCHMARK,
  saving,
  saveError,
  onSaveRun,
  onRetry,
  onBackToOverview,
}: {
  benchmark?: ReferenceBenchmark;
  saving: boolean;
  saveError: string | null;
  onSaveRun: () => void;
  onRetry: () => void;
  onBackToOverview?: () => void;
}) {
  const debrief = useSimulatorStore((s) => s.debrief);
  const mode = useSimulatorStore((s) => s.mode);
  const vitals = useSimulatorStore((s) => s.vitals);
  const errors = useSimulatorStore((s) => s.errors);
  const motion = useSimulatorStore((s) => s.motion);
  const completedSteps = useSimulatorStore((s) => s.completedStepIds.length);
  const elapsedSec = useSimulatorStore((s) => s.elapsedSec);
  const caseSeverity = useSimulatorStore((s) => s.caseSeverity);
  const runSaved = useSimulatorStore((s) => s.runSaved);

  if (!debrief) return null;
  const isGuided = mode === 'guided';
  const badge = OUTCOME_BADGES[debrief.scenarioOutcome];

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="debrief-heading"
    >
      <div className={styles.modalCard}>
        <div className={styles.debriefHeader}>
          <div>
            <Eyebrow>Post-operation debrief · Open appendectomy</Eyebrow>
            <PageTitle
              as="h2"
              id="debrief-heading"
              light="Scenario Review &"
              strong="Formative Score"
            />
          </div>
          {isGuided ? (
            <div className={styles.scoreCard}>
              <span className={styles.scoreDenom}>Guided demo — not scored</span>
            </div>
          ) : (
            <div className={styles.scoreCard}>
              <span className={styles.scoreNumber} data-testid="overall-score">
                {debrief.overallScore}
              </span>
              <span className={styles.scoreDenom}>/ 100</span>
            </div>
          )}
        </div>

        {/* PART 1: Simulated Patient Status (categorical, NOT a survival %) */}
        <Card variant="inset" padding="md" className={styles.debriefSection}>
          <h3>1. Simulated Patient Status (Scenario Result)</h3>
          <div className={`${styles.outcomeBanner} ${badge.className}`}>
            {debrief.scenarioOutcome === 'uncomplicated_completion' ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <AlertCircle size={18} aria-hidden="true" />
            )}
            <div>
              <strong>{badge.label}</strong>
              <p>{debrief.outcomeSummary}</p>
            </div>
          </div>

          <div className={styles.debriefKpis}>
            <Card variant="raised" padding="sm" className={styles.kpiBox}>
              <span>Final HR / BP</span>
              <strong>
                {vitals.hr} bpm · {vitals.sbp}/{vitals.dbp} mmHg
              </strong>
            </Card>
            <Card variant="raised" padding="sm" className={styles.kpiBox}>
              <span>Simulated Peak EBL</span>
              <strong>
                {vitals.bloodLossMl} mL ({vitals.bloodLossPct}%) · Class {vitals.peakAtlsClass}
              </strong>
            </Card>
            <Card variant="raised" padding="sm" className={styles.kpiBox}>
              <span>Steps Completed</span>
              <strong>
                {completedSteps} / {PROCEDURE_STEPS.length} ({Math.round(elapsedSec)} s)
              </strong>
            </Card>
          </div>

          {debrief.complicationFlags.length > 0 && (
            <ul className={styles.flagList}>
              {debrief.complicationFlags.map((flag) => (
                <li key={flag}>{flag}</li>
              ))}
            </ul>
          )}
        </Card>

        {/* PART 2: Formative Training Score (Heidelberg 5 Domains + Benchmark + Errors) */}
        <Card variant="inset" padding="md" className={styles.debriefSection}>
          <h3>2. Your Formative Performance Score</h3>
          <p className={styles.subNote}>
            Benchmarked against: <strong>{benchmark.source}</strong> (Ref. score{' '}
            {benchmark.overallScore}/100, {benchmark.durationSeconds} s, ≤{benchmark.maxBloodLossMl}{' '}
            mL EBL). Motion metrics are formative only.
          </p>

          <div className={styles.subscoreGrid}>
            {(
              [
                ['Safety (35%)', debrief.subscores.safety],
                ['Procedure (25%)', debrief.subscores.procedure],
                ['Efficiency (15%)', debrief.subscores.efficiency],
                ['Dexterity (10%)', debrief.subscores.dexterity],
                ['Outcome (15%)', debrief.subscores.outcome],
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

          {!isGuided && debrief.assistedSteps > 0 && (
            <p className={styles.subNote}>
              Assisted steps: {debrief.assistedSteps} of {PROCEDURE_STEPS.length} (no credit)
            </p>
          )}

          <div className={styles.motionRow}>
            <StaticChip size="sm" pill>
              Path: {motion.pathLengthM} m
            </StaticChip>
            <StaticChip size="sm" pill>
              Movements: {motion.movementCount}
            </StaticChip>
            <StaticChip size="sm" pill>
              Idle: {motion.idleSeconds} s
            </StaticChip>
            <StaticChip size="sm" pill>
              Tool switches: {motion.toolSwitches}
            </StaticChip>
          </div>

          {errors.length > 0 ? (
            <div className={styles.errorListBox}>
              <h4>Errors &amp; Warnings Detected ({errors.length})</h4>
              <ul>
                {errors.map((err) => (
                  <li key={err.id}>
                    <strong>
                      [{err.timestampSec}s · {err.severity.toUpperCase()}] {err.title} (-
                      {err.penaltyPoints} pts)
                    </strong>
                    <p>{err.whyItMatters}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className={styles.cleanErrors}>No critical surgical errors recorded in this run.</p>
          )}
        </Card>

        {/* PART 3: Separated Real-World Clinical Context (WSES 2020) */}
        <Card variant="inset" padding="md" className={styles.debriefSection}>
          <div className={styles.evidenceHeader}>
            <BookOpen size={16} aria-hidden="true" />
            <h3>3. What Happens in Real Practice (Published Population Context)</h3>
          </div>
          <p className={styles.subNote}>{WSES_2020_CONTEXT.separationNotice}</p>
          <ul className={styles.evidenceList}>
            <li>
              <strong>Overall complication rate:</strong> ~
              {WSES_2020_CONTEXT.overallOpenComplicationPct}% for open appendectomy vs ~
              {WSES_2020_CONTEXT.overallLaparoscopicComplicationPct}% laparoscopic.
            </li>
            <li>
              <strong>Published mortality for this case severity ({caseSeverity}):</strong>{' '}
              {WSES_2020_CONTEXT.mortalityBySeverity[caseSeverity]}.
            </li>
            <li>
              <strong>Appendiceal stump closure:</strong> {WSES_2020_CONTEXT.stumpLeakRate}.
            </li>
            <li>
              <strong>Prophylactic antibiotics:</strong> {WSES_2020_CONTEXT.antibioticGuidance}
            </li>
          </ul>
          <small className={styles.citation}>Source: {WSES_2020_CONTEXT.citation}</small>
        </Card>

        <Notice tone="shield" inset>
          {EDUCATIONAL_DISCLAIMER}
        </Notice>

        {saveError && <p className={styles.saveError}>{saveError}</p>}

        <div className={styles.modalActions}>
          {onBackToOverview && (
            <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={onBackToOverview}>
              All Simulations
            </Button>
          )}
          {!isGuided && (
            <Button
              variant="primary"
              iconLeft={<Save size={16} />}
              disabled={saving || runSaved}
              onClick={onSaveRun}
            >
              {runSaved ? 'Saved to Training History' : saving ? 'Saving…' : 'Save Training Run'}
            </Button>
          )}
          <Button variant="secondary" iconLeft={<RotateCcw size={16} />} onClick={onRetry}>
            Start New Scenario
          </Button>
        </div>
      </div>
    </div>
  );
}
