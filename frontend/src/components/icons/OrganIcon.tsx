import type { SVGProps } from 'react';
import { Bone, Brain, Heart, type LucideIcon } from 'lucide-react';

/** Line icons for organs/structure kinds, drawn on lucide's 24px grid so they sit with lucide UI icons. */
const PATHS = {
  liver: [
    'M3.5 9.6C3.5 7 5.6 5.5 8.6 5.5h9c1.8 0 3 .9 3 2.1 0 1.6-2.6 2.8-5.6 4.4-3 1.6-5.2 5-8 5-2.3 0-3.5-2.9-3.5-7.4Z',
    'M13.2 5.6c-1.1 2-1.5 4.6-1 7.2',
  ],
  lungs: [
    'M12 3v7',
    'M12 10c0 1-1.4 1.9-3 2.2',
    'M12 10c0 1 1.4 1.9 3 2.2',
    'M9 7.6C6 7.6 3.5 12 3.5 17c0 1.7 1.2 2.6 2.7 2.2 2-.5 3.8-1.3 3.8-3.7V9.6',
    'M15 7.6c3 0 5.5 4.4 5.5 9.4 0 1.7-1.2 2.6-2.7 2.2-2-.5-3.8-1.3-3.8-3.7V9.6',
  ],
  kidney: [
    'M14.6 4.4C11 3 6.5 5 6 10.5c-.4 4.6 2.2 9 6.3 9 2.2 0 3.2-1.6 2.4-3.4-.7-1.6-2.3-2.2-2.3-4.1 0-1.9 1.7-2.6 2.5-3.9.9-1.4.9-3-.3-3.7Z',
    'M12.6 12h3.4',
    'M16 12c1.8.4 2.5 2.6 2.5 7.5',
  ],
  stomach: [
    'M8.5 3v3.2c0 1.5-1.6 2.5-2.6 4.4-1.6 3.1-.6 8.5 4.9 9.4 4.5.7 9-2.2 8.6-7-.3-3-2.8-4.2-4.8-3.3-1.6.7-1.8 2.8-3.6 2.8-1.3 0-1.6-1.4-1.6-3V3',
  ],
  vessel: [
    'M6 21c0-6 3-9 6-11.2S18 5 18 3',
    'M11.5 10.2c2.4 1.9 3.5 5 3.5 9.3',
    'M8.5 14.5c-1.6-.4-3-1.5-4-3',
  ],
  nerve: [
    'M12 3v18',
    'M12 7.5 8.5 5',
    'M12 7.5 15.5 5',
    'M12 12.5 8 9.8',
    'M12 12.5 16 9.8',
    'M12 17.5l-3-2.2',
    'M12 17.5l3-2.2',
  ],
  intestine: ['M6 5h9a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 3 3', 'M6 5a2 2 0 0 0 0 4'],
  gallbladder: [
    'M9 3.5c0 2 1.5 2.8 1.5 4.5S7 11.5 7 15a5 5 0 0 0 10 0c0-4-4.5-5.5-4.5-8.5 0-1.5 1-2 1-3',
  ],
  region: ['M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0', 'M12 4v16', 'M4 12h16'],
  tour: ['M4 18c3.5 0 4-5 8-5s4.5 5 8 5', 'M4 6h5', 'M15 6h5', 'M9 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0'],
} as const;

export type OrganIconName = keyof typeof PATHS | 'heart' | 'brain' | 'bone';

const LUCIDE: Partial<Record<OrganIconName, LucideIcon>> = {
  heart: Heart,
  brain: Brain,
  bone: Bone,
};

export function OrganIcon({
  name,
  size = 18,
  strokeWidth = 1.75,
  ...rest
}: { name: OrganIconName; size?: number; strokeWidth?: number } & Omit<
  SVGProps<SVGSVGElement>,
  'name'
>) {
  const Lucide = LUCIDE[name];
  if (Lucide)
    return (
      <Lucide size={size} strokeWidth={strokeWidth} aria-hidden="true" {...(rest as object)} />
    );
  const paths = PATHS[name as keyof typeof PATHS];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const SYSTEM_ICON: Record<string, OrganIconName> = {
  cardiovascular: 'heart',
  respiratory: 'lungs',
  digestive: 'liver',
  urinary: 'kidney',
  nervous: 'brain',
  musculoskeletal: 'bone',
};

const STRUCTURE_ICON: Record<string, OrganIconName> = {
  liver: 'liver',
  heart: 'heart',
  'kidney-right': 'kidney',
  'kidney-left': 'kidney',
  stomach: 'stomach',
  'lung-left': 'lungs',
  'lung-right': 'lungs',
  brain: 'brain',
  gallbladder: 'gallbladder',
  'small-intestine': 'intestine',
  'large-intestine': 'intestine',
  diaphragm: 'bone',
};

const GROUP_ICON: Record<string, OrganIconName> = {
  vessel: 'vessel',
  nerve: 'nerve',
  duct: 'vessel',
  lymphatic: 'vessel',
  region: 'region',
  ligament: 'region',
  part: 'region',
};

export const systemIcon = (systemId: string): OrganIconName => SYSTEM_ICON[systemId] ?? 'region';

/** Icon for a structure: specific organ glyph, else by structure group, else by system. */
export function structureIcon(
  structureId: string,
  structureGroup?: string,
  systemId?: string,
): OrganIconName {
  const byGroup = structureGroup ? GROUP_ICON[structureGroup] : undefined;
  return STRUCTURE_ICON[structureId] ?? byGroup ?? (systemId ? systemIcon(systemId) : 'region');
}

/** PreOp Vision brand mark: a clinical cross with a focal point. */
export function LogoMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.2 3h5.6v6.2H21v5.6h-6.2V21H9.2v-6.2H3V9.2h6.2Z" fill="#c9302f" />
      <circle cx="12" cy="12" r="2" fill="#efe9ea" />
    </svg>
  );
}
