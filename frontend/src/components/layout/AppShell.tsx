import { useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { Bell, LogOut, Menu, Settings, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStudyProgress, useWorkspaceMeta } from '@/api/queries';
import { paths } from '@/app/paths';
import { LogoMark } from '@/components/icons/OrganIcon';
import { IconButton } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { initials } from '@/lib/format';
import { useDismiss } from '@/lib/hooks';
import { GlobalSearch } from './GlobalSearch';
import styles from './AppShell.module.css';

/**
 * Top-level sections. `sections` lists every path prefix that belongs to the item, so the
 * "you are here" state also covers sub-pages (e.g. an organ overview belongs to Explorer).
 */
const NAV = [
  { to: paths.dashboard, key: 'dashboard', sections: ['/dashboard'] },
  { to: '/explorer', key: 'explorer', sections: ['/explorer', '/study/'] },
  { to: paths.simulator, key: 'simulator', sections: ['/simulator'] },
  { to: '/library', key: 'library', sections: ['/library'] },
  { to: paths.learn, key: 'learn', sections: ['/learn'] },
  { to: paths.bookmarks, key: 'bookmarks', sections: ['/bookmarks'] },
] as const;

export const isNavActive = (pathname: string, sections: readonly string[]) =>
  sections.some(
    (prefix) =>
      pathname === prefix || pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`),
  );

export function Brand({ to = paths.dashboard }: { to?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className={styles.brand} aria-label={t('product')}>
      <span className={styles.brandMark}>
        <LogoMark />
      </span>
      <span className={styles.brandText}>{t('product')}</span>
    </Link>
  );
}

function Notifications() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismiss(open, () => setOpen(false), [anchor], trigger);
  const progress = useStudyProgress();
  // §6.4: users are told when a newer version of content they studied is published.
  const updates = (progress.data?.results ?? []).filter(
    (p) => p.profileVersion < p.latestProfileVersion,
  );
  return (
    <div className={styles.popoverAnchor} ref={anchor}>
      <IconButton
        ref={trigger}
        label={t('account.notifications')}
        icon={<Bell size={18} />}
        badge={updates.length > 0}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div className={styles.popover} role="dialog" aria-label={t('account.notifications')}>
          {updates.length === 0 ? (
            <p className={styles.notifEmpty}>{t('account.noNotifications')}</p>
          ) : (
            updates.map((u) => (
              <Link
                key={u.profileId}
                to={paths.studyOverview(u.profileId)}
                className={styles.notifItem}
                onClick={() => setOpen(false)}
              >
                <strong>{u.structureName}</strong> — {t('account.contentUpdated')}
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function AccountMenu() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismiss(open, () => setOpen(false), [anchor], trigger);
  if (!user) return null;
  const name = user.displayName || `${user.firstName} ${user.lastName}`;
  return (
    <div className={styles.popoverAnchor} ref={anchor}>
      <IconButton
        ref={trigger}
        label={t('account.menu', { name })}
        icon={
          <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--pv-brand-text)' }}>
            {initials(user.firstName, user.lastName)}
          </span>
        }
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div className={styles.popover} role="menu" aria-label={t('account.menu', { name })}>
          <div className={styles.menuHeader}>
            <div className={styles.menuName}>{name}</div>
            <div className={styles.menuMeta}>
              {user.roles
                .map((r) => t(`roles.${r}` as 'roles.learner', { defaultValue: r }))
                .join(', ')}
            </div>
          </div>
          <Link
            role="menuitem"
            className={styles.menuItem}
            to={paths.settings}
            onClick={() => setOpen(false)}
          >
            <Settings size={16} aria-hidden="true" /> {t('account.profile')}
          </Link>
          <button
            role="menuitem"
            type="button"
            className={styles.menuItem}
            onClick={async () => {
              setOpen(false);
              await signOut();
              navigate(paths.signIn);
            }}
          >
            <LogOut size={16} aria-hidden="true" /> {t('account.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

export function TopNavigation() {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const links = NAV.map((item) => (
    <Link
      key={item.key}
      to={item.to}
      className={styles.navLink}
      aria-current={isNavActive(location.pathname, item.sections) ? 'page' : undefined}
      onClick={() => setMenuOpen(false)}
    >
      {t(`nav.${item.key}`)}
    </Link>
  ));
  return (
    <header className={styles.topbar}>
      <div className="pv-container">
        <div className={styles.topbarInner}>
          <Brand />
          <nav className={styles.nav} aria-label={t('nav.label')}>
            <div className={styles.navList}>{links}</div>
          </nav>
          <div className={styles.actions}>
            <GlobalSearch key={location.pathname} />
            <Notifications />
            <AccountMenu />
            <IconButton
              className={styles.menuButton}
              label={t('nav.label')}
              icon={menuOpen ? <X size={18} /> : <Menu size={18} />}
              aria-expanded={menuOpen}
              aria-controls="pv-mobile-nav"
              onClick={() => setMenuOpen((o) => !o)}
            />
          </div>
        </div>
        <nav
          id="pv-mobile-nav"
          className={styles.mobileNav}
          hidden={!menuOpen}
          aria-label={t('nav.label')}
        >
          <div className={`${styles.navList} ${styles.mobileNavList}`}>{links}</div>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useTranslation();
  const meta = useWorkspaceMeta();
  return (
    <footer className={styles.footer}>
      <div className={`pv-container ${styles.footerInner}`}>
        {/* AC-13: educational-use notice visible in the workspace */}
        <span>{meta.data?.educationalUseNotice ?? t('notice.footer')}</span>
        <nav aria-label={t('footer.label')} className={styles.footerLinks}>
          <Link to={paths.help}>{t('footer.help')}</Link>
          <Link to={paths.terms}>{t('footer.terms')}</Link>
          <Link to={`${paths.home}#safety`}>{t('footer.safety')}</Link>
          <Link to={paths.settings}>{t('footer.settings')}</Link>
        </nav>
        <span>{t('notice.contentVersion', { version: meta.data?.contentSetVersion ?? '—' })}</span>
      </div>
    </footer>
  );
}

/** Authenticated layout: top navigation, routed page, notice footer. */
export function AppShell() {
  const { t } = useTranslation();
  return (
    <div className={styles.shell}>
      <a href="#main" className="pv-skip-link">
        {t('skipToContent')}
      </a>
      <TopNavigation />
      <main id="main" className={styles.main} tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
