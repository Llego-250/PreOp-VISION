import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders, signInDemo } from '@/test/utils';
import { isNavActive, TopNavigation, Footer } from './AppShell';

describe('top navigation "you are here" (Krug: navigation)', () => {
  it('matches a section and its sub-pages only', () => {
    expect(isNavActive('/study/prof-liver', ['/explorer', '/study/'])).toBe(true);
    expect(isNavActive('/explorer', ['/explorer', '/study/'])).toBe(true);
    expect(isNavActive('/library', ['/explorer', '/study/'])).toBe(false);
    expect(isNavActive('/learning', ['/learn'])).toBe(false);
  });

  it('highlights Explorer on an organ overview page', async () => {
    await signInDemo();
    renderWithProviders(<TopNavigation />, {
      route: '/study/prof-liver',
      path: '/study/:profileId',
    });
    const nav = screen.getAllByRole('navigation', { name: /main/i })[0]!;
    expect(within(nav).getByRole('link', { name: 'Explorer' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Library' })).not.toHaveAttribute('aria-current');
  });
});

describe('footer', () => {
  it('links to help, terms, the safety notice and settings', () => {
    renderWithProviders(<Footer />);
    const nav = screen.getByRole('navigation', { name: /help and policies/i });
    expect(within(nav).getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/help');
    expect(within(nav).getByRole('link', { name: 'Terms & privacy' })).toHaveAttribute(
      'href',
      '/terms',
    );
    expect(within(nav).getByRole('link', { name: 'Safety notice' })).toHaveAttribute(
      'href',
      '/#safety',
    );
    expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });
});
