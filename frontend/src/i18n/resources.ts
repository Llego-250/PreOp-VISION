import common from './locales/en/common.json';
import auth from './locales/en/auth.json';
import landing from './locales/en/landing.json';
import dashboard from './locales/en/dashboard.json';
import explorer from './locales/en/explorer.json';
import study from './locales/en/study.json';
import library from './locales/en/library.json';
import learn from './locales/en/learn.json';
import bookmarks from './locales/en/bookmarks.json';
import settings from './locales/en/settings.json';
import info from './locales/en/info.json';

export const defaultNS = 'common';

/** All UI strings are externalised here (NFR-014). Add a locale by adding a sibling folder. */
export const resources = {
  en: {
    common,
    auth,
    landing,
    dashboard,
    explorer,
    study,
    library,
    learn,
    bookmarks,
    settings,
    info,
  },
} as const;
