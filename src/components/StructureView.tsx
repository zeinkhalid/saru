import React, { useEffect, useMemo, useState } from 'react';
import { Orb } from '@yogesharc/thinking-orbs';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  FileCode2,
  Folder,
  FolderOpen,
  FolderTree,
} from 'lucide-react';
import type { FileTreeNode, ProjectInfo } from '../../shared/types';
import { BranchTreeMap, type BranchMapNode } from './BranchTreeMap';
import { MarkdownView } from './MarkdownView';

interface StructureViewProps {
  project: ProjectInfo;
  ideLabel: string;
}

function formatSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function flattenFiles(nodes: FileTreeNode[]): FileTreeNode[] {
  const out: FileTreeNode[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push(n);
    if (n.children) out.push(...flattenFiles(n.children));
  }
  return out;
}

function countDirs(nodes: FileTreeNode[]): number {
  let count = 0;
  for (const n of nodes) {
    if (n.type === 'dir') {
      count++;
      if (n.children) count += countDirs(n.children);
    }
  }
  return count;
}

const TreeItem: React.FC<{
  node: FileTreeNode;
  depth: number;
  selectedPath: string | null;
  onSelectFile: (node: FileTreeNode) => void;
}> = ({ node, depth, selectedPath, onSelectFile }) => {
  const [open, setOpen] = useState(depth < 1);

  if (node.type === 'dir') {
    return (
      <div>
        <button
          onClick={() => setOpen(!open)}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className="flex w-full items-center gap-1.5 rounded-lg py-1 pr-2 text-left text-xs text-zinc-300 hover:bg-white/[0.05] transition"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          )}
          {open ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-zinc-200" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>
        {open &&
          node.children?.map((child) => (
            <TreeItem
              key={child.fullPath}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelectFile={onSelectFile}
            />
          ))}
      </div>
    );
  }

  const isSelected = selectedPath === node.fullPath;
  return (
    <button
      onClick={() => onSelectFile(node)}
      style={{ paddingLeft: `${depth * 14 + 24}px` }}
      className={`flex w-full items-center justify-between gap-2 rounded-lg py-1 pr-2 text-left text-xs transition ${
        isSelected
          ? 'bg-[#26262a] text-white'
          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
      }`}
    >
      <span className="flex items-center gap-1.5 truncate">
        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        <span className="truncate font-mono text-[11.5px]">{node.name}</span>
      </span>
      <span className="shrink-0 font-mono text-[10px] text-zinc-600 tabular-nums">
        {formatSize(node.size)}
      </span>
    </button>
  );
};

export const StructureView: React.FC<StructureViewProps> = ({ project, ideLabel }) => {
  const [tree, setTree] = useState<FileTreeNode[]>([]);
  const [loadingTree, setLoadingTree] = useState(true);
  const [viewMode, setViewMode] = useState<'map' | 'tree'>('map');
  const [selectedFile, setSelectedFile] = useState<FileTreeNode | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedFile(null);
    setFileContent('');
    setFileError(null);
    setAiExplanation(null);
    setAiError(null);
    setLoadingTree(true);

    window.brainAPI
      .getProjectTree(project.path)
      .then((nodes) => setTree(nodes))
      .finally(() => setLoadingTree(false));
  }, [project.id]);

  const handleSelectFile = async (node: FileTreeNode) => {
    setSelectedFile(node);
    setFileError(null);
    const res = await window.brainAPI.readProjectFile(node.fullPath);
    if (res.error) {
      setFileError(res.error);
      setFileContent('');
    } else {
      setFileContent(res.content + (res.truncated ? '\n\n// ... truncated ...' : ''));
    }
  };

  const stats = useMemo(() => {
    const files = flattenFiles(tree);
    const dirs = countDirs(tree);

    const toBranchNodes = (nodes: FileTreeNode[], depth: number): BranchMapNode[] => {
      const limit = depth === 0 ? 7 : depth === 1 ? 6 : 5;
      return nodes.slice(0, limit).map((n) => ({
        id: n.fullPath,
        label: n.type === 'dir' ? `${n.name}/` : n.name,
        tone: n.type === 'dir' ? 'default' : undefined,
        children:
          n.type === 'dir' && depth < 2 && n.children && n.children.length > 0
            ? toBranchNodes(n.children, depth + 1)
            : undefined,
        onClick:
          n.type === 'file'
            ? () => {
                setViewMode('tree');
                handleSelectFile(n);
              }
            : () => setViewMode('tree'),
      }));
    };

    const mapRoot: BranchMapNode = {
      id: `root-${project.id}`,
      label: project.name,
      children: toBranchNodes(tree, 0),
    };

    return { totalFiles: files.length, dirs, mapRoot };
  }, [tree, project.id, project.name]);

  const handleExplainArchitecture = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const text = await window.brainAPI.explainArchitecture(project.id);
      setAiExplanation(text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
    }
  };

  if (loadingTree) {
    return (
      <div className="flex h-full items-center justify-center gap-2.5 text-xs text-zinc-400">
        <Orb state="searching" size={20} className="text-zinc-200" />
        Mapping architecture for {project.name}…
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-8 py-6">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        {/* Clean Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.1] bg-[#1a1a1d]">
              <FolderTree className="h-4 w-4 text-zinc-200" />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                Functional Map
              </h3>
              <p className="text-xs text-zinc-500 tabular-nums">
                {project.name} · {stats.dirs} folders · {stats.totalFiles} files
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-full border border-white/[0.08] bg-[#141416] p-0.5">
              <button
                onClick={() => setViewMode('map')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  viewMode === 'map'
                    ? 'bg-[#27272b] text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Map
              </button>
              <button
                onClick={() => setViewMode('tree')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  viewMode === 'tree'
                    ? 'bg-[#27272b] text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Explorer
              </button>
            </div>

            <button
              onClick={handleExplainArchitecture}
              disabled={aiLoading}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 transition"
            >
              {aiLoading && <Orb state="working" size={15} className="text-zinc-900" />}
              Explain Architecture
            </button>
          </div>
        </div>

        {viewMode === 'map' ? (
          <BranchTreeMap title="Project Functional Map (click any file to inspect)" root={stats.mapRoot} />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="max-h-[60vh] overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#151518] p-2.5">
              {tree.map((node) => (
                <TreeItem
                  key={node.fullPath}
                  node={node}
                  depth={0}
                  selectedPath={selectedFile?.fullPath || null}
                  onSelectFile={handleSelectFile}
                />
              ))}
            </div>

            <div className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#151518] overflow-hidden">
              {selectedFile ? (
                <>
                  <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#161618] px-4 py-2.5">
                    <span className="truncate font-mono text-xs text-zinc-200">
                      {selectedFile.relativePath}
                    </span>
                    <button
                      onClick={() => window.brainAPI.openInIDE(selectedFile.fullPath)}
                      className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200 transition"
                    >
                      <Code2 className="h-3 w-3" />
                      Open in {ideLabel}
                    </button>
                  </div>
                  {fileError ? (
                    <div className="p-4 text-xs text-rose-300">{fileError}</div>
                  ) : (
                    <pre className="max-h-[54vh] overflow-auto p-4 font-mono text-[12px] leading-relaxed text-zinc-300">
                      {fileContent}
                    </pre>
                  )}
                </>
              ) : (
                <div className="flex h-64 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                  Select any file on the left to preview its code.
                </div>
              )}
            </div>
          </div>
        )}

        {aiError && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            {aiError}
          </div>
        )}

        {aiExplanation && (
          <div className="rounded-2xl border border-white/[0.12] bg-[#151518] p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                Architecture Overview
              </span>
              <button
                onClick={() => setAiExplanation(null)}
                className="text-xs text-zinc-500 hover:text-zinc-200"
              >
                Hide
              </button>
            </div>
            <MarkdownView content={aiExplanation} />
          </div>
        )}
      </div>
    </div>
  );
};
