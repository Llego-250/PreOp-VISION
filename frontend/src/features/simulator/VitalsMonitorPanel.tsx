import { Activity, Droplets, HeartPulse } from 'lucide-react';
import { Card, Notice } from '@/components/ui';
import { useSimulatorStore } from '@/stores/simulatorStore';
import type { PatientStatus } from './procedureConfig';
import styles from './Simulator.module.css';

const STATUS_META: Record<PatientStatus, { label: string; tone: string }> = {
  stable: { label: 'STABLE · ATLS Class I', tone: styles.statusStable ?? '' },
  compensating: { label: 'COMPENSATING · ATLS Class II', tone: styles.statusCompensating ?? '' },
  shock: { label: 'HAEMORRHAGIC SHOCK · Class III', tone: styles.statusShock ?? '' },
  critical: { label: 'CRITICAL · ATLS Class IV', tone: styles.statusCritical ?? '' },
};

function Sparkline({
  values,
  min,
  max,
  color,
  label,
}: {
  values: number[];
  min: number;
  max: number;
  color: string;
  label: string;
}) {
  const width = 120;
  const height = 24;
  const pts =
    values.length < 2
      ? `0,${height / 2} ${width},${height / 2}`
      : values
          .map((v, i) => {
            const x = (i / (values.length - 1)) * width;
            const norm = Math.max(0, Math.min(1, (v - min) / Math.max(1, max - min)));
            const y = height - norm * (height - 4) - 2;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={styles.sparkline}
      aria-label={label}
      role="img"
    >
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Bedside-monitor panel styled with PreOp Vision's deep-maroon emphasis card (--pv-dark)
 * inside a standard raised neumorphic sidebar card.
 */
export function VitalsMonitorPanel() {
  const vitals = useSimulatorStore((s) => s.vitals);
  const sparkline = useSimulatorStore((s) => s.sparkline);
  const eventLog = useSimulatorStore((s) => s.eventLog);
  const elapsedSec = useSimulatorStore((s) => s.elapsedSec);

  const meta = STATUS_META[vitals.status];

  return (
    <Card
      as="aside"
      variant="raised"
      padding="md"
      className={styles.monitorArea}
      aria-label="Simulated patient vitals monitor"
    >
      <Card variant="dark" padding="md" className={styles.monitorDarkCard}>
        <div className={styles.monitorHeader}>
          <div className={styles.monitorTitleRow}>
            <HeartPulse size={15} aria-hidden="true" />
            <span>SIMULATED PATIENT</span>
          </div>
          <span className={styles.clock}>{formatClock(elapsedSec)}</span>
        </div>

        <div className={`${styles.statusChip} ${meta.tone}`} role="status">
          {meta.label}
        </div>

        <div className={styles.vitalsGrid}>
          <div className={styles.vitalCell}>
            <div className={styles.vitalHead}>
              <span>HR</span>
              <span>bpm</span>
            </div>
            <div className={styles.vitalValue} style={{ color: '#6ee7b7' }}>
              {vitals.hr}
            </div>
            <Sparkline
              values={sparkline.map((p) => p.hr)}
              min={60}
              max={165}
              color="#6ee7b7"
              label="Heart rate trend"
            />
          </div>

          <div className={styles.vitalCell}>
            <div className={styles.vitalHead}>
              <span>NIBP</span>
              <span>mmHg</span>
            </div>
            <div className={styles.vitalValue} style={{ color: '#fda4af' }}>
              {vitals.sbp}/{vitals.dbp}
            </div>
            <div className={styles.vitalSub}>MAP {vitals.map} mmHg</div>
            <Sparkline
              values={sparkline.map((p) => p.sbp)}
              min={55}
              max={135}
              color="#fda4af"
              label="Systolic blood pressure trend"
            />
          </div>

          <div className={styles.vitalCell}>
            <div className={styles.vitalHead}>
              <span>SpO₂</span>
              <span>%</span>
            </div>
            <div className={styles.vitalValue} style={{ color: '#93c5fd' }}>
              {vitals.spo2}%
            </div>
            <div className={styles.vitalSub}>Not an early bleed marker</div>
          </div>

          <div className={styles.vitalCell}>
            <div className={styles.vitalHead}>
              <span>Est. Blood Loss</span>
              <Droplets size={12} aria-hidden="true" />
            </div>
            <div
              className={styles.vitalValue}
              style={{ color: vitals.bloodLossPct >= 15 ? '#fde68a' : '#ffffff' }}
            >
              {vitals.bloodLossMl} mL
            </div>
            <div className={styles.vitalSub}>
              {vitals.bloodLossPct}% of 5 L
              {vitals.totalBleedRateMlPerMin > 0
                ? ` · +${vitals.totalBleedRateMlPerMin} mL/min`
                : ''}
            </div>
          </div>
        </div>
      </Card>

      {vitals.activeBleeds.length > 0 && (
        <Notice tone="warn">
          <strong>Active bleeding ({vitals.totalBleedRateMlPerMin} mL/min):</strong>
          <ul className={styles.bleedList}>
            {vitals.activeBleeds.map((b) => (
              <li key={b.id}>
                {b.label} {b.gauzeDamped ? '(gauze damped)' : ''}
              </li>
            ))}
          </ul>
          <span>Select Kelly Clamp (4) or Ligature (6) to stop; Gauze (8) halves oozing.</span>
        </Notice>
      )}

      <div className={styles.eventLogWrap}>
        <div className={styles.sectionSubhead}>
          <Activity size={14} aria-hidden="true" />
          <span>Intraoperative Event Log</span>
        </div>
        <Card variant="inset" padding="sm">
          <ol className={styles.eventList}>
            {eventLog.length === 0 ? (
              <li className={styles.eventEmpty}>Waiting for first incision…</li>
            ) : (
              eventLog.map((item) => (
                <li key={item.id} className={styles[`log_${item.kind}`]}>
                  <span className={styles.logTime}>{formatClock(item.timestampSec)}</span>
                  <span>{item.message}</span>
                </li>
              ))
            )}
          </ol>
        </Card>
      </div>
    </Card>
  );
}
