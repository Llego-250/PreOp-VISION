import type { AnatomyTree, TreeNode } from '@/api/schemas';
import { isMapped, type CapabilityIndex } from '@/features/viewer/capabilities';

export interface FlatRow {
  id: string;
  name: string;
  level: number;
  parentId: string | null;
  hasChildren: boolean;
  expanded: boolean;
  isSystem: boolean;
  textOnly: boolean;
  systemId: string;
}

/** A structure is text-only when neither it nor any descendant is mapped in the loaded model. */
export function isTextOnlyNode(node: TreeNode, index: CapabilityIndex | null): boolean {
  if (!index) return false;
  if (isMapped(index, node.id)) return false;
  return node.children.every((c) => isTextOnlyNode(c, index));
}

/** Path of ancestor IDs (system first) for a structure, or null if absent. */
export function ancestorsOf(tree: AnatomyTree, id: string): string[] | null {
  for (const system of tree.systems) {
    const walk = (nodes: TreeNode[], trail: string[]): string[] | null => {
      for (const n of nodes) {
        if (n.id === id) return trail;
        const found = walk(n.children, [...trail, n.id]);
        if (found) return found;
      }
      return null;
    };
    const found = walk(system.structures, [`system:${system.id}`]);
    if (found) return found;
  }
  return null;
}

/** Flatten the visible rows of the tree given expansion state and an optional filter. */
export function flattenTree(
  tree: AnatomyTree,
  expanded: Set<string>,
  filter: string,
  index: CapabilityIndex | null,
): FlatRow[] {
  const q = filter.trim().toLowerCase();
  const matches = (n: TreeNode): boolean =>
    n.name.toLowerCase().includes(q) || n.children.some(matches);
  const rows: FlatRow[] = [];
  for (const system of [...tree.systems].sort((a, b) => a.displayOrder - b.displayOrder)) {
    const roots = q ? system.structures.filter(matches) : system.structures;
    if (q && roots.length === 0) continue;
    const systemKey = `system:${system.id}`;
    const systemOpen = q ? true : expanded.has(systemKey);
    rows.push({
      id: systemKey,
      name: `${system.name} system`,
      level: 1,
      parentId: null,
      hasChildren: roots.length > 0,
      expanded: systemOpen,
      isSystem: true,
      textOnly: false,
      systemId: system.id,
    });
    if (!systemOpen) continue;
    const visit = (nodes: TreeNode[], level: number, parentId: string) => {
      for (const n of nodes) {
        if (q && !matches(n)) continue;
        const open = q ? true : expanded.has(n.id);
        rows.push({
          id: n.id,
          name: n.name,
          level,
          parentId,
          hasChildren: n.children.length > 0,
          expanded: open,
          isSystem: false,
          textOnly: isTextOnlyNode(n, index),
          systemId: system.id,
        });
        if (open) visit(n.children, level + 1, n.id);
      }
    };
    visit(roots, 2, systemKey);
  }
  return rows;
}
