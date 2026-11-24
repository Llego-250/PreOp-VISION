import { Bookmark as BookmarkIcon, Box, FileText, Quote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bookmark, StudyNote } from '@/api/schemas';
import { OrganIcon, structureIcon } from '@/components/icons/OrganIcon';
import { Card, IconButton } from '@/components/ui';
import { formatRelative } from '@/lib/format';
import styles from './Bookmarks.module.css';

interface BookmarkCardProps {
  bookmark: Bookmark;
  note: StudyNote | undefined;
  /** Set when the structure has no component in the loaded model. */
  textOnlyVersion: string | null;
  removing: boolean;
  onRemove: () => void;
  onOpen: () => void;
}

export function BookmarkCard({
  bookmark,
  note,
  textOnlyVersion,
  removing,
  onRemove,
  onOpen,
}: BookmarkCardProps) {
  const { t } = useTranslation('bookmarks');
  const { t: tc } = useTranslation();

  return (
    <Card as="li" padding="md" className={styles.card}>
      <div className={styles.cardTop}>
        <span className={styles.iconTile} aria-hidden="true">
          <OrganIcon
            name={structureIcon(bookmark.structureId, undefined, bookmark.systemId)}
            size={18}
          />
        </span>
        <IconButton
          className={styles.cardAction}
          size="sm"
          label={tc('actions.removeBookmark', { name: bookmark.structureName })}
          icon={<BookmarkIcon size={15} fill="currentColor" />}
          pressed
          disabled={removing}
          onClick={onRemove}
          style={{ color: 'var(--pv-brand)' }}
        />
      </div>
      <div>
        {/* Stretched button: the whole card opens the structure, the bookmark toggle stays separate. */}
        <button
          type="button"
          className={styles.cardName}
          onClick={onOpen}
          aria-label={t('card.open', { name: bookmark.structureName })}
        >
          {bookmark.structureName}
        </button>
        <p className={styles.cardMeta}>
          {t('card.meta', {
            system: bookmark.systemName,
            when: formatRelative(bookmark.createdAt),
          })}
        </p>
      </div>
      <div className={styles.noteBox}>
        {note ? (
          <>
            <Quote size={13} aria-hidden="true" />
            <span className={styles.noteQuote}>
              <span className="visually-hidden">{t('card.noteLabel')}: </span>“{note.text}”
            </span>
          </>
        ) : textOnlyVersion ? (
          <>
            <Box size={13} aria-hidden="true" />
            <span>{t('card.textOnly', { version: textOnlyVersion })}</span>
          </>
        ) : (
          <>
            <FileText size={13} aria-hidden="true" />
            <span>{t('card.noNote')}</span>
          </>
        )}
      </div>
    </Card>
  );
}
