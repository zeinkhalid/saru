import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Code2,
  FileText,
  Plus,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  CodeTodoItem,
  ProjectInfo,
  ProjectNotesData,
  ProjectTodo,
} from '../../shared/types';

interface NotesTodosViewProps {
  project: ProjectInfo;
}

export const NotesTodosView: React.FC<NotesTodosViewProps> = ({ project }) => {
  const [notes, setNotes] = useState<ProjectNotesData>({
    markdown: '',
    todos: [],
    updatedAt: Date.now(),
  });
  const [newTodoText, setNewTodoText] = useState('');
  const [newPriority, setNewPriority] = useState<ProjectTodo['priority']>('medium');
  const [codeTodos, setCodeTodos] = useState<CodeTodoItem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const loadData = async () => {
    const saved = await window.brainAPI.getProjectNotes(project.path);
    setNotes(saved);
    setScanning(true);
    try {
      const scanned = await window.brainAPI.scanCodeTodos(project.path);
      setCodeTodos(scanned);
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [project.id]);

  const persist = async (next: ProjectNotesData) => {
    setNotes(next);
    await window.brainAPI.saveProjectNotes(project.path, next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1200);
  };

  const handleAddTodo = async () => {
    const text = newTodoText.trim();
    if (!text) return;
    const item: ProjectTodo = {
      id: crypto.randomUUID(),
      text,
      done: false,
      priority: newPriority,
      createdAt: Date.now(),
    };
    setNewTodoText('');
    await persist({ ...notes, todos: [item, ...notes.todos] });
  };

  const toggleTodo = async (id: string) => {
    const updated = notes.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    await persist({ ...notes, todos: updated });
  };

  const deleteTodo = async (id: string) => {
    const updated = notes.todos.filter((t) => t.id !== id);
    await persist({ ...notes, todos: updated });
  };

  return (
    <div className="h-full overflow-y-auto px-8 py-6">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Markdown Notes */}
        <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#161618] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <FileText className="h-4 w-4 text-zinc-400" />
              Project Notes
            </div>
            <span className="text-[11px] text-zinc-400">
              {savedNotice ? 'Saved locally' : 'Auto-saved'}
            </span>
          </div>
          <textarea
            value={notes.markdown}
            onChange={(e) => persist({ ...notes, markdown: e.target.value })}
            placeholder={`Jot down notes, architecture ideas, or next steps for ${project.name}…`}
            className="min-h-[360px] flex-1 resize-none rounded-xl border border-white/[0.07] bg-[#101012] p-3.5 font-mono text-xs leading-relaxed text-zinc-200 placeholder-zinc-600 focus:border-white/25 focus:outline-none"
          />
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-5">
          {/* Personal TODOs */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#161618] p-5">
            <h3 className="mb-3 text-xs font-semibold text-zinc-200 tabular-nums">
              Tasks ({notes.todos.filter((t) => !t.done).length} open)
            </h3>

            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={newTodoText}
                onChange={(e) => setNewTodoText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTodo()}
                placeholder="Add a task…"
                className="flex-1 rounded-full border border-white/[0.08] bg-[#101012] px-3.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-white/25 focus:outline-none"
              />
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as ProjectTodo['priority'])}
                className="rounded-full border border-white/[0.08] bg-[#101012] px-2.5 text-xs text-zinc-300 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Med</option>
                <option value="high">High</option>
              </select>
              <button
                onClick={handleAddTodo}
                className="flex items-center gap-1 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {notes.todos.length === 0 ? (
                <p className="text-xs text-zinc-500">No tasks yet for {project.name}.</p>
              ) : (
                notes.todos.map((todo) => (
                  <div
                    key={todo.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#101012] px-3 py-2"
                  >
                    <button
                      onClick={() => toggleTodo(todo.id)}
                      className="flex flex-1 items-center gap-2 text-left text-xs"
                    >
                      {todo.done ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-white" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-zinc-500" />
                      )}
                      <span
                        className={
                          todo.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                        }
                      >
                        {todo.text}
                      </span>
                    </button>
                    <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181b] px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-300">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          todo.priority === 'high'
                            ? 'bg-white'
                            : todo.priority === 'medium'
                              ? 'bg-zinc-400'
                              : 'bg-zinc-600'
                        }`}
                      />
                      {todo.priority}
                    </span>
                    <button
                      onClick={() => deleteTodo(todo.id)}
                      className="text-zinc-500 hover:text-rose-400 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Codebase TODO Scanner */}
          <div className="flex-1 rounded-2xl border border-white/[0.08] bg-[#161618] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold text-zinc-200 tabular-nums">
                <Code2 className="h-4 w-4 text-zinc-400" />
                Scanned Code Comments ({codeTodos.length})
              </h3>
              <button
                onClick={loadData}
                className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition"
              >
                <RefreshCw className={`h-3 w-3 ${scanning ? 'animate-spin' : ''}`} />
                Rescan
              </button>
            </div>

            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {codeTodos.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No <code>// TODO</code> or <code>// FIXME</code> comments found.
                </p>
              ) : (
                codeTodos.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/[0.07] bg-[#101012] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181b] px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.tag === 'FIXME' ? 'bg-white' : 'bg-zinc-400'
                          }`}
                        />
                        {item.tag}
                      </span>
                      <span className="truncate font-mono text-[10.5px] text-zinc-500">
                        {item.file}:{item.line}
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-200">{item.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
