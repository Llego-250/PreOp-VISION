import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { LibraryPage } from './LibraryPage';

const resultRow = async (name: string) =>
  (await screen.findByRole('heading', { level: 3, name })).closest('li')!;

describe('LibraryPage', () => {
  it('finds the hepatic portal vein for "portal vein" and Show in 3D selects the same anatomy ID (TC-05, TC-06)', async () => {
    await signInDemo();
    useAnatomyStore.setState({ selectedId: null });
    const user = userEvent.setup();
    const { router } = renderWithProviders(<LibraryPage />, {
      route: '/library?q=portal%20vein',
      path: '/library',
    });

    const row = await resultRow('Hepatic portal vein');
    expect(within(row).getByText('Structure · Cardiovascular · Abdomen')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Show in 3D' }));

    expect(useAnatomyStore.getState().selectedId).toBe('hepatic-portal-vein');
    expect(router.state.location.pathname).toBe('/explorer');
    expect(router.state.location.search).toBe('?structure=hepatic-portal-vein');
  });

  it('explains approved-synonym matches and flags text-only structures (FR-006)', async () => {
    await signInDemo();
    renderWithProviders(<LibraryPage />, {
      route: '/library?q=round%20ligament',
      path: '/library',
    });
    const row = await resultRow('Ligamentum teres hepatis');
    expect(
      within(row).getByText('Approved synonym: “round ligament of liver”'),
    ).toBeInTheDocument();
    expect(await within(row).findByText('Text only')).toBeInTheDocument();
  });

  it('never lists unpublished structures (FR-007)', async () => {
    await signInDemo();
    renderWithProviders(<LibraryPage />, { route: '/library?q=lymph', path: '/library' });
    expect(
      await screen.findByText('No published content matches your search.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Hepatic lymph nodes')).not.toBeInTheDocument();
  });

  it('offers "Study this organ" for structures with a published profile', async () => {
    await signInDemo();
    renderWithProviders(<LibraryPage />, { route: '/library?q=liver', path: '/library' });
    const row = await resultRow('Liver');
    expect(await within(row).findByRole('link', { name: 'Study this organ' })).toHaveAttribute(
      'href',
      '/study/prof-liver',
    );
  });
});
