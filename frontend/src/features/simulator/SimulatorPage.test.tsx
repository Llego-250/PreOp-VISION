import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSimulatorStore } from '@/stores/simulatorStore';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { PROCEDURE_STEPS } from './procedureConfig';
import { SimulatorPage } from './SimulatorPage';

describe('SimulatorPage (SRS v2.1 Open Appendectomy)', () => {
  beforeEach(() => {
    useSimulatorStore.getState().resetSession();
  });

  it('assessed run: the assist button performs steps but earns no credit, and the run saves', async () => {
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

    // The step button is an assist: every step it performs is recorded and earns no credit
    for (const step of PROCEDURE_STEPS) {
      await user.click(
        screen.getByRole('button', { name: `Assist: ${step.actionLabel} (no credit)` }),
      );
    }
    expect(screen.getByText('Procedure Steps (8/8)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Finish & Debrief/i }));
    expect(
      await screen.findByRole('heading', { name: /Scenario Review & Formative Score/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Assisted steps: 8 of 8 (no credit)')).toBeInTheDocument();
    expect(screen.getByTestId('overall-score')).toHaveTextContent('0');
    expect(screen.getByText('Dexterity (10%)').nextSibling).toHaveTextContent('Not measured');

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

  it('guided demo: steps are shown for free, nothing is scored or saved', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    await user.click(await screen.findByRole('radio', { name: /Guided demo/i }));
    await user.click(screen.getByRole('button', { name: /Begin Simulated Procedure/i }));
    await user.click(
      screen.getByRole('button', { name: `Show me: ${PROCEDURE_STEPS[0]!.actionLabel}` }),
    );
    await user.click(screen.getByRole('button', { name: /Finish & Debrief/i }));

    expect(await screen.findByText(/Guided demo — not scored/i)).toBeInTheDocument();
    expect(screen.queryByTestId('overall-score')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Training Run/i })).not.toBeInTheDocument();
  });

  it('keyboard targets run through the same safety rules as pointer cuts', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });
    await user.click(await screen.findByRole('button', { name: /Begin Simulated Procedure/i }));

    const targets = screen.getByRole('group', { name: /Operate on a structure/i });
    // Scalpel is the starting tool: incise all 5 wall layers, one deliberate cut each.
    for (let i = 0; i < 5; i += 1) {
      await user.click(within(targets).getByRole('button', { name: /^Abdominal wall/ }));
    }
    expect(screen.getByText('Procedure Steps (2/8)')).toBeInTheDocument();

    // Cutting the artery before tying it is a critical error with an active bleed.
    await user.click(within(targets).getByRole('button', { name: 'Appendicular artery' }));
    expect(screen.getAllByText(/Appendicular artery divided before ligation/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Simulator status')).toHaveTextContent(/Active haemorrhage/i);

    // Clamping it stops the bleed.
    await user.keyboard('4');
    await user.click(within(targets).getByRole('button', { name: 'Appendicular artery' }));
    expect(screen.getByLabelText('Simulator status')).not.toHaveTextContent(/Active haemorrhage/i);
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

  it('toggles Full OR view and Expand Room workspace controls', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    await user.click(await screen.findByRole('button', { name: /Begin Simulated Procedure/i }));

    // Toggle Full OR camera view
    const fullOrBtn = screen.getByRole('button', { name: /Full OR/i });
    expect(fullOrBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(fullOrBtn);
    const woundViewBtn = screen.getByRole('button', { name: /Wound View/i });
    expect(woundViewBtn).toHaveAttribute('aria-pressed', 'true');

    // Expand Room enlarges viewport, shows floating step pill, and adds Next Step flow button on bottom bar
    const expandBtn = screen.getByRole('button', { name: /Expand Room/i });
    await user.click(expandBtn);
    expect(screen.getByRole('button', { name: /Collapse Room/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getAllByText(/Step 1\/8:/i).length).toBeGreaterThanOrEqual(2);

    // Advance seamlessly using the expanded bottom Next step button
    const nextStepBtn = screen.getByRole('button', { name: /Next step: Skin incision/i });
    await user.click(nextStepBtn);
    expect(screen.getByRole('button', { name: /Next step: Wall layers/i })).toBeInTheDocument();
    expect(screen.getByText(/Up next: 3\. Retract/i)).toBeInTheDocument();

    // Collapse back to 3-column workspace
    await user.click(screen.getByRole('button', { name: /Collapse Room/i }));
    expect(screen.getByRole('button', { name: /Expand Room/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
