import { beforeEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSimulatorStore } from '@/stores/simulatorStore';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { PROCEDURE_STEPS } from './procedureConfig';
import { SimulatorPage } from './SimulatorPage';

describe('SimulatorPage (SRS v2.1 Open Appendectomy)', () => {
  beforeEach(() => {
    useSimulatorStore.getState().setBriefingOptions({
      mode: 'assessed',
      caseSeverity: 'uncomplicated',
      inputMode: 'mouse',
      antibioticGiven: true,
    });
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

  it('navigates Back from active simulation to overview and starts a New Simulation', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    await user.click(await screen.findByRole('button', { name: /Begin Simulated Procedure/i }));
    await user.click(screen.getByRole('button', { name: /Back to simulation overview/i }));

    expect(
      await screen.findByRole('heading', { name: /Simulation\s*Overview/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Simulations Made/i)).toBeInTheDocument();

    // Launch a fresh simulation from the overview New Simulation button
    await user.click(screen.getAllByRole('button', { name: /New Simulation/i })[0]!);
    expect(
      await screen.findByRole('heading', { name: /Open\s*Appendectomy/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Begin Simulated Procedure/i })).toBeInTheDocument();
  });

  it('shows saved simulations in overview with expandable breakdown and delete', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    // Complete a quick run, finish, and save it
    await user.click(await screen.findByRole('button', { name: /Begin Simulated Procedure/i }));
    await user.click(screen.getByRole('button', { name: /Finish & Debrief/i }));
    await user.click(await screen.findByRole('button', { name: /Save Training Run/i }));
    expect(
      await screen.findByRole('button', { name: /Saved to Training History/i }),
    ).toBeInTheDocument();

    // Go to Simulation Overview from debrief
    await user.click(screen.getByRole('button', { name: /All Simulations/i }));
    expect(
      await screen.findByRole('heading', { name: /Simulation\s*Overview/i }),
    ).toBeInTheDocument();

    // Saved run is listed and its subscore breakdown can be expanded
    const list = await screen.findByRole('list', { name: /Saved simulations/i });
    const itemsBefore = within(list).getAllByRole('listitem');
    expect(itemsBefore.length).toBeGreaterThanOrEqual(1);

    const firstItem = itemsBefore[0]!;
    await user.click(within(firstItem).getByRole('button', { name: /View breakdown/i }));
    expect(within(firstItem).getByText(/Safety \(35%\)/i)).toBeInTheDocument();
    expect(within(firstItem).getByText(/Final simulated vitals:/i)).toBeInTheDocument();

    // Two-step delete removes the saved simulation
    await user.click(within(firstItem).getByRole('button', { name: /Delete simulation/i }));
    await user.click(within(firstItem).getByRole('button', { name: /Confirm delete/i }));
    if (itemsBefore.length === 1) {
      expect(await screen.findByText(/No saved simulations yet/i)).toBeInTheDocument();
    } else {
      await screen.findByText(new RegExp(`All \\(${itemsBefore.length - 1}\\)`));
    }
  });

  it('opens directly to the Simulation Overview when ?view=overview is present', async () => {
    await signInDemo();
    renderWithProviders(<SimulatorPage />, {
      route: '/simulator?view=overview',
      path: '/simulator',
    });

    expect(
      await screen.findByRole('heading', { name: /Simulation\s*Overview/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /New Simulation/i }).length).toBeGreaterThan(0);
  });

  it('opens Controls panel with Fix (Stable), Move, Rotate, and Operate modes', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    await user.click(await screen.findByRole('button', { name: /Begin Simulated Procedure/i }));

    const controlsBtn = screen.getByRole('button', { name: /Controls/i });
    expect(controlsBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: /Camera and view controls/i })).not.toBeInTheDocument();

    await user.click(controlsBtn);
    expect(controlsBtn).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: /Camera and view controls/i });

    const fixBtn = within(panel).getByRole('button', { name: /Fix\s*Stable/i });
    const moveBtn = within(panel).getByRole('button', { name: /Move\s*Pan/i });
    const rotateBtn = within(panel).getByRole('button', { name: /Rotate\s*Orbit/i });
    const operateBtn = within(panel).getByRole('button', { name: /Operate\s*Surgical/i });

    expect(operateBtn).toHaveAttribute('aria-pressed', 'true');

    // Switch to Fix (Stable)
    await user.click(fixBtn);
    expect(fixBtn).toHaveAttribute('aria-pressed', 'true');
    expect(operateBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /Camera: Fixed \(Stable\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Camera fixed \(stable\)/i)).toBeInTheDocument();

    // Switch to Move (Pan)
    await user.click(moveBtn);
    expect(moveBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Camera: Move \(Pan\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Move \(pan\) mode/i)).toBeInTheDocument();

    // Switch to Rotate (Orbit)
    await user.click(rotateBtn);
    expect(rotateBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Camera: Rotate/i })).toBeInTheDocument();
    expect(screen.getByText(/Rotate mode · Left-drag to orbit view/i)).toBeInTheDocument();

    // Return to default Operate mode
    await user.click(operateBtn);
    expect(operateBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: /Camera:/i })).not.toBeInTheDocument();

    // Escape closes the controls popover
    await user.keyboard('{Escape}');
    expect(controlsBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: /Camera and view controls/i })).not.toBeInTheDocument();
  });

  it('supports side rotation steps, side angle presets, zoom, and reset inside Controls', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<SimulatorPage />, { route: '/simulator', path: '/simulator' });

    await user.click(await screen.findByRole('button', { name: /Begin Simulated Procedure/i }));
    await user.click(screen.getByRole('button', { name: /Controls/i }));

    const panel = screen.getByRole('region', { name: /Camera and view controls/i });
    const frontBtn = within(panel).getByRole('button', { name: /^Front$/i });
    const leftSideBtn = within(panel).getByRole('button', { name: /^Left Side$/i });
    const rightSideBtn = within(panel).getByRole('button', { name: /^Right Side$/i });
    const topBtn = within(panel).getByRole('button', { name: /^Top$/i });

    expect(frontBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(leftSideBtn);
    expect(leftSideBtn).toHaveAttribute('aria-pressed', 'true');
    expect(frontBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(rightSideBtn);
    expect(rightSideBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(topBtn);
    expect(topBtn).toHaveAttribute('aria-pressed', 'true');

    // Incremental side rotation and tilt steps clear the fixed angle preset highlight
    await user.click(within(panel).getByRole('button', { name: /Rotate left/i }));
    await user.click(within(panel).getByRole('button', { name: /Rotate right/i }));
    await user.click(within(panel).getByRole('button', { name: /Tilt up/i }));
    await user.click(within(panel).getByRole('button', { name: /Tilt down/i }));
    expect(topBtn).toHaveAttribute('aria-pressed', 'false');

    // Zoom and Reset back to Front view
    await user.click(within(panel).getByRole('button', { name: /Zoom In/i }));
    await user.click(within(panel).getByRole('button', { name: /Zoom Out/i }));
    await user.click(within(panel).getByRole('button', { name: /^Reset$/i }));
    expect(frontBtn).toHaveAttribute('aria-pressed', 'true');

    // Engage Fix mode, close panel via close button, then re-open via the top-left mode pill
    await user.click(within(panel).getByRole('button', { name: /Fix\s*Stable/i }));
    await user.click(within(panel).getByRole('button', { name: /Close camera controls/i }));
    expect(screen.queryByRole('region', { name: /Camera and view controls/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Camera: Fixed \(Stable\)/i }));
    expect(screen.getByRole('region', { name: /Camera and view controls/i })).toBeInTheDocument();
  });
});
