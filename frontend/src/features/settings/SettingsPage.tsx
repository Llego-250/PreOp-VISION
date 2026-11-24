import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  Bell,
  Download,
  Eye,
  Lock,
  LogOut,
  SlidersHorizontal,
  User as UserIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paths } from '@/app/paths';
import { Button, Card, PageTitle } from '@/components/ui';
import { useSession } from '@/features/auth/session';
import { CoverageCard, DataCard, SecurityCard } from './AccountCards';
import { PreferencesCard } from './PreferencesCard';
import { ProfileCard } from './ProfileCard';
import styles from './Settings.module.css';

const SECTIONS = [
  { id: 'profile', key: 'profile', Icon: UserIcon },
  { id: 'study-preferences', key: 'studyPreferences', Icon: SlidersHorizontal },
  { id: 'viewer', key: 'viewer', Icon: Eye },
  { id: 'notifications', key: 'notifications', Icon: Bell },
  { id: 'security', key: 'security', Icon: Lock },
  { id: 'your-data', key: 'yourData', Icon: Download },
] as const;

function SettingsNav() {
  const { t } = useTranslation('settings');
  const location = useLocation();
  const navigate = useNavigate();
  const signOut = useSession((s) => s.signOut);
  const active = location.hash.replace('#', '') || 'profile';

  return (
    <Card as="nav" padding="sm" className={styles.nav} aria-label={t('nav.label')}>
      <ul className={styles.navList}>
        {SECTIONS.map(({ id, key, Icon }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className={styles.navLink}
              aria-current={active === id ? 'location' : undefined}
            >
              <Icon size={15} aria-hidden="true" /> {t(`nav.${key}`)}
            </a>
          </li>
        ))}
      </ul>
      <Button
        block
        size="sm"
        iconLeft={<LogOut size={14} />}
        onClick={async () => {
          await signOut();
          navigate(paths.signIn);
        }}
      >
        {t('nav.signOut')}
      </Button>
    </Card>
  );
}

/** Profile & settings (08-screen-flow /settings). */
export function SettingsPage() {
  const { t } = useTranslation('settings');
  const user = useSession((s) => s.user);
  const [status, setStatus] = useState('');

  if (!user) return null; // RequireAuth guarantees a user; this only guards the sign-out transition.

  return (
    <div className={`pv-container ${styles.page}`}>
      <PageTitle light={t('title.light')} strong={t('title.strong')} />
      <div className={styles.layout}>
        <SettingsNav />
        <div className={styles.column}>
          <ProfileCard key={user.id} user={user} onStatus={setStatus} />
          <PreferencesCard user={user} onStatus={setStatus} />
        </div>
        <div className={`${styles.column} ${styles.rightColumn}`}>
          <CoverageCard />
          <SecurityCard onStatus={setStatus} />
          <DataCard onStatus={setStatus} />
        </div>
      </div>
      <p role="status" aria-live="polite" className="visually-hidden">
        {status}
      </p>
    </div>
  );
}
