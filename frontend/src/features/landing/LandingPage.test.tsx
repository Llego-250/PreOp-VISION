import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '@/test/utils';
import { LandingPage } from './LandingPage';

describe('Landing page', () => {
  it('presents the hero, calls to action and the 13 standard sections', async () => {
    renderWithProviders(<LandingPage />);
    expect(
      screen.getByRole('heading', { level: 1, name: /study every organ before the operation/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /start studying/i })).toHaveAttribute(
      'href',
      '/signup',
    );
    expect(screen.getByRole('link', { name: /open the explorer/i })).toHaveAttribute(
      'href',
      '/explorer',
    );
    const sections = screen.getByRole('list', { name: /thirteen standard study sections/i });
    expect(within(sections).getAllByRole('listitem')).toHaveLength(13);
  });

  it('shows the educational-use notice (AC-13, TC-24) and no practice or upload features', async () => {
    renderWithProviders(<LandingPage />);
    expect(
      screen.getByRole('heading', { name: /an educational tool — not a surgical system/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/not for patient-specific planning/i)).toBeInTheDocument();
    // TC-24: no control offers practice, rehearsal, scoring, simulation or scan upload.
    const controls = [...screen.getAllByRole('link'), ...screen.queryAllByRole('button')];
    for (const control of controls) {
      expect(control).not.toHaveAccessibleName(/practice|rehears|simulat|score|upload|dicom/i);
    }
  });
});
