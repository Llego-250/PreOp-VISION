/**
 * MSW handlers implementing the /api/v1 contract.
 * - Accounts, catalogue and manifest mirror the existing Django apps.
 * - Study, /users/me and [proposed] endpoints follow SRS §8.3 / frontend/README.md.
 * Rules enforced here are the same ones the real API must enforce server-side.
 */
import { http, HttpResponse, delay } from 'msw';
import { snakeizeKeys } from '@/api/case';
import openAnatomyManifest from './data/manifest.open-anatomy-3d-male.json';

/** Published model manifests by model_id (latest version each). */
const MANIFESTS: Record<string, { model_version: string }> = {
  [openAnatomyManifest.model_id]: openAnatomyManifest,
};
import {
  REVIEWER,
  REVIEW_DATE,
  structureById,
  structures,
  systemById,
  systems,
  type MockStructure,
} from './data/catalogue';
import { EDUCATIONAL_NOTICE, profileById, profiles } from './data/profiles';
import { learningResources, terms, tourById, tours } from './data/tours';
import type { MockUser } from './data/seed';
import { db, newId, persist } from './db';

const API = '*/api/v1';
const MAX_NOTE = 5000;
const MAX_FAILED_LOGINS = 5;
const FALLBACK = 'Not provided in this content set';

// --- helpers -------------------------------------------------------------------------
const json = (data: unknown, status = 200) =>
  HttpResponse.json(snakeizeKeys(data) as never, { status });
const error = (status: number, code: string, message: string, details: unknown = {}) =>
  HttpResponse.json({ error: { code, message, details } }, { status });

function page<T>(items: T[], request: Request) {
  const url = new URL(request.url);
  const size = Math.min(Number(url.searchParams.get('page_size') ?? 20) || 20, 100);
  const num = Math.max(Number(url.searchParams.get('page') ?? 1) || 1, 1);
  const results = items.slice((num - 1) * size, num * size);
  return {
    count: items.length,
    next: num * size < items.length ? `?page=${num + 1}` : null,
    previous: num > 1 ? `?page=${num - 1}` : null,
    results,
  };
}

function currentUser(request: Request): MockUser | null {
  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = token ? db.accessTokens[token] : undefined;
  return db.users.find((u) => u.id === userId) ?? null;
}

const unauthenticated = () =>
  error(401, 'AUTHENTICATION_REQUIRED', 'Authentication credentials were not provided.');

function issueTokens(userId: string) {
  const access = `mock-access-${newId('a')}`;
  const refresh = `mock-refresh-${newId('r')}`;
  db.accessTokens[access] = userId;
  db.refreshTokens[refresh] = userId;
  persist();
  return { access, refresh };
}

function serializeUser(u: MockUser) {
  const { password: _password, failedLoginAttempts: _failed, ...rest } = u;
  return rest;
}

const isPublished = (s: MockStructure | undefined): s is MockStructure =>
  Boolean(s && s.reviewState === 'published');
const fallback = (value: string) => (value.trim() ? value : FALLBACK);

function structureSummary(s: MockStructure) {
  return {
    id: s.id,
    name: s.name,
    slug: s.id,
    systemId: s.systemId,
    systemName: systemById.get(s.systemId)?.name ?? s.systemId,
    parentId: s.parentId,
    bodyRegion: s.bodyRegion,
    structureGroup: s.structureGroup,
    synonyms: s.synonyms,
    reviewState: s.reviewState,
    version: s.version,
    clinicalReviewer: REVIEWER,
    reviewDate: REVIEW_DATE,
    hasPublishedStudyProfile: profiles.some((p) => p.structureId === s.id),
  };
}

function progressView(record: (typeof db.progress)[number]) {
  const profile = profileById.get(record.profileId);
  if (!profile) return null;
  const total = profile.sections.length;
  const reviewed = record.reviewedSectionIds.length;
  return {
    profileId: profile.id,
    profileVersion: record.profileVersion,
    latestProfileVersion: profile.version,
    structureId: profile.structureId,
    structureName: profile.structureName,
    systemId: profile.systemId,
    systemName: profile.systemName,
    reviewedSectionIds: record.reviewedSectionIds,
    reviewed,
    total,
    percent: Math.round((reviewed / total) * 100),
    lastOpenedAt: record.lastOpenedAt,
  };
}

function bookmarkView(b: (typeof db.bookmarks)[number]) {
  const s = structureById.get(b.structureId);
  return {
    id: b.id,
    structureId: b.structureId,
    structureName: s?.name ?? b.structureId,
    systemId: s?.systemId ?? '',
    systemName: (s && systemById.get(s.systemId)?.name) ?? '',
    createdAt: b.createdAt,
  };
}

function noteView(n: (typeof db.notes)[number]) {
  return {
    id: n.id,
    structureId: n.structureId,
    structureName: structureById.get(n.structureId)?.name ?? n.structureId,
    text: n.text,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  };
}

const profileSummary = (p: (typeof profiles)[number]) => {
  const {
    subtitle: _s,
    overview: _o,
    sections: _sec,
    surroundings: _sur,
    layers: _l,
    hotspotIds: _h,
    presets: _p,
    tourIds: _t,
    educationalUseNotice: _e,
    ...summary
  } = p;
  return summary;
};
const tourSummary = (tour: (typeof tours)[number]) => {
  const { steps: _steps, presets: _presets, ...summary } = tour;
  return summary;
};

// --- handlers -------------------------------------------------------------------------
export const handlers = [
  // Meta [backend apps/common]
  http.get(`${API}/meta/`, () =>
    json({
      product: 'PreOp Vision',
      educationalUseNotice: EDUCATIONAL_NOTICE,
      missingContentFallback: FALLBACK,
      piiNoteWarning:
        'Do not enter patient-identifiable information. Notes are private, plain-text educational study aids (maximum 5,000 characters).',
      guestAccessEnabled: false,
      maxNoteLength: MAX_NOTE,
      contentSetVersion: '2.1',
    }),
  ),

  // Auth [backend apps/accounts]
  http.post(`${API}/auth/login/`, async ({ request }) => {
    await delay(250);
    const body = (await request.json()) as { email?: string; password?: string };
    const user = db.users.find(
      (u) => u.email.toLowerCase() === (body.email ?? '').trim().toLowerCase(),
    );
    if (user?.status === 'locked') {
      return error(
        403,
        'ACCOUNT_LOCKED',
        'This account is temporarily locked after repeated failed sign-in attempts.',
      );
    }
    if (!user || user.password !== body.password) {
      if (user) {
        user.failedLoginAttempts += 1;
        if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) user.status = 'locked';
        persist();
        if (user.status === 'locked') {
          return error(
            403,
            'ACCOUNT_LOCKED',
            'This account is temporarily locked after repeated failed sign-in attempts.',
          );
        }
      }
      return error(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    user.failedLoginAttempts = 0;
    persist();
    return json({ user: serializeUser(user), tokens: issueTokens(user.id) });
  }),

  http.post(`${API}/auth/register/`, async ({ request }) => {
    await delay(300);
    const body = (await request.json()) as Record<string, unknown>;
    const email = String(body.email ?? '')
      .trim()
      .toLowerCase();
    const details: Record<string, string[]> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) details.email = ['Enter a valid email address.'];
    else if (db.users.some((u) => u.email === email))
      details.email = ['An account with this email already exists.'];
    if (!String(body.first_name ?? '').trim()) details.first_name = ['This field is required.'];
    if (!String(body.last_name ?? '').trim()) details.last_name = ['This field is required.'];
    if (String(body.password ?? '').length < 12)
      details.password = ['This password is too short. It must contain at least 12 characters.'];
    if (!['learner', 'clinician', 'educator'].includes(String(body.role ?? 'learner'))) {
      return error(403, 'ROLE_NOT_SELF_ASSIGNABLE', 'This role cannot be self-assigned.');
    }
    if (Object.keys(details).length)
      return error(400, 'VALIDATION_ERROR', 'Request validation failed.', details);
    if (body.terms_accepted !== true)
      return error(400, 'TERMS_REQUIRED', 'You must accept the educational-use terms.');
    const now = new Date().toISOString();
    const user: MockUser = {
      id: newId('u'),
      email,
      password: String(body.password),
      firstName: String(body.first_name).trim(),
      lastName: String(body.last_name).trim(),
      displayName: `${String(body.first_name).trim()} ${String(body.last_name).trim()}`,
      institution: '',
      status: 'active',
      roles: [String(body.role ?? 'learner')],
      learnerLevelPreference: 'intermediate',
      defaultViewPreference: 'anterior_full_body',
      showCoverageInTree: true,
      reduceMotion: false,
      notifyContentUpdates: true,
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    persist();
    return json({ user: serializeUser(user), tokens: issueTokens(user.id) }, 201);
  }),

  http.post(`${API}/auth/token/refresh/`, async ({ request }) => {
    const body = (await request.json()) as { refresh?: string };
    const userId = body.refresh ? db.refreshTokens[body.refresh] : undefined;
    if (!userId) return error(401, 'TOKEN_REVOKED', 'Token is invalid or expired');
    delete db.refreshTokens[body.refresh as string]; // rotation + blacklist
    return json(issueTokens(userId));
  }),

  http.post(`${API}/auth/logout/`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { refresh?: string };
    if (body.refresh) delete db.refreshTokens[body.refresh];
    const token = request.headers.get('authorization')?.slice(7);
    if (token) delete db.accessTokens[token];
    persist();
    return json({ detail: 'Signed out successfully.' });
  }),

  http.get(`${API}/users/me/`, ({ request }) => {
    const user = currentUser(request);
    return user ? json(serializeUser(user)) : unauthenticated();
  }),

  http.patch(`${API}/users/me/`, async ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const body = (await request.json()) as Record<string, unknown>;
    const editable: Record<string, keyof MockUser> = {
      first_name: 'firstName',
      last_name: 'lastName',
      display_name: 'displayName',
      institution: 'institution',
      learner_level_preference: 'learnerLevelPreference',
      default_view_preference: 'defaultViewPreference',
      show_coverage_in_tree: 'showCoverageInTree',
      reduce_motion: 'reduceMotion',
      notify_content_updates: 'notifyContentUpdates',
    };
    for (const [key, field] of Object.entries(editable)) {
      if (key in body) (user as unknown as Record<string, unknown>)[field] = body[key];
    }
    user.updatedAt = new Date().toISOString();
    persist();
    return json(serializeUser(user));
  }),

  http.delete(`${API}/users/me/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    // §11.3: notes are always hard-deleted with the account.
    db.notes = db.notes.filter((n) => n.userId !== user.id);
    db.bookmarks = db.bookmarks.filter((b) => b.userId !== user.id);
    db.progress = db.progress.filter((p) => p.userId !== user.id);
    db.activity = db.activity.filter((a) => a.userId !== user.id);
    db.users = db.users.filter((u) => u.id !== user.id);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${API}/users/me/change-password/`, async ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const body = (await request.json()) as { current_password?: string; new_password?: string };
    if (body.current_password !== user.password)
      return error(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
    if ((body.new_password ?? '').length < 12) {
      return error(400, 'VALIDATION_ERROR', 'Request validation failed.', {
        new_password: ['Use at least 12 characters.'],
      });
    }
    user.password = body.new_password as string;
    persist();
    return json({ detail: 'Password updated successfully.' });
  }),

  // Catalogue [backend apps/anatomy]
  http.get(`${API}/anatomy/systems/`, ({ request }) =>
    json(
      page(
        systems.map((s) => ({
          ...s,
          publicationStatus: 'published',
          publishedStructureCount: structures.filter((x) => x.systemId === s.id && isPublished(x))
            .length,
        })),
        request,
      ),
    ),
  ),

  http.get(`${API}/anatomy/structures/`, async ({ request }) => {
    await delay(120);
    const url = new URL(request.url);
    const term = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const system = url.searchParams.get('system');
    const parent = url.searchParams.get('parent');
    const region = url.searchParams.get('body_region');
    const results = structures
      .filter(isPublished) // FR-007: never drafts or retired records
      .filter((s) => !system || s.systemId === system)
      .filter((s) => !parent || (parent === 'root' ? s.parentId === null : s.parentId === parent))
      .filter((s) => !region || s.bodyRegion.toLowerCase() === region.toLowerCase())
      .filter((s) => {
        if (!term) return true;
        const systemName = systemById.get(s.systemId)?.name.toLowerCase() ?? '';
        return (
          s.name.toLowerCase().includes(term) ||
          s.synonyms.some((syn) => syn.toLowerCase().includes(term)) ||
          systemName.includes(term)
        );
      })
      .sort((a, b) => {
        const order =
          (systemById.get(a.systemId)?.displayOrder ?? 0) -
          (systemById.get(b.systemId)?.displayOrder ?? 0);
        return order || a.name.localeCompare(b.name);
      })
      .map(structureSummary);
    return json(page(results, request));
  }),

  http.get(`${API}/anatomy/structures/:id/`, ({ params }) => {
    const s = structureById.get(String(params.id));
    if (!isPublished(s))
      return error(404, 'NOT_FOUND', 'Published anatomical structure not found.');
    const components = (openAnatomyManifest.components as { anatomy_id: string }[]).filter(
      (c) => c.anatomy_id === s.id,
    );
    return json({
      ...structureSummary(s),
      description: fallback(s.description),
      location: fallback(s.location),
      function: fallback(s.function),
      relatedStructures: s.relations
        .filter((r) => isPublished(structureById.get(r.targetId)))
        .map((r, i) => ({
          id: `${s.id}-rel-${i}`,
          relationType: r.type,
          targetId: r.targetId,
          targetName: structureById.get(r.targetId)?.name ?? r.targetId,
          notes: r.notes ?? '',
        })),
      incomingRelations: structures
        .filter(isPublished)
        .flatMap((src) =>
          src.relations
            .filter((r) => r.targetId === s.id)
            .map((r, i) => ({
              id: `${src.id}-in-${i}`,
              relationType: r.type,
              sourceId: src.id,
              sourceName: src.name,
              notes: r.notes ?? '',
            })),
        ),
      children: structures
        .filter((c) => c.parentId === s.id && isPublished(c))
        .map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.id,
          bodyRegion: c.bodyRegion,
          structureGroup: c.structureGroup,
          version: c.version,
        })),
      modelComponents: components,
      educationalUseNotice: EDUCATIONAL_NOTICE,
    });
  }),

  http.get(`${API}/anatomy/tree/`, () => {
    const published = structures.filter(isPublished);
    const node = (s: MockStructure): unknown => ({
      id: s.id,
      name: s.name,
      slug: s.id,
      bodyRegion: s.bodyRegion,
      structureGroup: s.structureGroup,
      version: s.version,
      children: published
        .filter((c) => c.parentId === s.id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(node),
    });
    return json({
      systems: systems.map((sys) => ({
        id: sys.id,
        name: sys.name,
        description: sys.description,
        displayOrder: sys.displayOrder,
        structures: published
          .filter(
            (s) =>
              s.systemId === sys.id &&
              (s.parentId === null || !isPublished(structureById.get(s.parentId))),
          )
          .map(node),
      })),
    });
  }),

  http.get(`${API}/anatomy/terms/`, ({ request }) => {
    const structure = new URL(request.url).searchParams.get('structure');
    const relevant = terms.filter(
      (t) =>
        !structure ||
        t.structureId === structure ||
        structureById.get(t.structureId)?.parentId === structure,
    );
    return json(relevant);
  }),

  // Model manifest [backend apps/assets] — already snake_case on disk.
  http.get(`${API}/models/:modelId/manifest/`, ({ params, request }) => {
    const version = new URL(request.url).searchParams.get('version');
    const manifest = MANIFESTS[String(params.modelId)];
    if (!manifest || (version && version !== manifest.model_version)) {
      return error(404, 'NOT_FOUND', 'Published model manifest not found.');
    }
    return HttpResponse.json(manifest);
  }),

  // Study [SRS §8.3]
  http.get(`${API}/study-profiles/`, ({ request }) => {
    const url = new URL(request.url);
    const structure = url.searchParams.get('structure');
    const system = url.searchParams.get('system');
    const list = profiles
      .filter(
        (p) => (!structure || p.structureId === structure) && (!system || p.systemId === system),
      )
      .map(profileSummary);
    return json(page(list, request));
  }),
  http.get(`${API}/study-profiles/:id/`, ({ params }) => {
    const profile = profileById.get(String(params.id));
    return profile ? json(profile) : error(404, 'NOT_FOUND', 'Published study profile not found.');
  }),
  http.get(`${API}/tours/`, ({ request }) => {
    const structure = new URL(request.url).searchParams.get('structure');
    return json(
      page(
        tours.filter((t) => !structure || t.structureId === structure).map(tourSummary),
        request,
      ),
    );
  }),
  http.get(`${API}/tours/:id/`, ({ params }) => {
    const tour = tourById.get(String(params.id));
    return tour ? json(tour) : error(404, 'NOT_FOUND', 'Published guided tour not found.');
  }),
  http.get(`${API}/learning-resources/`, ({ request }) => json(page(learningResources, request))),

  // /users/me — scoped to the authenticated user only; never accepts a user ID.
  http.get(`${API}/users/me/study-progress/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const list = db.progress
      .filter((p) => p.userId === user.id)
      .map(progressView)
      .filter(Boolean);
    return json(page(list, request));
  }),
  http.put(`${API}/users/me/study-progress/:profileId/`, async ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const profile = profileById.get(String(params.profileId));
    if (!profile) return error(404, 'PROFILE_NOT_PUBLISHED', 'Study profile is not published.');
    const body = (await request.json()) as {
      profile_version?: number;
      reviewed_section_ids?: string[];
    };
    if (body.profile_version !== profile.version) {
      return error(
        409,
        'PROFILE_VERSION_MISMATCH',
        'A newer version of this study profile has been published.',
      );
    }
    const valid = new Set(profile.sections.map((s) => s.id));
    const ids = [...new Set(body.reviewed_section_ids ?? [])];
    if (ids.some((id) => !valid.has(id)))
      return error(
        400,
        'INVALID_SECTION_ID',
        'One or more section IDs do not belong to this profile.',
      );
    let record = db.progress.find((p) => p.userId === user.id && p.profileId === profile.id);
    const previous = new Set(record?.reviewedSectionIds ?? []);
    if (!record) {
      record = {
        userId: user.id,
        profileId: profile.id,
        profileVersion: profile.version,
        reviewedSectionIds: [],
        lastOpenedAt: null,
      };
      db.progress.push(record);
    }
    record.profileVersion = profile.version;
    record.reviewedSectionIds = profile.sections.filter((s) => ids.includes(s.id)).map((s) => s.id);
    record.lastOpenedAt = new Date().toISOString();
    const added = profile.sections.find((s) => ids.includes(s.id) && !previous.has(s.id));
    if (added) {
      db.activity.unshift({
        id: newId('act'),
        userId: user.id,
        kind: ids.length === profile.sections.length ? 'completed_profile' : 'studied',
        title: `${profile.structureName} · ${added.title}`,
        detail:
          ids.length === profile.sections.length
            ? 'Studied · Completed profile'
            : 'Studied · Marked reviewed',
        occurredAt: new Date().toISOString(),
        target: { type: 'profile_section', id: profile.id, sectionId: added.id },
      });
    }
    persist();
    return json(progressView(record));
  }),

  http.get(`${API}/users/me/bookmarks/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    return json(page(db.bookmarks.filter((b) => b.userId === user.id).map(bookmarkView), request));
  }),
  http.post(`${API}/users/me/bookmarks/`, async ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const { structure_id: structureId } = (await request.json()) as { structure_id?: string };
    if (!isPublished(structureById.get(structureId ?? '')))
      return error(404, 'NOT_FOUND', 'Published anatomical structure not found.');
    if (db.bookmarks.some((b) => b.userId === user.id && b.structureId === structureId)) {
      return error(409, 'DUPLICATE_BOOKMARK', 'This structure is already bookmarked.');
    }
    const bookmark = {
      id: newId('bm'),
      userId: user.id,
      structureId: structureId as string,
      createdAt: new Date().toISOString(),
    };
    db.bookmarks.unshift(bookmark);
    persist();
    return json(bookmarkView(bookmark), 201);
  }),
  http.delete(`${API}/users/me/bookmarks/:id/`, ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const index = db.bookmarks.findIndex((b) => b.id === params.id && b.userId === user.id);
    if (index < 0) return error(404, 'NOT_FOUND', 'Not found.'); // never reveals other users' data
    db.bookmarks.splice(index, 1);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API}/users/me/notes/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    return json(
      page(
        db.notes
          .filter((n) => n.userId === user.id)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map(noteView),
        request,
      ),
    );
  }),
  http.post(`${API}/users/me/notes/`, async ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const body = (await request.json()) as { structure_id?: string; text?: string };
    const text = body.text ?? '';
    if (text.length > MAX_NOTE)
      return error(
        400,
        'NOTE_TOO_LONG',
        `Notes are limited to ${MAX_NOTE.toLocaleString('en')} characters.`,
      );
    if (!text.trim())
      return error(400, 'VALIDATION_ERROR', 'Request validation failed.', {
        text: ['This field may not be blank.'],
      });
    if (!isPublished(structureById.get(body.structure_id ?? '')))
      return error(404, 'NOT_FOUND', 'Published anatomical structure not found.');
    const now = new Date().toISOString();
    const note = {
      id: newId('note'),
      userId: user.id,
      structureId: body.structure_id as string,
      text,
      createdAt: now,
      updatedAt: now,
    };
    db.notes.unshift(note);
    persist();
    return json(noteView(note), 201);
  }),
  http.patch(`${API}/users/me/notes/:id/`, async ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const note = db.notes.find((n) => n.id === params.id && n.userId === user.id);
    if (!note) return error(404, 'NOT_FOUND', 'Not found.');
    const { text = '' } = (await request.json()) as { text?: string };
    if (text.length > MAX_NOTE)
      return error(
        400,
        'NOTE_TOO_LONG',
        `Notes are limited to ${MAX_NOTE.toLocaleString('en')} characters.`,
      );
    note.text = text;
    note.updatedAt = new Date().toISOString();
    persist();
    return json(noteView(note));
  }),
  http.delete(`${API}/users/me/notes/:id/`, ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const index = db.notes.findIndex((n) => n.id === params.id && n.userId === user.id);
    if (index < 0) return error(404, 'NOT_FOUND', 'Not found.');
    db.notes.splice(index, 1);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),

  // [proposed]
  http.get(`${API}/users/me/activity/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const list = db.activity
      .filter((a) => a.userId === user.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .map(({ userId: _u, ...rest }) => rest);
    return json(page(list, request));
  }),
  http.delete(`${API}/users/me/activity/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    db.activity = db.activity.filter((a) => a.userId !== user.id);
    persist();
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/users/me/study-time/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const days = user.id === db.users[0]?.id ? db.studyDays : [];
    return json({
      totalMinutes: days.reduce((sum, d) => sum + d.minutes, 0),
      organCount: days.length ? 4 : 0,
      days,
    });
  }),
  http.get(`${API}/users/me/recommendations/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    return json(
      db.recommendations.filter((r) => r.userId === user.id).map(({ userId: _u, ...rest }) => rest),
    );
  }),

  // Surgical Simulation [SRS v2.1 SIM-007]
  http.get(`${API}/simulation/benchmarks/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const procedureId = new URL(request.url).searchParams.get('procedure_id') ?? 'open-appendectomy';
    return json({
      procedureId,
      configVersion: '1.0.0',
      referenceRunCount: 0,
      benchmark: {
        source: 'PreOp Vision seeded instructor reference profile (v1.0)',
        overallScore: 90,
        durationSeconds: 180,
        pathLengthM: 2.4,
        movementCount: 32,
        maxBloodLossMl: 65,
        criticalErrors: 0,
      },
    });
  }),
  http.get(`${API}/users/me/simulation-runs/`, ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    return json(page(mockSimRuns.filter((r) => r.userId === user.id).map(({ userId: _u, ...r }) => r), request));
  }),
  http.post(`${API}/users/me/simulation-runs/`, async ({ request }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const body = (await request.json()) as Record<string, unknown>;
    const record = {
      id: newId('sim'),
      userId: user.id,
      procedureId: String(body.procedure_id ?? 'open-appendectomy'),
      configVersion: String(body.config_version ?? '1.0.0'),
      caseSeverity: String(body.case_severity ?? 'uncomplicated'),
      inputMode: String(body.input_mode ?? 'mouse'),
      durationSeconds: Number(body.duration_seconds ?? 0),
      completedSteps: Number(body.completed_steps ?? 0),
      totalSteps: Number(body.total_steps ?? 8),
      assistedSteps: Number(body.assisted_steps ?? 0),
      stepsInOrder: Boolean(body.steps_in_order ?? true),
      antibioticGiven: Boolean(body.antibiotic_given ?? true),
      estimatedBloodLossMl: Number(body.estimated_blood_loss_ml ?? 0),
      peakAtlsClass: Number(body.peak_atls_class ?? 1),
      finalSimulatedStatus: String(body.final_simulated_status ?? 'stable'),
      scenarioOutcome: String(body.scenario_outcome ?? 'uncomplicated_completion'),
      overallScore: Number(body.overall_score ?? 0),
      subscores: (body.subscores as Record<string, number | null>) ?? {
        safety: 0,
        procedure: 0,
        efficiency: 0,
        dexterity: 0,
        outcome: 0,
      },
      motionMetrics: (body.motion_metrics as Record<string, unknown>) ?? {},
      criticalErrors: (body.critical_errors as Record<string, unknown>[]) ?? [],
      vitalsSummary: (body.vitals_summary as Record<string, unknown>) ?? {},
      isReferenceRun: false,
      createdAt: new Date().toISOString(),
    };
    mockSimRuns.unshift(record);
    const { userId: _u, ...publicRecord } = record;
    return json(publicRecord, 201);
  }),
  http.delete(`${API}/users/me/simulation-runs/:runId/`, ({ request, params }) => {
    const user = currentUser(request);
    if (!user) return unauthenticated();
    const idx = mockSimRuns.findIndex((r) => r.id === String(params.runId) && r.userId === user.id);
    if (idx === -1) return error(404, 'NOT_FOUND', 'Simulation run not found.');
    mockSimRuns.splice(idx, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];

const mockSimRuns: Array<{
  id: string;
  userId: string;
  procedureId: string;
  configVersion: string;
  caseSeverity: string;
  inputMode: string;
  durationSeconds: number;
  completedSteps: number;
  totalSteps: number;
  assistedSteps: number;
  stepsInOrder: boolean;
  antibioticGiven: boolean;
  estimatedBloodLossMl: number;
  peakAtlsClass: number;
  finalSimulatedStatus: string;
  scenarioOutcome: string;
  overallScore: number;
  subscores: Record<string, number | null>;
  motionMetrics: Record<string, unknown>;
  criticalErrors: Record<string, unknown>[];
  vitalsSummary: Record<string, unknown>;
  isReferenceRun: boolean;
  createdAt: string;
}> = [];
