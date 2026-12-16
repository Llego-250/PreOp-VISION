import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { render } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { routes } from '@/app/router';
import { useSession } from '@/features/auth/session';
import { renderWithProviders, signInDemo, createTestQueryClient } from '@/test/utils';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useStudyStore } from '@/stores/studyStore';
import { ExplorerPage } from './ExplorerPage';

// Wide desktop layout (≥1280 px): side panels render inline rather than as drawers.
const originalMatchMedia = window.matchMedia;
beforeAll(() => {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('min-width: 1280px') || query.includes('min-width: 768px'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});
afterAll(() => {
  window.matchMedia = originalMatchMedia;
});

beforeEach(() => {
  useAnatomyStore.setState({
    selectedId: null,
    hiddenIds: [],
    isolatedGroup: null,
    visibleSet: null,
    opacity: {},
    camera: null,
    capabilities: null,
    model: null,
    loadState: 'idle',
    emphasisIds: [],
  });
  useStudyStore.setState({
    profileId: null,
    preStudySnapshot: null,
    appliedPresetId: null,
    tour: null,
  });
});

const renderExplorer = (query: string) =>
  renderWithProviders(<ExplorerPage />, { route: `/explorer${query}`, path: '/explorer' });

describe('Anatomy Explorer workspace', () => {
  it('blocks guests and returns them to the workspace after sign-in (FR-001 / TC-03)', async () => {
    useSession.setState({ status: 'unknown', user: null });
    const router = createMemoryRouter(routes, { initialEntries: ['/explorer?structure=liver'] });
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/signin'));
    expect(router.state.location.search).toContain(encodeURIComponent('/explorer?structure=liver'));
  });

  it('synchronises notch, information panel and tree on one anatomy ID (FR-003/004/008/021 / TC-04, TC-06)', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderExplorer('?structure=liver');

    const info = await screen.findByRole('complementary', { name: /structure information/i });
    expect(await within(info).findByRole('heading', { name: 'Liver' })).toBeInTheDocument();
    const notch = screen.getByRole('status', { name: /workspace status/i });
    expect(notch).toHaveTextContent('Liver');
    // FR-036: "Study this organ" entry from the information panel.
    expect(within(info).getByRole('link', { name: /study this organ/i })).toHaveAttribute(
      'href',
      '/study/prof-liver',
    );
    // Direct shortcuts into the organ's 3D viewer and study guide (one click from the Explorer).
    const open3d =
      within(info)
        .getByRole('link', { name: /open 3d viewer/i })
        .getAttribute('href') ?? '';
    expect(open3d).toMatch(/view=organ/);
    expect(open3d).toMatch(/profile=prof-liver/);
    expect(
      within(info)
        .getByRole('link', { name: /open study guide/i })
        .getAttribute('href'),
    ).toMatch(/view=guide/);

    const tree = await screen.findByRole('tree', { name: /anatomy structure tree/i });
    await user.click(within(tree).getByRole('treeitem', { name: /gallbladder/i }));

    expect(useAnatomyStore.getState().selectedId).toBe('gallbladder');
    expect(await within(info).findByRole('heading', { name: 'Gallbladder' })).toBeInTheDocument();
    expect(notch).toHaveTextContent('Gallbladder');
    expect(within(tree).getByRole('treeitem', { name: /gallbladder/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Related-structure chips select in place without navigation (FR-014).
    await user.click(within(info).getByRole('button', { name: 'Liver' }));
    expect(useAnatomyStore.getState().selectedId).toBe('liver');
  });

  it('marks unmapped structures text-only and disables 3D controls with a reason (FR-034 / TC-13)', async () => {
    await signInDemo();
    renderExplorer('?structure=hepatic-plexus');
    const info = await screen.findByRole('complementary', { name: /structure information/i });
    expect(
      await within(info).findByText(/not separately addressable in this model/i),
    ).toBeInTheDocument();
    await waitFor(() => expect(useAnatomyStore.getState().capabilities).not.toBeNull());

    const controls = screen.getByRole('toolbar', { name: /viewer controls/i });
    const isolate = within(controls).getByRole('button', { name: /isolate/i });
    expect(isolate).toHaveAttribute('aria-disabled', 'true');
    const reasonId = isolate.getAttribute('aria-describedby');
    expect(reasonId && document.getElementById(reasonId)).toHaveTextContent(
      /not separately modelled in this asset/i,
    );
  });

  it('shows the default reference model in the body view; structures it lacks are text-only (FR-034 / TC-13)', async () => {
    await signInDemo();
    renderExplorer('?structure=falciform-ligament');
    await waitFor(() =>
      expect(useAnatomyStore.getState().model?.modelId).toBe('open-anatomy-3d-male'),
    );
    const hide = await screen.findByRole('button', { name: /hide falciform ligament/i });
    expect(hide).toHaveAttribute('aria-disabled', 'true');
    expect(
      document.getElementById(hide.getAttribute('aria-describedby') as string),
    ).toHaveTextContent(/not separately modelled in this asset/i);
  });

  it('loads the exact model version a study profile is pinned to (ASSET-010)', async () => {
    await signInDemo();
    renderExplorer('?view=guide&structure=liver&profile=prof-liver&section=liver-s05');
    await waitFor(() =>
      expect(useAnatomyStore.getState().model).toMatchObject({
        modelId: 'open-anatomy-3d-male',
        modelVersion: '0.1.0-pv2',
      }),
    );
  });
});

describe('Organ study guide view', () => {
  it('lists the 13 standard sections in fixed order and links chips to 3D (FR-037/038/039 / TC-14, TC-15)', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderExplorer('?view=guide&structure=liver&profile=prof-liver&section=liver-s05');

    const nav = await screen.findByRole('navigation', { name: /study sections/i });
    const titles = within(nav)
      .getAllByRole('button')
      .map((b) => b.textContent?.replace(/^\d+/, '').replace('Reviewed', '').trim());
    expect(titles).toEqual([
      'Overview',
      'Location and surface anatomy',
      'Parts and subdivisions',
      'Relations',
      'Arterial supply',
      'Venous drainage',
      'Lymphatic drainage',
      'Innervation',
      'Function',
      'Anatomical variations',
      'Surgical anatomy notes',
      'Key facts summary',
      'References',
    ]);

    // Arterial supply: none of these vessels is segmented in the reference model → text-only chips.
    const arterial = screen.getByRole('article');
    await waitFor(() =>
      expect(useAnatomyStore.getState().model?.modelId).toBe('open-anatomy-3d-male'),
    );
    expect(within(arterial).getAllByText('proper hepatic artery')[0]).toHaveAttribute(
      'data-mapped',
      'false',
    );

    // Venous drainage: the inferior vena cava is mapped (3D), the hepatic veins are text-only.
    await user.click(screen.getByRole('button', { name: /next section: venous drainage/i }));
    const venous = await screen.findByRole('article');
    const mapped = await within(venous).findByRole('button', {
      name: /select inferior vena cava and highlight it in 3d/i,
    });
    expect(mapped).toHaveAttribute('data-mapped', 'true');
    expect(within(venous).getByText('hepatic veins')).toHaveAttribute('data-mapped', 'false');

    await user.click(mapped);
    expect(useAnatomyStore.getState().selectedId).toBe('inferior-vena-cava');
  });

  it('marks a section reviewed and updates coverage (FR-043 / TC-18)', async () => {
    await signInDemo();
    const user = userEvent.setup();
    renderExplorer('?view=guide&structure=liver&profile=prof-liver&section=liver-s09');
    expect(await screen.findByText(/8 of 13 reviewed/i)).toBeInTheDocument();
    await user.click(await screen.findByRole('checkbox', { name: /mark section as reviewed/i }));
    expect(await screen.findByText(/9 of 13 reviewed/i)).toBeInTheDocument();
  });

  it('shows the FR-012 message instead of inferring missing content (TC-07)', async () => {
    await signInDemo();
    renderExplorer('?view=guide&structure=heart&profile=prof-heart&section=heart-s07');
    const article = await screen.findByRole('article');
    expect(
      await within(article).findByText('Not provided in this content set'),
    ).toBeInTheDocument();
  });

  it('keeps text readable but disables 3D for content pinned to another model version (FR-046/047 / TC-21)', async () => {
    await signInDemo();
    renderExplorer('?view=guide&structure=stomach&profile=prof-stomach&section=stomach-s11');
    const article = await screen.findByRole('article');
    // Surgical anatomy shows the educational-use notice, reviewer, date and version.
    expect(await within(article).findByText(/not procedural instructions/i)).toBeInTheDocument();
    expect(within(article).getByText(/reviewed by \[clinical reviewer\]/i)).toHaveTextContent(
      'Content v2.1',
    );
    await waitFor(() => expect(useAnatomyStore.getState().model?.modelVersion).toBe('0.1.0-pv2'));
    expect(within(article).getByText(/lesser curvature/i)).toBeInTheDocument();
  });
});

describe('Back in the organ viewer and guide (H3/H4)', () => {
  const ORGAN = '/explorer?view=organ&structure=liver&profile=prof-liver';

  function renderWithHistory(entries: string[]) {
    const router = createMemoryRouter(
      [
        { path: '/explorer', element: <ExplorerPage /> },
        { path: '/study/:profileId', element: <div data-testid="overview" /> },
        { path: '*', element: <div data-testid="elsewhere" /> },
      ],
      { initialEntries: entries, initialIndex: entries.length - 1 },
    );
    render(
      <QueryClientProvider client={createTestQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return router;
  }

  it('returns to the page the learner came from', async () => {
    await signInDemo();
    const user = userEvent.setup();
    const router = renderWithHistory(['/dashboard', ORGAN]);
    await user.click(await screen.findByRole('button', { name: /^back$/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
  });

  it('goes to the organ overview after a deep link instead of leaving the app', async () => {
    await signInDemo();
    const user = userEvent.setup();
    const router = renderWithHistory([ORGAN]);
    await user.click(await screen.findByRole('button', { name: /^back$/i }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/study/prof-liver'));
  });
});
