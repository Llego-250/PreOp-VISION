import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/mocks/data/seed';
import { renderWithProviders } from '@/test/utils';
import { useSession } from './session';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';

beforeEach(() => {
  useSession.setState({ status: 'unknown', user: null, expired: false });
});

const passwordInput = () =>
  screen.getByLabelText('Password', { selector: 'input' }) as HTMLInputElement;

describe('Sign in', () => {
  it('signs in and navigates to the requested page (next)', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<SignInPage />, {
      path: '/signin',
      route: '/signin?next=%2Flibrary%3Fq%3Dliver',
      extraRoutes: [{ path: '/library', element: <p>library</p> }],
    });

    await user.type(screen.getByLabelText('Email'), DEMO_EMAIL);
    await user.type(passwordInput(), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/library'));
    expect(router.state.location.search).toBe('?q=liver');
    expect(useSession.getState().status).toBe('authenticated');
  });

  it('ignores an off-site next parameter (no open redirect)', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<SignInPage />, {
      path: '/signin',
      route: '/signin?next=%2F%2Fevil.example.org',
      extraRoutes: [{ path: '/dashboard', element: <p>dashboard</p> }],
    });
    await user.type(screen.getByLabelText('Email'), DEMO_EMAIL);
    await user.type(passwordInput(), DEMO_PASSWORD);
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
  });

  it('TC-02: shows a clear error on every wrong password and the lockout message on the 5th', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<SignInPage />, { path: '/signin', route: '/signin' });
    await user.type(screen.getByLabelText('Email'), DEMO_EMAIL);

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await user.type(passwordInput(), 'not-the-password');
      await user.click(screen.getByRole('button', { name: /^sign in$/i }));
      // The password is cleared after each failed attempt.
      await waitFor(() => expect(passwordInput()).toHaveValue(''), { timeout: 3000 });
      const alert = screen.getByRole('alert');
      if (attempt < 5)
        expect(alert).toHaveTextContent(/email and password combination is incorrect/i);
      else expect(alert).toHaveTextContent(/temporarily locked/i);
    }

    expect(router.state.location.pathname).toBe('/signin');
    expect(useSession.getState().status).not.toBe('authenticated');
  });

  it('validates required fields before calling the API', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInPage />, { path: '/signin', route: '/signin' });
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('reveals password-reset help instead of a dead link', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInPage />, { path: '/signin', route: '/signin' });
    const toggle = screen.getByRole('button', { name: /forgot password/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText(/contact your preop vision or institution administrator/i),
    ).toBeVisible();
  });

  it('keeps SSO visible but disabled with a reason (FR-034 pattern)', () => {
    renderWithProviders(<SignInPage />, { path: '/signin', route: '/signin' });
    const sso = screen.getByRole('button', { name: /institution sso/i });
    expect(sso).toHaveAttribute('aria-disabled', 'true');
    expect(sso).toHaveAccessibleDescription(/not configured/i);
  });
});

describe('Sign up', () => {
  it('TC-01: registers a learner and lands on the dashboard', async () => {
    const user = userEvent.setup();
    const { router } = renderWithProviders(<SignUpPage />, {
      path: '/signup',
      route: '/signup',
      extraRoutes: [{ path: '/dashboard', element: <p>dashboard</p> }],
    });

    await user.type(screen.getByLabelText('First name'), 'Jordan');
    await user.type(screen.getByLabelText('Last name'), 'Okafor');
    await user.type(screen.getByLabelText('Email'), 'jordan@example.org');
    expect(screen.getByRole('radio', { name: /learner \/ student/i })).toBeChecked();
    await user.type(passwordInput(), 'a-long-enough-pass');
    await user.click(
      screen.getByRole('checkbox', { name: /educational tool using generic anatomy/i }),
    );
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
    expect(useSession.getState()).toMatchObject({
      status: 'authenticated',
      user: { email: 'jordan@example.org', roles: ['learner'] },
    });
  });

  it('validates fields and the educational-use terms client-side', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignUpPage />, { path: '/signup', route: '/signup' });
    await user.type(passwordInput(), 'short');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findAllByText('This field is required.')).toHaveLength(3);
    expect(screen.getByText('Use at least 12 characters.')).toBeInTheDocument();
    expect(
      screen.getByText(/confirm you understand the educational-use terms/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('First name')).toHaveFocus();
  });

  it('shows server field errors (duplicate email)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignUpPage />, { path: '/signup', route: '/signup' });
    await user.type(screen.getByLabelText('First name'), 'Alex');
    await user.type(screen.getByLabelText('Last name'), 'Sato');
    await user.type(screen.getByLabelText('Email'), DEMO_EMAIL);
    await user.type(passwordInput(), 'a-long-enough-pass');
    await user.click(
      screen.getByRole('checkbox', { name: /educational tool using generic anatomy/i }),
    );
    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/already exists/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('opens the terms and privacy notice inline (no dead links)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignUpPage />, { path: '/signup', route: '/signup' });
    await user.click(screen.getByRole('button', { name: 'terms' }));
    const panel = screen.getByRole('heading', { name: /educational-use terms/i })
      .parentElement as HTMLElement;
    expect(within(panel).getByText(/not a surgical simulator/i)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'privacy notice' }));
    expect(screen.getByRole('heading', { name: /privacy notice/i })).toBeVisible();
  });
});
