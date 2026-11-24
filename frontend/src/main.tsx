import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import '@/styles/global.css';
import '@/i18n';
import { Providers } from '@/app/Providers';
import { router } from '@/app/router';

async function enableMocking() {
  // Read the env flag directly so builds without mocking drop MSW and the mock data entirely.
  if (import.meta.env.VITE_API_MOCKING !== 'enabled') return;
  const { worker } = await import('@/mocks/browser');
  // Unhandled requests (GLB files, fonts, Vite assets) pass through untouched.
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
}

void enableMocking().then(() => {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  );
});
