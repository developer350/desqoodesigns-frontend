import { useRef, useState, type DragEvent } from 'react';
import { AlertCircle, FileUp, UploadCloud } from 'lucide-react';
import { toast } from '../../components/ui/Toast';
import { useCadStore } from '../../store/useCadStore';
import { useProjectsStore } from '../../store/useProjectsStore';

export function StepFileImporter() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const importStepFile = useCadStore((s) => s.importStepFile);
  const workerStatus = useCadStore((s) => s.workerStatus);
  const selectProject = useProjectsStore((s) => s.selectProject);

  const isBusy = workerStatus === 'processing' || workerStatus === 'initializing';

  const handleFile = async (file: File) => {
    setError(null);
    try {
      selectProject(null);
      await importStepFile(file);
      toast.success('STEP model imported', `${file.name} loaded into B-Rep workspace.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import STEP file.';
      setError(msg);
      toast.error('Import failed', msg);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    const file = e.dataTransfer.files[0];
    if (file) {
      void handleFile(file);
    }
  };

  return (
    <section aria-label="STEP File Importer" className="p-3 border-b border-slate-800">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Import CAD File
        </h2>
        <span className="text-[11px] text-slate-400">.step / .stp</span>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Drop STEP file here or click to browse"
        onClick={() => !isBusy && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!isBusy) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-3 py-5 text-center transition-colors cursor-pointer ${
          isDragging
            ? 'border-sky-400 bg-sky-500/10'
            : 'border-slate-700 bg-slate-950/60 hover:border-slate-500 hover:bg-slate-900/80'
        } ${isBusy ? 'opacity-60 cursor-wait' : ''}`}
      >
        <UploadCloud className="h-6 w-6 text-sky-400" />
        <p className="mt-2 text-xs font-medium text-slate-200">
          Drop STEP file or <span className="text-sky-400 underline">browse</span>
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          ISO-10303-21 • Max 50 MiB
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".step,.stp"
          className="hidden"
          disabled={isBusy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void handleFile(file);
            }
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-300"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        disabled={isBusy}
        onClick={() => fileInputRef.current?.click()}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
      >
        <FileUp className="h-3.5 w-3.5 text-sky-400" />
        Select STEP File…
      </button>
    </section>
  );
}
