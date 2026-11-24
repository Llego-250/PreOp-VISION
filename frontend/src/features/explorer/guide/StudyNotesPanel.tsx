import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNotes, useSaveNote, useWorkspaceMeta } from '@/api/queries';
import { isApiError } from '@/api/errors';
import { Button, Card } from '@/components/ui';
import styles from '../Explorer.module.css';

/** StudyNotesPanel (FR-044/045): private, plain-text, ≤5,000 characters, with the patient-data notice. */
export function StudyNotesPanel({ structureId, structureName }: { structureId: string; structureName: string }) {
  const { t } = useTranslation('study');
  const meta = useWorkspaceMeta();
  const notes = useNotes();
  const save = useSaveNote();
  const existing = notes.data?.results.find((n) => n.structureId === structureId);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const id = useId();
  const max = meta.data?.maxNoteLength ?? 5000;
  const tooLong = text.length > max;

  useEffect(() => {
    setText(existing?.text ?? '');
  }, [existing?.id, existing?.text]);

  const onSave = () => {
    if (tooLong) return setStatus(t('notes.tooLong', { max: max.toLocaleString() }));
    if (!text.trim()) return setStatus(t('notes.empty'));
    setStatus(null);
    save.mutate(
      { structureId, text, existing },
      {
        onSuccess: () => setStatus(t('notes.saved')),
        onError: (error) => setStatus(isApiError(error) && error.code === 'NOTE_TOO_LONG' ? t('notes.tooLong', { max: max.toLocaleString() }) : error.message),
      },
    );
  };

  return (
    <Card padding="md" className={styles.notesCard}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{t('notes.title')}</h2>
        <span className={styles.privateTag}>{t('notes.private')}</span>
      </div>
      <label htmlFor={id} className="visually-hidden">
        {t('notes.label', { name: structureName })}
      </label>
      <textarea
        id={id}
        className={styles.notesInput}
        value={text}
        placeholder={t('notes.placeholder')}
        aria-invalid={tooLong || undefined}
        aria-describedby={`${id}-warn ${id}-count`}
        onChange={(e) => setText(e.target.value)}
      />
      <div className={styles.notesMeta}>
        <span id={`${id}-warn`}>{meta.data?.piiNoteWarning ?? ''}</span>
        <span id={`${id}-count`} className={tooLong ? styles.overLimit : undefined}>
          {t('notes.counter', { count: text.length.toLocaleString() as unknown as number, max: max.toLocaleString() })}
        </span>
      </div>
      <Button block onClick={onSave} disabled={save.isPending}>
        {t('notes.save')}
      </Button>
      <p role="status" className={styles.notesStatus}>
        {status}
      </p>
    </Card>
  );
}
