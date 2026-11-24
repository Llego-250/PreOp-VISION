import { useCallback } from 'react';
import { useBookmarks, useToggleBookmark } from '@/api/queries';

/** Bookmark state + toggle for structures (FR-044). Shared by Library and Learn. */
export function useBookmarkToggle() {
  const bookmarks = useBookmarks();
  const mutation = useToggleBookmark();
  const list = bookmarks.data?.results;

  const find = useCallback(
    (structureId: string) => list?.find((b) => b.structureId === structureId),
    [list],
  );

  const toggle = useCallback(
    (structureId: string) => {
      if (mutation.isPending) return;
      mutation.mutate({ structureId, bookmark: find(structureId) });
    },
    [find, mutation],
  );

  return {
    isBookmarked: (structureId: string) => Boolean(find(structureId)),
    toggle,
    isPending: (structureId: string) =>
      mutation.isPending && mutation.variables?.structureId === structureId,
    ready: bookmarks.isSuccess,
  };
}
