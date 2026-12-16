import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '@/app/router';
import { useSession } from '@/features/auth/session';
import { createTestQueryClient, renderWithProviders, signInDemo } from '@/test/utils';
import { LandingPage } from '@/features/landing/LandingPage';

function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('public information pages', () => {
  it('shows Help without signing in (H10)', async () => {
    useSession.setState({ status: 'unknown', user: null });
    const router = renderRoute('/help');
    expect(
      await screen.findByRole('heading', { level: 1, name: /help and how-to/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /use the 3d viewer/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/help');
  });

  it('shows the terms, privacy notice and model credits', async () => {
    useSession.setState({ status: 'unknown', user: null });
    renderRoute('/terms');
    expect(
      await screen.findByRole('heading', { level: 1, name: /terms & privacy/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/not a surgical simulator/i)).toBeInTheDocument();
    expect(screen.getByText(/never enter patient-identifiable information/i)).toBeInTheDocument();
    expect(screen.getByText(/open anatomy 3d \(cc by 4\.0\)/i)).toBeInTheDocument();
  });
});

describe('landing page for a signed-in user', () => {
  it('offers the dashboard instead of sign-in', async () => {
    await signInDemo();
    renderWithProviders(<LandingPage />);
    expect(screen.getAllByRole('link', { name: /go to dashboard/i })[0]).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(screen.queryByRole('link', { name: /^sign in$/i })).not.toBeInTheDocument();
  });
});
