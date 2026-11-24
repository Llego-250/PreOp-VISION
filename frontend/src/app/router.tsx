import { createBrowserRouter, Outlet } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { PublicOnly, RequireAuth } from '@/features/auth/guards';
import { NotFoundPage } from './NotFoundPage';
import { RouteError } from './RouteError';

/**
 * Routes (08-screen-flow.md). Every screen is code-split so the shell stays
 * interactive within NFR-001 and Three.js loads only with the workspace.
 */
export const routes = [
  {
    errorElement: <RouteError />,
    children: [
      {
        path: '/',
        lazy: async () => ({
          Component: (await import('@/features/landing/LandingPage')).LandingPage,
        }),
      },
      {
        element: (
          <PublicOnly>
            <Outlet />
          </PublicOnly>
        ),
        children: [
          {
            path: '/signin',
            lazy: async () => ({
              Component: (await import('@/features/auth/SignInPage')).SignInPage,
            }),
          },
          {
            path: '/signup',
            lazy: async () => ({
              Component: (await import('@/features/auth/SignUpPage')).SignUpPage,
            }),
          },
        ],
      },
      {
        element: (
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        ),
        children: [
          {
            path: '/dashboard',
            lazy: async () => ({
              Component: (await import('@/features/dashboard/DashboardPage')).DashboardPage,
            }),
          },
          // FR-001: Explorer, 3D organ viewer and anatomy details are states of ONE workspace route.
          {
            path: '/explorer',
            lazy: async () => ({
              Component: (await import('@/features/explorer/ExplorerPage')).ExplorerPage,
            }),
          },
          {
            path: '/study/:profileId',
            lazy: async () => ({
              Component: (await import('@/features/study/OrganOverviewPage')).OrganOverviewPage,
            }),
          },
          {
            path: '/library',
            lazy: async () => ({
              Component: (await import('@/features/library/LibraryPage')).LibraryPage,
            }),
          },
          {
            path: '/learn',
            lazy: async () => ({
              Component: (await import('@/features/learn/LearnPage')).LearnPage,
            }),
          },
          {
            path: '/bookmarks',
            lazy: async () => ({
              Component: (await import('@/features/bookmarks/BookmarksPage')).BookmarksPage,
            }),
          },
          {
            path: '/settings',
            lazy: async () => ({
              Component: (await import('@/features/settings/SettingsPage')).SettingsPage,
            }),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
