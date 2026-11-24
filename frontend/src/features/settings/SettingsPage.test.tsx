import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { authApi } from '@/api/endpoints';
import { useSession } from '@/features/auth/session';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { SettingsPage } from './SettingsPage';

const renderPage = () =>
  renderWithProviders(<SettingsPage />, { route: '/settings', path: '/settings' });

describe('SettingsPage', () => {
  it('persists a preference toggle through the API', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage();

    const toggle = screen.getByRole('switch', { name: 'Reduce motion' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    expect(toggle).toBeChecked(); // optimistic
    expect(await screen.findByText('Reduce motion saved.')).toBeInTheDocument();
    expect((await authApi.me()).reduceMotion).toBe(true);
    expect(useSession.getState().user?.reduceMotion).toBe(true);
  });

  it('saves profile changes and keeps the email read-only', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');
    const save = screen.getByRole('button', { name: 'Save profile' });
    expect(save).toHaveAttribute('aria-disabled', 'true');

    await user.type(screen.getByLabelText('Institution'), 'Teaching Hospital');
    await user.click(save);

    await waitFor(async () => expect((await authApi.me()).institution).toBe('Teaching Hospital'));
    expect(await screen.findAllByText('Profile saved.')).not.toHaveLength(0);
  });

  it('shows overall coverage of published organs', async () => {
    await signInDemo();
    renderPage();
    expect(await screen.findByText('6 of 7 published organs studied')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Overall study coverage' })).toHaveAttribute(
      'aria-valuenow',
      '86',
    );
  });

  it('rejects a wrong current password', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Change password' }));
    await user.type(screen.getByLabelText('Current password'), 'not-my-password');
    await user.type(screen.getByLabelText('New password'), 'a-brand-new-password');
    await user.type(screen.getByLabelText('Confirm new password'), 'a-brand-new-password');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
  });

  it('explains why active sessions are unavailable', async () => {
    await signInDemo();
    renderPage();
    const sessions = screen.getByRole('button', { name: 'Active sessions' });
    expect(sessions).toHaveAttribute('aria-disabled', 'true');
    expect(sessions).toHaveAccessibleDescription(/Session management isn't available yet/);
  });

  it('requires confirmation before deleting the account', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('button', { name: 'Keep my account' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => expect(useSession.getState().status).toBe('anonymous'));
  });
});
