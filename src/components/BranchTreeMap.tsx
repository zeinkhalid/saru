import React, { useMemo, useState } from 'react';

export interface BranchMapNode {
  id: string;
  label: string;
  sublabel?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose';
  children?: BranchMapNode[];
  onClick?: () => void;
}

interface BranchTreeMapProps {
  title?: string;
  root: BranchMapNode;
}

interface PositionedNode {
  node: BranchMapNode;
  depth: number;
  x: number;
  y: number;
  width: number;
  parentId?: string;
}

interface Edge {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetId: string;
}

const ROW_GAP = 30;
const GROUP_GAP = 14;
const COL_X = [24, 240, 460, 700];

function estimateTextWidth(text: string, isRoot: boolean): number {
  const charW = isRoot ? 8.2 : 6.9;
  return Math.min(230, Math.max(isRoot ? 110 : 54, text.length * charW + (isRoot ? 36 : 18)));
}

function layoutTree(root: BranchMapNode) {
  const nodes: PositionedNode[] = [];
  const edges: Edge[] = [];

  let cursorY = 36;

  function place(node: BranchMapNode, depth: number, parent?: PositionedNode): PositionedNode {
    const x = COL_X[Math.min(depth, COL_X.length - 1)];
    const width = estimateTextWidth(node.label, depth === 0);
    const children = node.children || [];

    if (children.length === 0) {
      const y = cursorY;
      cursorY += ROW_GAP;
      const placed: PositionedNode = { node, depth, x, y, width, parentId: parent?.node.id };
      nodes.push(placed);
      return placed;
    }

    const placedChildren: PositionedNode[] = [];
    children.forEach((child, idx) => {
      if (idx > 0 && depth <= 1 && (child.children?.length || 0) > 0) {
        cursorY += GROUP_GAP;
      }
      placedChildren.push(place(child, depth + 1, undefined));
    });

    const firstY = placedChildren[0].y;
    const lastY = placedChildren[placedChildren.length - 1].y;
    const y = (firstY + lastY) / 2;

    const placed: PositionedNode = { node, depth, x, y, width, parentId: parent?.node.id };
    nodes.push(placed);

    for (const child of placedChildren) {
      child.parentId = node.id;
      const fromX = x + (depth === 0 ? width + 6 : width + 4);
      const toX = child.x - 10;
      edges.push({
        id: `${node.id}->${child.node.id}`,
        fromX,
        fromY: y,
        toX,
        toY: child.y,
        targetId: child.node.id,
      });
    }

    return placed;
  }

  place(root, 0);

  const maxY = Math.max(240, ...nodes.map((n) => n.y + 44));
  const maxX = Math.max(760, ...nodes.map((n) => n.x + n.width + 60));

  return { nodes, edges, width: maxX, height: maxY };
}

function toneText(tone?: BranchMapNode['tone']): string {
  if (tone === 'emerald') return 'text-emerald-400';
  if (tone === 'amber') return 'text-amber-300';
  if (tone === 'rose') return 'text-rose-400';
  return 'text-zinc-300';
}

export const BranchTreeMap: React.FC<BranchTreeMapProps> = ({ title, root }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const { nodes, edges, width, height } = useMemo(() => layoutTree(root), [root]);

  return (
    <div className="w-full overflow-x-auto py-2">
      {title && (
        <div className="mb-3 text-xs font-medium tracking-[-0.01em] text-zinc-500">
          {title}
        </div>
      )}

      <div className="relative" style={{ width: `${width}px`, height: `${height}px` }}>
        {/* Graceful Curved Bézier Lines */}
        <svg
          className="pointer-events-none absolute inset-0"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
        >
          {edges.map((e) => {
            const dx = e.toX - e.fromX;
            const c1x = e.fromX + dx * 0.48;
            const c2x = e.toX - dx * 0.48;
            const isHighlighted = hoveredId === e.targetId;
            return (
              <path
                key={e.id}
                d={`M ${e.fromX} ${e.fromY} C ${c1x} ${e.fromY}, ${c2x} ${e.toY}, ${e.toX} ${e.toY}`}
                fill="none"
                stroke={isHighlighted ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.24)'}
                strokeWidth={isHighlighted ? 1.5 : 1.05}
              />
            );
          })}
        </svg>

        {/* Nodes */}
        {nodes.map((item) => {
          const isRoot = item.depth === 0;
          const clickable = Boolean(item.node.onClick);

          if (isRoot) {
            return (
              <div
                key={item.node.id}
                style={{
                  left: `${item.x}px`,
                  top: `${item.y}px`,
                  width: `${item.width}px`,
                }}
                className="absolute -translate-y-1/2 flex items-center justify-center rounded-xl border border-white/20 bg-[#18181b] px-3.5 py-2 text-[13px] font-semibold tracking-[-0.015em] text-white"
              >
                <span className="truncate">{item.node.label}</span>
              </div>
            );
          }

          return (
            <button
              key={item.node.id}
              type="button"
              onMouseEnter={() => setHoveredId(item.node.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => item.node.onClick?.()}
              style={{
                left: `${item.x}px`,
                top: `${item.y}px`,
                maxWidth: '240px',
              }}
              className={`absolute -translate-y-1/2 flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[12px] leading-none transition ${
                clickable
                  ? 'cursor-pointer hover:bg-white/[0.06] hover:text-white'
                  : 'cursor-default'
              } ${toneText(item.node.tone)}`}
            >
              <span className="truncate font-medium">{item.node.label}</span>
              {item.node.sublabel && (
                <span className="shrink-0 font-mono text-[10.5px] text-zinc-500">
                  {item.node.sublabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
