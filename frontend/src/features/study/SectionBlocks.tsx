import { Fragment } from 'react';
import { Spline } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Block, BranchNode, Reference, Segment } from '@/api/schemas';
import { formatDate } from '@/lib/format';
import { StructureChip } from './StructureChip';
import styles from './Study.module.css';

interface Ctx {
  compatible: boolean;
  incompatibleReason?: string;
}

/** Plain-text rendering of authored content: no HTML is ever injected (§11.2). */
function Segments({ segments, ctx }: { segments: Segment[]; ctx: Ctx }) {
  return (
    <>
      {segments.map((segment, i) =>
        segment.type === 'text' ? (
          <Fragment key={i}>{segment.text}</Fragment>
        ) : (
          <StructureChip
            key={i}
            anatomyId={segment.anatomyId}
            label={segment.label}
            compatible={ctx.compatible}
            incompatibleReason={ctx.incompatibleReason}
          />
        ),
      )}
    </>
  );
}

function Branches({ nodes, ctx }: { nodes: BranchNode[]; ctx: Ctx }) {
  return (
    <ul className={styles.branchList}>
      {nodes.map((node) => (
        <li key={`${node.anatomyId}-${node.label}`}>
          <span className={styles.branchNode}>
            <Spline size={13} aria-hidden="true" className={styles.branchIcon} />
            {node.anatomyId ? (
              <StructureChip
                anatomyId={node.anatomyId}
                label={node.label}
                compatible={ctx.compatible}
                incompatibleReason={ctx.incompatibleReason}
              />
            ) : (
              node.label
            )}
          </span>
          {node.children.length > 0 && <Branches nodes={node.children} ctx={ctx} />}
        </li>
      ))}
    </ul>
  );
}

export function SectionBlocks({
  blocks,
  compatible = true,
  incompatibleReason,
}: {
  blocks: Block[];
  compatible?: boolean;
  incompatibleReason?: string;
}) {
  const ctx = { compatible, incompatibleReason };
  return (
    <div className={styles.blocks}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'paragraph':
            return (
              <p key={i} className={styles.paragraph}>
                <Segments segments={block.segments} ctx={ctx} />
              </p>
            );
          case 'list':
            return (
              <ul key={i} className={styles.bullets}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Segments segments={item} ctx={ctx} />
                  </li>
                ))}
              </ul>
            );
          case 'facts':
            return (
              <dl key={i} className={styles.facts}>
                {block.items.map((f) => (
                  <div key={f.label}>
                    <dt>{f.label}</dt>
                    <dd>{f.value}</dd>
                  </div>
                ))}
              </dl>
            );
          case 'callouts':
            return (
              <div key={i} className={styles.callouts}>
                {block.items.map((c) => (
                  <section key={c.title} className={styles.callout}>
                    <h4>{c.title}</h4>
                    <p>
                      <Segments segments={c.segments} ctx={ctx} />
                    </p>
                  </section>
                ))}
              </div>
            );
          case 'branching':
            return (
              <section key={i} className={styles.branching}>
                <h4>{block.title}</h4>
                <Branches nodes={block.nodes} ctx={ctx} />
              </section>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

export function References({ references }: { references: Reference[] }) {
  const { t } = useTranslation('study');
  if (references.length === 0) return null;
  return (
    <section className={styles.references} aria-label={t('guide.references')}>
      <h4>{t('guide.references')}</h4>
      <ol>
        {references.map((r) => (
          <li key={r.citation}>
            {r.citation}
            {r.edition && ` ${r.edition}.`}
            {r.accessedAt && ` (${t('guide.accessed', { date: formatDate(r.accessedAt) })})`}
          </li>
        ))}
      </ol>
    </section>
  );
}
