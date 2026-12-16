import { beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSimulatorStore } from '@/stores/simulatorStore';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { PROCEDURE_STEPS } from './procedureConfig';
import { SimulatorPage } from './SimulatorPage';

describe('SimulatorPage (SRS v2.1 Open Appendectomy)', () => {
  beforeEach(() => {
    useSimulatorStore.getState().resetSession();
  });

  it('walks through briefing, all 8 procedure steps, 3-part honest debrief, and run save', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    // 1. Pre-op briefing with mandatory educational disclaimer (never survival %)
    expect(
      await screen.findByRole('heading', { name: /Open Appendectomy/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/generic anatomical model/i)).toBeInTheDocument();

    // Start procedure
    await user.click(screen.getByRole('button', { name: /Begin Simulated Procedure/i }));
    expect(screen.getByText(/SIMULATED PATIENT/i)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/STABLE/i);

    // Switch instrument via tray button
    await user.click(screen.getByRole('button', { name: /\[4\]\s*Clamp/i }));
    expect(screen.getByRole('button', { name: /\[4\]\s*Clamp/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Step through all 8 canonical open-appendectomy steps
    for (const step of PROCEDURE_STEPS) {
      await user.click(screen.getByRole('button', { name: step.actionLabel }));
    }
    expect(screen.getByText('Procedure Steps (8/8)')).toBeInTheDocument();

    // Open Post-op 3-Part Debrief
    await user.click(screen.getByRole('button', { name: /Finish & Debrief/i }));
    expect(
      await screen.findByRole('heading', { name: /Scenario Review & Formative Score/i }),
    ).toBeInTheDocument();

    // Verify honest 3-part debrief structure (NO survival probability claims!)
    expect(screen.getByText(/1\. Simulated Patient Status/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Your Formative Performance Score/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. What Happens in Real Practice/i)).toBeInTheDocument();
    expect(screen.getByText(/WSES Jerusalem Guidelines 2020/i)).toBeInTheDocument();
    expect(screen.queryByText(/survival chance|probability of cure/i)).not.toBeInTheDocument();

    // Save training run to backend/MSW API
    await user.click(screen.getByRole('button', { name: /Save Training Run/i }));
    expect(
      await screen.findByRole('button', { name: /Saved to Training History/i }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('flags skipped prophylactic antibiotic in briefing and debrief', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    const abxCheckbox = await screen.findByRole('checkbox');
    await user.click(abxCheckbox); // uncheck antibiotic
    await user.click(screen.getByRole('button', { name: /Begin Simulated Procedure/i }));
    await user.click(screen.getByRole('button', { name: /Finish & Debrief/i }));

    expect(
      await screen.findByText(/Pre-operative prophylactic antibiotic skipped/i),
    ).toBeInTheDocument();
  });
});
