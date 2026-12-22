import { useEffect, useState, type ReactNode } from 'react';
import { PanelLeft, SlidersHorizontal, X } from 'lucide-react';

export interface StudioShellProps {
  leftPanel: ReactNode;
  viewport: ReactNode;
  rightPanel: ReactNode;
}

export function StudioShell({ leftPanel, viewport, rightPanel }: StudioShellProps) {
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);

  useEffect(() => {
    if (!leftDrawerOpen && !rightDrawerOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLeftDrawerOpen(false);
        setRightDrawerOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [leftDrawerOpen, rightDrawerOpen]);

  return (
    <div className="relative flex flex-1 min-h-0 flex-col lg:grid lg:grid-cols-[280px_1fr_300px] bg-slate-950 overflow-hidden">
      {/* Mobile/Tablet quick drawer toggles */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3 py-1.5 lg:hidden">
        <button
          type="button"
          onClick={() => setLeftDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200"
        >
          <PanelLeft className="h-3.5 w-3.5 text-sky-400" />
          Import & Projects
        </button>
        <button
          type="button"
          onClick={() => setRightDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
          Inspector
        </button>
      </div>

      {/* Left Panel (Desktop) */}
      <aside className="hidden lg:flex flex-col border-r border-slate-800 bg-slate-900/70 min-h-0 overflow-y-auto">
        {leftPanel}
      </aside>

      {/* Center 3D CAD Viewport */}
      <main className="relative flex-1 min-h-[340px] lg:min-h-0 bg-[var(--cad-bg-canvas)] overflow-hidden">
        {viewport}
      </main>

      {/* Right Panel (Desktop) */}
      <aside className="hidden lg:flex flex-col border-l border-slate-800 bg-slate-900/70 min-h-0 overflow-y-auto">
        {rightPanel}
      </aside>

      {/* Tablet/Mobile Left Drawer */}
      {leftDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-slate-950/70 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLeftDrawerOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Import and Projects"
            className="flex w-80 max-w-[85vw] flex-col border-r border-slate-800 bg-slate-900 h-full overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Import & Projects
              </span>
              <button
                type="button"
                onClick={() => setLeftDrawerOpen(false)}
                aria-label="Close panel"
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {leftPanel}
          </div>
        </div>
      )}

      {/* Tablet/Mobile Right Drawer */}
      {rightDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end lg:hidden bg-slate-950/70 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRightDrawerOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Model Inspector"
            className="flex w-80 max-w-[85vw] flex-col border-l border-slate-800 bg-slate-900 h-full overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Model Inspector
              </span>
              <button
                type="button"
                onClick={() => setRightDrawerOpen(false)}
                aria-label="Close inspector"
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {rightPanel}
          </div>
        </div>
      )}
    </div>
  );
}
