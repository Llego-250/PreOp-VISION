import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { LearnPage } from './LearnPage';

describe('LearnPage', () => {
  it('filters the resource grid with the filter chips', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<LearnPage />, { route: '/learn', path: '/learn' });

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Couinaud segments' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Liver — complete profile' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Guided tours' }));
    expect(screen.getByRole('button', { name: 'Guided tours' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'Hepatobiliary walkthrough' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Couinaud segments' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Liver — complete profile' }),
    ).not.toBeInTheDocument();
  });

  it('shows liver terminology with bookmark toggles and term search', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderWithProviders(<LearnPage />, { route: '/learn?filter=terminology', path: '/learn' });
    expect(await screen.findByRole('heading', { name: 'Terminology · Liver' })).toBeInTheDocument();
    expect(await screen.findByRole('rowheader', { name: 'Porta hepatis' })).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search terms' }), 'bare');
    expect(screen.getByRole('rowheader', { name: 'Bare area' })).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'Porta hepatis' })).not.toBeInTheDocument();
  });

  it('links tours and diagrams into the 3D workspace', async () => {
    await signInDemo();
    renderWithProviders(<LearnPage />, { route: '/learn', path: '/learn' });
    expect(await screen.findByRole('link', { name: 'Open: Couinaud segments' })).toHaveAttribute(
      'href',
      expect.stringContaining('preset=liver-segments'),
    );
    expect(await screen.findByRole('link', { name: 'Start tour' })).toHaveAttribute(
      'href',
      expect.stringContaining('tour=tour-liver'),
    );
  });
});
