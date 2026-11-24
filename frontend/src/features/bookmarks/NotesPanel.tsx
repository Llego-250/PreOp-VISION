import { useId, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDeleteNote, useNotes, useSaveNote, useWorkspaceMeta } from '@/api/queries';
import { ErrorCode, isApiError } from '@/api/errors';
import type { StudyNote } from '@/api/schemas';
import { OrganIcon, structureIcon } from '@/components/icons/OrganIcon';
import { Button, Card, EmptyState, ErrorState, Notice, Skeleton, TextArea } from '@/components/ui';
import { formatRelative } from '@/lib/format';
import { useOpenStructure } from './navigation';
import { useFocusOnMount } from './useFocusOnMount';
import styles from './Bookmarks.module.css';

const DEFAULT_MAX = 5000;
const DEFAULT_PII =
  'Do not enter patient-identifiable information. Notes are private, plain-text educational study aids (maximum 5,000 characters).';

/** Note editor with the FR-045 patient-data notice and the 5,000-character limit (TC-20). */
export function NoteEditor({
  note,
  onDone,
  onStatus,
}: {
  note: StudyNote;
  onDone: () => void;
  onStatus: (message: string) => void;
}) {
  const { t } = useTranslation('bookmarks');
  const { t: tc } = useTranslation();
  const meta = useWorkspaceMeta();
  const save = useSaveNote();
  const [text, setText] = useState(note.text);
  const [error, setError] = useState<string | null>(null);
  const editorId = useId();
  const max = meta.data?.maxNoteLength ?? DEFAULT_MAX;
  const over = text.length - max;
  const format = (n: number) => n.toLocaleString('en');

  const submit = () => {
    if (over > 0) {
      setError(t('notes.tooLong', { max: format(max), over: format(over) }));
      return;
    }
    if (!text.trim()) {
      setError(t('notes.empty'));
      return;
    }
    setError(null);
    save.mutate(
      { structureId: note.structureId, text, existing: note },
      {
        onSuccess: () => {
          onStatus(t('notes.saved'));
          onDone();
        },
        onError: (err) => {
          if (isApiError(err) && err.code === ErrorCode.NOTE_TOO_LONG)
            setError(t('notes.tooLong', { max: format(max), over: format(Math.max(over, 1)) }));
          else if (isApiError(err) && err.code === ErrorCode.HTML_NOT_ALLOWED)
            setError(err.message);
          else setError(t('errors.action'));
        },
      },
    );
  };

  return (
    <form
      className={styles.editor}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      noValidate
    >
      <Notice tone="shield" inset>
        <span id={`${editorId}-pii`}>{meta.data?.piiNoteWarning ?? DEFAULT_PII}</span>
      </Notice>
      <TextArea
        id={editorId}
        label={t('notes.fieldLabel', { name: note.structureName })}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (error) setError(null);
        }}
        error={error}
        aria-describedby={[
          `${editorId}-pii`,
          `${editorId}-counter`,
          error ? `${editorId}-error` : null,
        ]
          .filter(Boolean)
          .join(' ')}
        rows={5}
        spellCheck
      />
      <span
        id={`${editorId}-counter`}
        className={`${styles.counter} ${over > 0 ? styles.counterOver : ''}`}
      >
        {t('notes.counter', { length: format(text.length), max: format(max) })}
      </span>
      <div className={styles.confirmActions}>
        <Button size="sm" onClick={onDone}>
          {tc('actions.cancel')}
        </Button>
        <Button size="sm" variant="primary" type="submit" disabled={save.isPending}>
          {t('notes.save')}
        </Button>
      </div>
    </form>
  );
}

function DeleteConfirm({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation('bookmarks');
  const { t: tc } = useTranslation();
  const cancelRef = useFocusOnMount<HTMLButtonElement>();
  return (
    <div
      className={styles.confirm}
      role="alertdialog"
      aria-label={t('notes.deletePrompt')}
      style={{ marginTop: 12, marginBottom: 0 }}
    >
      <p>{t('notes.deletePrompt')}</p>
      <div className={styles.confirmActions}>
        <Button ref={cancelRef} size="sm" onClick={onCancel}>
          {tc('actions.cancel')}
        </Button>
        <Button size="sm" variant="primary" disabled={pending} onClick={onConfirm}>
          {t('notes.deleteConfirm')}
        </Button>
      </div>
    </div>
  );
}

function NoteItem({ note, onStatus }: { note: StudyNote; onStatus: (message: string) => void }) {
  const { t } = useTranslation('bookmarks');
  const openStructure = useOpenStructure();
  const remove = useDeleteNote();
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm-delete'>('view');

  return (
    <Card as="li" padding="md">
      <div className={styles.noteHead}>
        <div>
          <button
            type="button"
            className={styles.noteTitle}
            onClick={() => openStructure(note.structureId)}
            aria-label={t('notes.openStructure', { name: note.structureName })}
          >
            <span className={styles.iconTile} style={{ width: 32, height: 32 }} aria-hidden="true">
              <OrganIcon name={structureIcon(note.structureId)} size={16} />
            </span>
            {note.structureName}
          </button>
          <p className={styles.noteMeta}>
            {t('notes.updated', { when: formatRelative(note.updatedAt) })}
          </p>
        </div>
        {mode === 'view' && (
          <div className={styles.noteActions}>
            <Button
              size="sm"
              iconLeft={<Pencil size={14} />}
              aria-label={t('notes.editLabel', { name: note.structureName })}
              onClick={() => setMode('edit')}
            >
              {t('notes.edit')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              iconLeft={<Trash2 size={14} />}
              onClick={() => setMode('confirm-delete')}
            >
              {t('notes.delete')}
            </Button>
          </div>
        )}
      </div>

      {mode === 'edit' ? (
        <NoteEditor note={note} onDone={() => setMode('view')} onStatus={onStatus} />
      ) : (
        <p className={styles.noteText}>{note.text}</p>
      )}

      {mode === 'confirm-delete' && (
        <DeleteConfirm
          pending={remove.isPending}
          onCancel={() => setMode('view')}
          onConfirm={() =>
            remove.mutate(note.id, {
              onSuccess: () => onStatus(t('notes.deleted')),
              onError: () => {
                setMode('view');
                onStatus(t('errors.action'));
              },
            })
          }
        />
      )}
    </Card>
  );
}

export function NotesPanel({ onStatus }: { onStatus: (message: string) => void }) {
  const { t } = useTranslation('bookmarks');
  const notes = useNotes();

  if (notes.isPending) {
    return (
      <div className={styles.notes} aria-hidden="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} height={110} />
        ))}
      </div>
    );
  }
  if (notes.isError)
    return <ErrorState title={t('errors.load')} onRetry={() => void notes.refetch()} />;
  if (notes.data.results.length === 0)
    return <EmptyState title={t('empty.notesTitle')}>{t('empty.notesBody')}</EmptyState>;

  return (
    <ul className={styles.notes}>
      {notes.data.results.map((note) => (
        <NoteItem key={note.id} note={note} onStatus={onStatus} />
      ))}
    </ul>
  );
}
