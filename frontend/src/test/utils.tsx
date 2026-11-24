import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { authApi } from '@/api/endpoints';
import { tokenStore } from '@/api/tokens';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/mocks/data/seed';
import { useSession } from '@/features/auth/session';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
}

/** Render a component inside providers and a memory router. */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', path = '/', extraRoutes = [] as RouteObject[] } = {},
) {
  const client = createTestQueryClient();
  const router = createMemoryRouter(
    [
      { path, element: ui },
      ...extraRoutes,
      { path: '*', element: <div data-testid="navigated" /> },
    ],
    { initialEntries: [route] },
  );
  const result = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { ...result, router, client };
}

/** Sign the demo learner in against the mock API (sets tokens + session store). */
export async function signInDemo() {
  const { user, tokens } = await authApi.login({
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    rememberMe: false,
  });
  tokenStore.set(tokens, false);
  useSession.setState({ status: 'authenticated', user, expired: false });
  return user;
}
