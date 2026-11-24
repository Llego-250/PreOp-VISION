import clsx from 'clsx';
import bodyImage from '@/assets/anatomy/Body anatomy.png';
import styles from './ReferenceBodyFigure.module.css';

/** Generic reference-body image with the mockups' decorative study hotspots (not interactive). */
export function ReferenceBodyFigure({ alt, className }: { alt: string; className?: string }) {
  return (
    <div className={clsx(styles.figure, className)}>
      <img src={bodyImage} alt={alt} width={498} height={501} decoding="async" />
      <span className={`${styles.dot} ${styles.heart}`} aria-hidden="true" />
      <span className={`${styles.dot} ${styles.liver}`} aria-hidden="true" />
    </div>
  );
}
