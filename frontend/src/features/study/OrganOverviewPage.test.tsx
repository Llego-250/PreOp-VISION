import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { OrganOverviewPage } from './OrganOverviewPage';

describe('Organ overview', () => {
  it('shows progress, the 13 sections and review metadata (FR-013, FR-037, TC-14, TC-18)', async () => {
    await signInDemo();
    renderWithProviders(<OrganOverviewPage />, {
      route: '/study/prof-liver',
      path: '/study/:profileId',
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Liver' })).toBeInTheDocument();
    const guide = screen.getByRole('region', { name: /study guide/i });
    expect(within(guide).getByText('8 of 13 sections reviewed')).toBeInTheDocument();
    expect(within(guide).getAllByRole('listitem')).toHaveLength(13);
    expect(
      screen.getByText(/reviewed by \[clinical reviewer\] on 12 nov 2026/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/has been published since you started/i)).toBeInTheDocument();

    // Breadcrumb keeps context: the organ stays selected, the system link filters the Library.
    const crumbs = screen.getByRole('navigation', { name: /breadcrumb/i });
    expect(within(crumbs).getByRole('link', { name: /explorer/i })).toHaveAttribute(
      'href',
      '/explorer?structure=liver',
    );
    expect(within(crumbs).getByRole('link', { name: /digestive system/i })).toHaveAttribute(
      'href',
      '/library?system=digestive',
    );

    const resume = screen.getByRole('link', { name: /continue study guide/i });
    expect(resume.getAttribute('href')).toContain('section=liver-s09'); // first unreviewed section
    expect(screen.getByRole('link', { name: /start guided tour/i }).getAttribute('href')).toContain(
      'tour=tour-liver',
    );
  });

  it('flags a profile that targets another model version (FR-047)', async () => {
    await signInDemo();
    renderWithProviders(<OrganOverviewPage />, {
      route: '/study/prof-stomach',
      path: '/study/:profileId',
    });
    expect(
      await screen.findByText(/pinned model v0\.1\.0-pv1 is not published/i),
    ).toBeInTheDocument();
  });
});
