import clsx from 'clsx';
import liverImage from '@/assets/anatomy/Liver anatomy.png';
import { OrganIcon, structureIcon } from '@/components/icons/OrganIcon';

/**
 * Organ illustration: the reference render where one exists (placeholder crops
 * until licensed renders are supplied), otherwise a large line icon.
 */
export function OrganArt({
  structureId,
  systemId,
  alt,
  className,
}: {
  structureId: string;
  systemId?: string;
  alt: string;
  className?: string;
}) {
  if (structureId === 'liver') {
    return (
      <img
        src={liverImage}
        alt={alt}
        className={className}
        width={579}
        height={431}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <span
      className={clsx(className)}
      role="img"
      aria-label={alt}
      style={{ display: 'grid', placeItems: 'center', width: '100%', aspectRatio: '1' }}
    >
      <OrganIcon
        name={structureIcon(structureId, undefined, systemId)}
        size={72}
        strokeWidth={1.25}
      />
    </span>
  );
}
