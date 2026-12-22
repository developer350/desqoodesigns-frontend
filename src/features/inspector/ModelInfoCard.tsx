import { CheckCircle2, FileCode2, ShieldAlert } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useCadStore } from '../../store/useCadStore';
import { formatBytes, formatDimension } from '../../utils/units';

export function ModelInfoCard() {
  const hasModel = useCadStore((s) => s.hasModel);
  const filename = useCadStore((s) => s.filename);
  const fileSizeBytes = useCadStore((s) => s.fileSizeBytes);
  const validation = useCadStore((s) => s.validation);
  const topology = useCadStore((s) => s.topology);
  const currentDimensions = useCadStore((s) => s.currentDimensions);
  const isModified = useCadStore((s) => s.isModified);
  const displayUnit = useCadStore((s) => s.displayUnit);

  if (!hasModel || !filename) {
    return (
      <section className="p-3 border-b border-slate-800">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Model Info
        </h2>
        <p className="mt-2 text-xs text-slate-400">
          No STEP geometry loaded. Import a model to view B-Rep topology and bounding box metrics.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Model Information" className="p-3 border-b border-slate-800 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Model Info
        </h2>
        <Badge variant={isModified ? 'info' : 'neutral'}>
          {isModified ? 'Modified' : 'Original'}
        </Badge>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 space-y-2">
        <div className="flex items-start gap-2">
          <FileCode2 className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-slate-100" title={filename}>
              {filename}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums">
              {formatBytes(fileSizeBytes)} • Canonical: mm
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
          <span className="text-[11px] text-slate-400">B-Rep Status</span>
          {validation?.brepValid ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3 w-3" />
              Valid B-Rep
            </Badge>
          ) : (
            <Badge variant="danger">
              <ShieldAlert className="h-3 w-3" />
              Invalid B-Rep
            </Badge>
          )}
        </div>
      </div>

      {currentDimensions && (
        <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
          <div className="rounded-md border border-slate-800 bg-slate-950/60 px-1.5 py-1.5">
            <p className="text-[10px] text-rose-400 font-medium">X Length</p>
            <p className="text-xs font-semibold text-slate-200 mt-0.5">
              {formatDimension(currentDimensions.length, displayUnit)}
            </p>
          </div>
          <div className="rounded-md border border-slate-800 bg-slate-950/60 px-1.5 py-1.5">
            <p className="text-[10px] text-emerald-400 font-medium">Y Depth</p>
            <p className="text-xs font-semibold text-slate-200 mt-0.5">
              {formatDimension(currentDimensions.depth, displayUnit)}
            </p>
          </div>
          <div className="rounded-md border border-slate-800 bg-slate-950/60 px-1.5 py-1.5">
            <p className="text-[10px] text-sky-400 font-medium">Z Height</p>
            <p className="text-xs font-semibold text-slate-200 mt-0.5">
              {formatDimension(currentDimensions.height, displayUnit)}
            </p>
          </div>
        </div>
      )}

      {topology && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums rounded-lg border border-slate-800/80 bg-slate-950/50 p-2.5">
          <div className="flex justify-between">
            <span className="text-slate-400">Solids</span>
            <span className="text-slate-200 font-medium">{topology.solids}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Shells</span>
            <span className="text-slate-200 font-medium">{topology.shells}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Faces</span>
            <span className="text-slate-200 font-medium">{topology.faces}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Edges</span>
            <span className="text-slate-200 font-medium">{topology.edges}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Triangles</span>
            <span className="text-slate-200 font-medium">
              {topology.triangleCount.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Volume</span>
            <span className="text-slate-200 font-medium">
              {topology.volumeMm3 !== null ? `${topology.volumeMm3.toFixed(1)} mm³` : '—'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
