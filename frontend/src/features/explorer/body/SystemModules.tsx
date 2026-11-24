import { useTranslation } from 'react-i18next';
import { useAnatomyTree, useSystems } from '@/api/queries';
import type { TreeNode } from '@/api/schemas';
import { OrganIcon, systemIcon } from '@/components/icons/OrganIcon';
import { IconButton } from '@/components/ui';
import { isMapped, type CapabilityIndex } from '@/features/viewer/capabilities';
import { useAnatomyStore } from '@/stores/anatomyStore';
import { useExplorerUi } from '../explorerUi';
import { ancestorsOf } from './treeModel';
import styles from '../Explorer.module.css';

function firstMapped(nodes: TreeNode[], index: CapabilityIndex | null): string | null {
  for (const n of nodes) {
    if (isMapped(index, n.id)) return n.id;
    const child = firstMapped(n.children, index);
    if (child) return child;
  }
  return null;
}

/** Module list (body systems). Changing module keeps a valid selection, else selects the first available structure (§9.3). */
export function SystemModules() {
  const { t } = useTranslation('explorer');
  const systems = useSystems();
  const tree = useAnatomyTree();
  const active = useExplorerUi((s) => s.activeSystemId);
  const setActive = useExplorerUi((s) => s.setActiveSystem);

  const choose = (systemId: string) => {
    setActive(systemId);
    const { selectedId, capabilities, setSelected } = useAnatomyStore.getState();
    if (!tree.data) return;
    const inSystem = selectedId
      ? ancestorsOf(tree.data, selectedId)?.[0] === `system:${systemId}`
      : false;
    if (inSystem) return;
    const system = tree.data.systems.find((s) => s.id === systemId);
    const next = system ? firstMapped(system.structures, capabilities) : null;
    setSelected(next, 'system');
  };

  return (
    <div className={styles.modules} role="group" aria-label={t('viewer.modules')}>
      {(systems.data?.results ?? []).map((s) => (
        <IconButton
          key={s.id}
          size="md"
          label={s.name}
          icon={<OrganIcon name={systemIcon(s.id)} size={18} />}
          pressed={active === s.id}
          onClick={() => choose(s.id)}
        />
      ))}
    </div>
  );
}
