import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { DashboardPage } from './DashboardPage';

describe('DashboardPage', () => {
  it('shows liver coverage as 8 / 13 and 62 % (TC-18)', async () => {
    await signInDemo();
    renderWithProviders(<DashboardPage />, { route: '/dashboard', path: '/dashboard' });

    const continueCard = (
      await screen.findByRole('heading', { level: 1, name: /continue studying the liver/i })
    ).closest('section')!;
    expect(await within(continueCard).findByText('8 of 13 sections reviewed')).toBeInTheDocument();
    expect(within(continueCard).getByText('62%')).toBeInTheDocument();
    expect(
      within(continueCard).getByText(/newer than the version you started/),
    ).toBeInTheDocument();
    expect(within(continueCard).getByRole('link', { name: 'Guided tour' })).toHaveAttribute(
      'href',
      expect.stringContaining('tour=tour-liver'),
    );

    const recent = screen
      .getByRole('heading', { name: 'Recently viewed organs' })
      .closest('section')!;
    const liverRow = (await within(recent).findByText('Liver')).closest('li')!;
    expect(within(liverRow).getByText('8 / 13 sections')).toBeInTheDocument();
    expect(within(liverRow).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '62');
  });

  it('renders the weekly chart with an accessible table of the last 7 days', async () => {
    await signInDemo();
    renderWithProviders(<DashboardPage />, { route: '/dashboard', path: '/dashboard' });
    const table = await screen.findByRole('table', { name: /study time per day/i });
    expect(within(table).getAllByRole('row')).toHaveLength(8); // header + 7 days
    expect(within(table).getByText(/\(today\)/)).toBeInTheDocument();
  });
});
