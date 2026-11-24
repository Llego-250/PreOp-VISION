/**
 * Contract tests: every mocked endpoint must parse through the same Zod schema
 * the app uses, and the server-side rules from the SRS must hold.
 */
import { describe, expect, it } from 'vitest';
import { anatomyApi, authApi, meApi, metaApi, modelApi, studyApi } from './endpoints';
import { ApiError } from './errors';
import { tokenStore } from './tokens';
import { DEMO_EMAIL } from '@/mocks/data/seed';
import { signInDemo } from '@/test/utils';

describe('API contract (mock)', () => {
  it('parses catalogue, manifest and study payloads', async () => {
    await signInDemo();
    await expect(metaApi.get()).resolves.toMatchObject({ maxNoteLength: 5000 });
    const systems = await anatomyApi.systems();
    expect(systems.results.map((s) => s.id)).toContain('digestive');
    const liver = await anatomyApi.structure('liver');
    expect(liver.relatedStructures.length).toBeGreaterThan(0);
    const tree = await anatomyApi.tree();
    expect(
      tree.systems.find((s) => s.id === 'digestive')?.structures.some((n) => n.id === 'liver'),
    ).toBe(true);
    const manifest = await modelApi.manifest('open-anatomy-3d-male');
    expect(manifest.components.length).toBeGreaterThanOrEqual(20);
    const profile = await studyApi.profile('prof-liver');
    expect(profile.sections.map((s) => s.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]); // FR-037
    const tour = await studyApi.tour('tour-liver');
    expect(tour.steps).toHaveLength(8);
    await expect(meApi.progress()).resolves.toMatchObject({ count: 6 });
    await expect(meApi.activity()).resolves.toBeTruthy();
    await expect(meApi.studyTime()).resolves.toMatchObject({ totalMinutes: 580 });
    await expect(studyApi.resources()).resolves.toBeTruthy();
    await expect(anatomyApi.terms('liver')).resolves.toHaveLength(5);
  });

  it('finds structures by approved synonym and hides unpublished ones (FR-006/007 / TC-05)', async () => {
    await signInDemo();
    const bySynonym = await anatomyApi.structures({ search: 'portal vein' });
    expect(bySynonym.results.map((s) => s.id)).toContain('hepatic-portal-vein');
    const drafts = await anatomyApi.structures({ search: 'lymph nodes' });
    expect(drafts.results.map((s) => s.id)).not.toContain('hepatic-lymph-nodes');
    await expect(anatomyApi.structure('hepatic-lymph-nodes')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('locks the account after five wrong passwords (TC-02)', async () => {
    const attempt = () =>
      authApi.login({ email: DEMO_EMAIL, password: 'wrong-password', rememberMe: false });
    for (let i = 0; i < 4; i += 1)
      await expect(attempt()).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(attempt()).rejects.toMatchObject({ code: 'ACCOUNT_LOCKED' });
  });

  it('rejects notes over 5,000 characters (FR-045 / TC-20)', async () => {
    await signInDemo();
    await expect(
      meApi.createNote({ structureId: 'liver', text: 'x'.repeat(5001) }),
    ).rejects.toMatchObject({ code: 'NOTE_TOO_LONG', status: 400 });
    await expect(
      meApi.createNote({ structureId: 'liver', text: 'x'.repeat(5000) }),
    ).resolves.toMatchObject({ structureId: 'liver' });
  });

  it("never exposes another user's notes (FR-044 / TC-19)", async () => {
    await signInDemo();
    const notesA = await meApi.notes();
    const noteId = notesA.results[0]!.id;
    tokenStore.clear();
    await authApi
      .register({
        firstName: 'Bea',
        lastName: 'Lee',
        email: 'b@example.org',
        password: 'another-long-pass',
        role: 'learner',
        termsAccepted: true,
      })
      .then(({ tokens }) => tokenStore.set(tokens));
    const notesB = await meApi.notes();
    expect(notesB.results).toHaveLength(0);
    await expect(meApi.updateNote(noteId, 'hijack')).rejects.toMatchObject({ status: 404 });
    await expect(meApi.deleteNote(noteId)).rejects.toBeInstanceOf(ApiError);
  });

  it('rejects section IDs from another profile (07-sequences 7b)', async () => {
    await signInDemo();
    await expect(
      meApi.saveProgress('prof-liver', { profileVersion: 3, reviewedSectionIds: ['heart-s01'] }),
    ).rejects.toMatchObject({ code: 'INVALID_SECTION_ID' });
    const saved = await meApi.saveProgress('prof-liver', {
      profileVersion: 3,
      reviewedSectionIds: ['liver-s01', 'liver-s02'],
    });
    expect(saved).toMatchObject({ reviewed: 2, total: 13, percent: 15 });
  });

  it('requires authentication for /users/me resources', async () => {
    await expect(meApi.bookmarks()).rejects.toMatchObject({ status: 401 });
  });
});
