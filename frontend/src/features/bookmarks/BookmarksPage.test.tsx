import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { meApi } from '@/api/endpoints';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { BookmarksPage } from './BookmarksPage';

const renderPage = (route = '/bookmarks') =>
  renderWithProviders(<BookmarksPage />, { route, path: '/bookmarks' });

describe('BookmarksPage', () => {
  it('lists bookmarks and removing one updates the list', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByRole('button', { name: 'Open Cystic artery in the explorer' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Liver in the explorer' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Bookmarks · 6' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // Notes appear as quotes; text-only structures say so (FR-047 wording on the card).
    expect(await screen.findByText(/Formed by SMV \+ splenic vein/)).toBeInTheDocument();
    // LAD, the hepatic vagal branch and the cystic artery have no separate mesh in the default model.
    expect(await screen.findAllByText('Text only in model v0.1.0-pv1')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: 'Remove bookmark for Cystic artery' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Open Cystic artery in the explorer' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('tab', { name: 'Bookmarks · 5' })).toBeInTheDocument();
    expect((await meApi.bookmarks()).results.map((b) => b.structureId)).not.toContain(
      'cystic-artery',
    );
  });

  it('filters bookmarks to those with notes', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('button', { name: 'Open Cystic artery in the explorer' });

    await user.click(screen.getByRole('button', { name: 'With notes' }));
    expect(screen.getByRole('button', { name: 'With notes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.queryByRole('button', { name: 'Open Cystic artery in the explorer' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Open Renal hilum in the explorer' }),
    ).toBeInTheDocument();
  });

  it('rejects a 5,001-character note with the patient-data warning visible (TC-20)', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage('/bookmarks?tab=notes');

    await user.click(await screen.findByRole('button', { name: 'Edit note for Liver' }));
    expect(screen.getByText(/Do not enter patient-identifiable information/)).toBeVisible();

    const editor = screen.getByLabelText('Note for Liver');
    fireEvent.change(editor, { target: { value: 'x'.repeat(5001) } });
    expect(screen.getByText('5,001 / 5,000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save note' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Notes are limited to 5,000 characters',
    );
    expect(screen.getByText(/Do not enter patient-identifiable information/)).toBeVisible();
    const stored = (await meApi.notes()).results.find((n) => n.structureId === 'liver');
    expect(stored?.text).toMatch(/^Check for replaced RHA/);
  });

  it('saves an edited note as plain text', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage('/bookmarks?tab=notes');

    await user.click(await screen.findByRole('button', { name: 'Edit note for Liver' }));
    const editor = screen.getByLabelText('Note for Liver');
    await user.clear(editor);
    await user.type(editor, '<b>Porta hepatis</b> first');
    await user.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(async () =>
      expect((await meApi.notes()).results.find((n) => n.structureId === 'liver')?.text).toBe(
        '<b>Porta hepatis</b> first',
      ),
    );
    expect(await screen.findByText('<b>Porta hepatis</b> first')).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
  });

  it('asks for confirmation before clearing history', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage('/bookmarks?tab=history');

    expect(await screen.findByText('Liver · Arterial supply')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Clear all study history?');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Liver · Arterial supply')).toBeInTheDocument();
    expect((await meApi.activity()).count).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(screen.getByRole('button', { name: 'Clear history' }));
    expect(await screen.findByText('No study history')).toBeInTheDocument();
    expect((await meApi.activity()).count).toBe(0);
  });

  it('switches tabs with the arrow keys and keeps the URL in sync', async () => {
    await signInDemo();
    const user = userEvent.setup();
    const { router } = renderPage();

    const bookmarksTab = await screen.findByRole('tab', { name: /Bookmarks/ });
    bookmarksTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: /Notes/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Notes/ })).toHaveFocus();
    expect(router.state.location.search).toBe('?tab=notes');
  });
});
