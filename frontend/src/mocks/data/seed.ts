/**
 * Seed state for the demo learner. Generic demo identity only — no real person.
 * Timestamps are generated relative to "now" so Today/Yesterday groupings work.
 */
import type { Activity } from '@/api/schemas';
import { profiles } from './profiles';

import { DEMO_EMAIL, DEMO_PASSWORD } from '../demoCredentials';

export { DEMO_EMAIL, DEMO_PASSWORD };

export interface MockUser {
  id: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  displayName: string;
  institution: string;
  status: 'active' | 'locked';
  roles: string[];
  learnerLevelPreference: string;
  defaultViewPreference: string;
  showCoverageInTree: boolean;
  reduceMotion: boolean;
  notifyContentUpdates: boolean;
  failedLoginAttempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface MockProgress {
  userId: string;
  profileId: string;
  profileVersion: number;
  reviewedSectionIds: string[];
  lastOpenedAt: string | null;
}

export interface MockBookmark {
  id: string;
  userId: string;
  structureId: string;
  createdAt: string;
}

export interface MockNote {
  id: string;
  userId: string;
  structureId: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface MockActivity extends Activity {
  userId: string;
}

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const atToday = (h: number, m: number, daysBack = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysBack);
  d.setHours(h, m, 0, 0);
  // Never in the future: clamp to a minute ago.
  return d.getTime() > Date.now() ? ago(1 + daysBack * 1440) : d.toISOString();
};

const sectionIds = (profileId: string, count: number) =>
  (profiles.find((p) => p.id === profileId)?.sections ?? []).slice(0, count).map((s) => s.id);

export function createSeed() {
  const demoUserId = 'u-demo-learner';
  const users: MockUser[] = [
    {
      id: demoUserId,
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      firstName: 'Alex',
      lastName: 'Sato',
      displayName: 'Alex Sato',
      institution: '',
      status: 'active',
      roles: ['learner'],
      learnerLevelPreference: 'intermediate',
      defaultViewPreference: 'anterior_full_body',
      showCoverageInTree: true,
      reduceMotion: false,
      notifyContentUpdates: true,
      failedLoginAttempts: 0,
      createdAt: ago(60 * 24 * 40),
      updatedAt: ago(60 * 24 * 2),
    },
  ];

  const progress: MockProgress[] = [
    // Liver: started on profile v2; v3 is now published → "newer version" notice (§6.4).
    {
      userId: demoUserId,
      profileId: 'prof-liver',
      profileVersion: 2,
      reviewedSectionIds: sectionIds('prof-liver', 8),
      lastOpenedAt: ago(120),
    },
    {
      userId: demoUserId,
      profileId: 'prof-heart',
      profileVersion: 2,
      reviewedSectionIds: sectionIds('prof-heart', 13),
      lastOpenedAt: ago(60 * 24),
    },
    {
      userId: demoUserId,
      profileId: 'prof-kidney',
      profileVersion: 1,
      reviewedSectionIds: sectionIds('prof-kidney', 5),
      lastOpenedAt: ago(60 * 24 * 2),
    },
    {
      userId: demoUserId,
      profileId: 'prof-stomach',
      profileVersion: 1,
      reviewedSectionIds: sectionIds('prof-stomach', 3),
      lastOpenedAt: ago(60 * 24 * 6),
    },
    {
      userId: demoUserId,
      profileId: 'prof-lung-left',
      profileVersion: 1,
      reviewedSectionIds: sectionIds('prof-lung-left', 10),
      lastOpenedAt: ago(60 * 24 * 9),
    },
    {
      userId: demoUserId,
      profileId: 'prof-gallbladder',
      profileVersion: 1,
      reviewedSectionIds: sectionIds('prof-gallbladder', 3),
      lastOpenedAt: ago(60 * 24 * 12),
    },
  ];

  const bookmarks: MockBookmark[] = [
    { id: 'bm-1', userId: demoUserId, structureId: 'liver', createdAt: ago(120) },
    { id: 'bm-2', userId: demoUserId, structureId: 'hepatic-portal-vein', createdAt: ago(60 * 24) },
    {
      id: 'bm-3',
      userId: demoUserId,
      structureId: 'left-anterior-descending-artery',
      createdAt: ago(60 * 24 * 2),
    },
    { id: 'bm-4', userId: demoUserId, structureId: 'renal-hilum', createdAt: ago(60 * 24 * 6) },
    { id: 'bm-5', userId: demoUserId, structureId: 'cystic-artery', createdAt: ago(60 * 24 * 9) },
    {
      id: 'bm-6',
      userId: demoUserId,
      structureId: 'hepatic-branch-of-vagus',
      createdAt: ago(60 * 24 * 12),
    },
  ];

  const notes: MockNote[] = [
    {
      id: 'note-1',
      userId: demoUserId,
      structureId: 'liver',
      text: 'Check for replaced RHA behind the portal vein before reviewing the hepatocystic triangle.',
      createdAt: ago(200),
      updatedAt: ago(120),
    },
    {
      id: 'note-2',
      userId: demoUserId,
      structureId: 'hepatic-portal-vein',
      text: 'Formed by SMV + splenic vein behind pancreatic neck.',
      createdAt: ago(60 * 24),
      updatedAt: ago(60 * 24),
    },
    {
      id: 'note-3',
      userId: demoUserId,
      structureId: 'renal-hilum',
      text: 'Order front to back: vein, artery, pelvis.',
      createdAt: ago(60 * 24 * 6),
      updatedAt: ago(60 * 24 * 6),
    },
  ];

  const activity: MockActivity[] = [
    {
      id: 'act-1',
      userId: demoUserId,
      kind: 'studied',
      title: 'Liver · Arterial supply',
      detail: 'Studied · Marked reviewed',
      occurredAt: atToday(10, 42),
      target: { type: 'profile_section', id: 'prof-liver', sectionId: 'liver-s05' },
    },
    {
      id: 'act-2',
      userId: demoUserId,
      kind: 'tour',
      title: 'Hepatobiliary walkthrough',
      detail: 'Guided tour · Steps 1–4',
      occurredAt: atToday(10, 15),
      target: { type: 'tour', id: 'tour-liver', sectionId: null },
    },
    {
      id: 'act-3',
      userId: demoUserId,
      kind: 'viewed',
      title: 'Gallbladder',
      detail: 'Viewed · Explorer',
      occurredAt: atToday(9, 50),
      target: { type: 'structure', id: 'gallbladder', sectionId: null },
    },
    {
      id: 'act-4',
      userId: demoUserId,
      kind: 'completed_profile',
      title: 'Heart · Key facts summary',
      detail: 'Studied · Completed profile',
      occurredAt: atToday(17, 20, 1),
      target: { type: 'profile_section', id: 'prof-heart', sectionId: 'heart-s12' },
    },
    {
      id: 'act-5',
      userId: demoUserId,
      kind: 'searched',
      title: '“coronary sinus”',
      detail: 'Searched · 1 result',
      occurredAt: atToday(16, 5, 1),
      target: { type: 'search', id: 'coronary sinus', sectionId: null },
    },
    {
      id: 'act-6',
      userId: demoUserId,
      kind: 'viewed',
      title: 'Right kidney',
      detail: 'Viewed · 3D viewer · Renal hilum preset',
      occurredAt: atToday(16, 30, 3),
      target: { type: 'structure', id: 'kidney-right', sectionId: null },
    },
  ];

  // Last seven days, oldest first; minutes total 580 (9 h 40 m) across 4 organs.
  const minutes = [80, 100, 55, 90, 30, 75, 150];
  const studyDays = minutes.map((m, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { date: d.toISOString().slice(0, 10), minutes: m };
  });

  const recommendations = [
    {
      id: 'rec-1',
      userId: demoUserId,
      kind: 'profile' as const,
      targetId: 'prof-kidney',
      structureId: 'kidney-right',
      title: 'Kidney — study profile',
      meta: 'Intermediate · ~45 min',
    },
    {
      id: 'rec-2',
      userId: demoUserId,
      kind: 'tour' as const,
      targetId: 'tour-pancreas',
      structureId: 'pancreas',
      title: 'Pancreas — guided tour',
      meta: '9 steps · unscored',
    },
  ];

  return { users, progress, bookmarks, notes, activity, studyDays, recommendations };
}

export type MockDb = ReturnType<typeof createSeed> & {
  /** token → userId */
  accessTokens: Record<string, string>;
  refreshTokens: Record<string, string>;
};
