import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  RotateCcw,
  Save,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { toast } from '../../components/ui/Toast';
import { useAuthStore } from '../../store/useAuthStore';
import { canExportStep, useCadStore } from '../../store/useCadStore';
import { useProjectsStore } from '../../store/useProjectsStore';
import type { AnchorMode, Dimensions3D } from '../../types/cad';
import { generateExportFilename, sanitizeBaseName } from '../../utils/filename';
import { buildBinaryStlFromMesh } from '../../utils/stlExport';
import {
  formatDimension,
  formatDimensionNumber,
  formatScaleFactor,
  toMm,
} from '../../utils/units';

const ANCHOR_OPTIONS: { value: AnchorMode; label: string }[] = [
  { value: 'center', label: 'Model Center' },
  { value: 'min_z_center', label: 'Base Center (Min Z)' },
  { value: 'origin', label: 'World Origin (0,0,0)' },
];

export interface DimensionsPanelProps {
  onRequireAuth?: (message: string) => void;
}

export function DimensionsPanel({ onRequireAuth }: DimensionsPanelProps = {}) {
  const user = useAuthStore((s) => s.user);
  const hasModel = useCadStore((s) => s.hasModel);
  const filename = useCadStore((s) => s.filename);
  const fileSizeBytes = useCadStore((s) => s.fileSizeBytes);
  const cacheKey = useCadStore((s) => s.cacheKey);
  const originalDimensions = useCadStore((s) => s.originalDimensions);
  const currentDimensions = useCadStore((s) => s.currentDimensions);
  const scaleMode = useCadStore((s) => s.scaleMode);
  const mesh = useCadStore((s) => s.mesh);
  const anchor = useCadStore((s) => s.anchor);
  const preview = useCadStore((s) => s.preview);
  const isModified = useCadStore((s) => s.isModified);
  const displayUnit = useCadStore((s) => s.displayUnit);
  const validation = useCadStore((s) => s.validation);
  const workerStatus = useCadStore((s) => s.workerStatus);
  const workerError = useCadStore((s) => s.workerError);

  const setTargetDimension = useCadStore((s) => s.setTargetDimension);
  const setAnchor = useCadStore((s) => s.setAnchor);
  const setLivePreviewEnabled = useCadStore((s) => s.setLivePreviewEnabled);
  const applyChanges = useCadStore((s) => s.applyChanges);
  const resetToOriginal = useCadStore((s) => s.resetToOriginal);
  const exportStep = useCadStore((s) => s.exportStep);
  const markSaved = useCadStore((s) => s.markSaved);

  const activeProject = useProjectsStore((s) => s.activeProject);
  const saving = useProjectsStore((s) => s.saving);
  const saveNewProject = useProjectsStore((s) => s.saveNewProject);
  const saveNewVersion = useProjectsStore((s) => s.saveNewVersion);

  const [draftInputs, setDraftInputs] = useState<{
    length: string;
    depth: string;
    height: string;
  }>({ length: '', depth: '', height: '' });

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [versionLabel, setVersionLabel] = useState('');

  // Sync numeric draft inputs when targetDimensions or displayUnit changes
  useEffect(() => {
    if (!hasModel) return;
    setDraftInputs({
      length: formatDimensionNumber(preview.targetDimensions.length, displayUnit),
      depth: formatDimensionNumber(preview.targetDimensions.depth, displayUnit),
      height: formatDimensionNumber(preview.targetDimensions.height, displayUnit),
    });
  }, [
    hasModel,
    preview.targetDimensions.length,
    preview.targetDimensions.depth,
    preview.targetDimensions.height,
    displayUnit,
  ]);

  const isBusy = workerStatus === 'processing' || workerStatus === 'initializing';
  const exportAllowed = canExportStep({ hasModel, validation, preview, workerStatus });
  const saveDisabled = user
    ? preview.isDirty ||
      isBusy ||
      saving ||
      (activeProject ? !validation?.brepValid : (validation?.errors.length ?? 0) > 0)
    : !hasModel || isBusy;

  const handleAxisChange = (axis: keyof Dimensions3D, raw: string) => {
    setDraftInputs((prev) => ({ ...prev, [axis]: raw }));
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      setTargetDimension(axis, toMm(parsed, displayUnit));
    }
  };

  const handleApply = async () => {
    const ok = await applyChanges();
    if (ok) {
      const validBrep = useCadStore.getState().validation?.brepValid;
      if (validBrep) {
        toast.success('B-Rep updated', 'Exact OpenCascade geometry & bounding box verified.');
      } else {
        toast.info(
          'Dimensions applied (Mesh only)',
          '3D model & dimensions updated.',
        );
      }
    } else {
      const reason = useCadStore.getState().workerError ?? 'Geometry failed B-Rep validation.';
      toast.error('Transform rejected', reason);
    }
  };

  const handleReset = async () => {
    await resetToOriginal();
    toast.info('Model reset', 'Restored original STEP B-Rep geometry.');
  };

  const handleExportStep = async () => {
    if (!filename || !currentDimensions) return;
    const outName = generateExportFilename(
      filename,
      currentDimensions,
      activeProject ? activeProject.version_count + 1 : null,
    );
    try {
      const exported = await exportStep(outName);
      const blob = new Blob([exported.buffer], { type: 'application/step' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exported.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('STEP exported', `Downloaded ${exported.filename}`);
    } catch (err) {
      toast.error('Export failed', err instanceof Error ? err.message : 'Unable to export STEP');
    }
  };

  const handleExportStl = () => {
    if (!filename || !currentDimensions || !mesh) return;
    const stepName = generateExportFilename(
      filename,
      currentDimensions,
      activeProject ? activeProject.version_count + 1 : null,
    );
    const stlName = stepName.replace(/\.(step|stp)$/i, '.stl');
    const stlBuffer = buildBinaryStlFromMesh(mesh);
    const blob = new Blob([stlBuffer], { type: 'model/stl' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = stlName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('STL exported', `Downloaded ${stlName}`);
  };

  const openSaveDialog = () => {
    if (!user) {
      onRequireAuth?.('Sign in to save projects to Supabase.');
      return;
    }
    if (!filename) return;
    setProjectName(activeProject?.name ?? sanitizeBaseName(filename));
    setVersionLabel('');
    setSaveModalOpen(true);
  };

  const handleConfirmSave = async () => {
    if (!filename || !originalDimensions || !currentDimensions) return;

    try {
      if (activeProject) {
        const outName = generateExportFilename(
          filename,
          currentDimensions,
          activeProject.version_count + 1,
        );
        const exported = await exportStep(outName);
        const scaleX = currentDimensions.length / originalDimensions.length;
        const scaleY = currentDimensions.depth / originalDimensions.depth;
        const scaleZ = currentDimensions.height / originalDimensions.height;

        await saveNewVersion({
          projectId: activeProject.id,
          filename: outName,
          exportedBuffer: exported.buffer,
          checksumSha256: exported.checksumSha256,
          scaleMode,
          scaleX,
          scaleY,
          scaleZ,
          targetDimensions: currentDimensions,
          label: versionLabel.trim() || null,
        });
        markSaved();
        setSaveModalOpen(false);
        toast.success('Version saved', `Saved new version to "${activeProject.name}".`);
      } else {
        if (!cacheKey) {
          toast.error('Save failed', 'Original STEP buffer is missing from cache.');
          return;
        }
        const trimmedName = projectName.trim();
        if (!trimmedName) {
          toast.error('Project name required', 'Please enter a project name.');
          return;
        }

        let modifiedVersion:
          | {
              filename: string;
              exportedBuffer: ArrayBuffer;
              checksumSha256: string;
              scaleMode: typeof scaleMode;
              scaleX: number;
              scaleY: number;
              scaleZ: number;
              targetDimensions: Dimensions3D;
              label?: string | null;
            }
          | undefined;

        if (isModified && validation?.brepValid) {
          const outName = generateExportFilename(filename, currentDimensions, 1);
          const exported = await exportStep(outName);
          modifiedVersion = {
            filename: outName,
            exportedBuffer: exported.buffer,
            checksumSha256: exported.checksumSha256,
            scaleMode,
            scaleX: currentDimensions.length / originalDimensions.length,
            scaleY: currentDimensions.depth / originalDimensions.depth,
            scaleZ: currentDimensions.height / originalDimensions.height,
            targetDimensions: currentDimensions,
            label: versionLabel.trim() || 'Initial resize',
          };
        }

        const created = await saveNewProject({
          name: trimmedName,
          originalFilename: filename,
          originalSizeBytes: fileSizeBytes,
          originalBbox: originalDimensions,
          cacheKey,
          modifiedVersion,
        });
        markSaved();
        setSaveModalOpen(false);
        toast.success('Project saved', `Created "${created.name}" in cloud storage.`);
      }
    } catch (err) {
      toast.error('Save failed', err instanceof Error ? err.message : 'Unable to save project');
    }
  };

  if (!hasModel || !originalDimensions || !currentDimensions) {
    return (
      <section className="p-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Dimensions & Resize
        </h2>
        <p className="mt-2 text-xs text-slate-400">
          Load a STEP model to edit Length (X), Depth (Y), and Height (Z) dimensions.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Dimensions and Resize Controls" className="p-3 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Dimensions ({displayUnit})
        </h2>
      </div>

      {workerError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-300"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{workerError}</span>
        </div>
      )}

      {/* X / Y / Z Dimension Inputs */}
      <div className="space-y-3">
        {(
          [
            {
              key: 'length',
              label: 'Length (X)',
              dotClass: 'bg-[var(--cad-axis-x)]',
              orig: originalDimensions.length,
              target: preview.targetDimensions.length,
            },
            {
              key: 'depth',
              label: 'Depth (Y)',
              dotClass: 'bg-[var(--cad-axis-y)]',
              orig: originalDimensions.depth,
              target: preview.targetDimensions.depth,
            },
            {
              key: 'height',
              label: 'Height (Z)',
              dotClass: 'bg-[var(--cad-axis-z)]',
              orig: originalDimensions.height,
              target: preview.targetDimensions.height,
            },
          ] as const
        ).map((axis) => {
          const totalScale = axis.orig > 0 ? axis.target / axis.orig : 1;
          return (
            <div key={axis.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`dim-${axis.key}`}
                  className="flex items-center gap-1.5 font-medium text-slate-200"
                >
                  <span className={`h-2 w-2 rounded-full ${axis.dotClass}`} />
                  {axis.label}
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {formatScaleFactor(totalScale)}
                </span>
              </div>
              <Input
                id={`dim-${axis.key}`}
                type="number"
                step="any"
                min="0.001"
                disabled={isBusy}
                className="tabular-nums"
                value={draftInputs[axis.key]}
                onChange={(e) => handleAxisChange(axis.key, e.target.value)}
                rightAdornment={<span className="text-[11px] text-slate-400">{displayUnit}</span>}
              />
              <p className="text-[10px] text-slate-400 tabular-nums">
                Original: {formatDimension(axis.orig, displayUnit)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Anchor Selector */}
      <div className="space-y-1">
        <label htmlFor="anchor-select" className="text-xs font-medium text-slate-300">
          Scale Anchor
        </label>
        <select
          id="anchor-select"
          value={anchor}
          disabled={isBusy}
          onChange={(e) => setAnchor(e.target.value as AnchorMode)}
          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 text-xs text-slate-100 focus:border-sky-400"
        >
          {ANCHOR_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Live Preview Toggle */}
      <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 cursor-pointer">
        <div>
          <span className="text-xs font-medium text-slate-200">Live 3D Preview</span>
          <p className="text-[10px] text-slate-400">60fps mesh preview before B-Rep commit</p>
        </div>
        <input
          type="checkbox"
          checked={preview.enabled}
          onChange={(e) => setLivePreviewEnabled(e.target.checked)}
          className="h-4 w-4 accent-sky-400 rounded cursor-pointer"
        />
      </label>

      {/* Apply & Reset */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="primary"
          size="md"
          disabled={!preview.isDirty || isBusy}
          loading={isBusy}
          onClick={() => void handleApply()}
          icon={<Check className="h-3.5 w-3.5" />}
        >
          Apply
        </Button>
        <Button
          variant="secondary"
          size="md"
          disabled={(!isModified && !preview.isDirty) || isBusy}
          onClick={() => void handleReset()}
          icon={<RotateCcw className="h-3.5 w-3.5" />}
        >
          Reset
        </Button>
      </div>

      {/* Cloud Save & STEP Export */}
      <div className="pt-2 border-t border-slate-800 space-y-2">
        <Button
          variant="outline"
          size="md"
          className="w-full"
          disabled={saveDisabled}
          loading={saving}
          onClick={openSaveDialog}
          icon={<Save className="h-3.5 w-3.5 text-sky-400" />}
        >
          {activeProject ? 'Save New Version' : 'Save Project to Cloud'}
        </Button>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            size="md"
            className="w-full"
            disabled={!exportAllowed}
            title={
              exportAllowed
                ? 'Export valid B-Rep STEP file'
                : 'STEP export requires valid B-Rep geometry'
            }
            onClick={() => void handleExportStep()}
            icon={<Download className="h-3.5 w-3.5 text-emerald-400" />}
          >
            Export STEP
          </Button>
          <Button
            variant="secondary"
            size="md"
            className="w-full"
            disabled={!hasModel || !mesh || preview.isDirty || isBusy}
            title="Export current 3D model as binary STL"
            onClick={handleExportStl}
            icon={<Download className="h-3.5 w-3.5 text-sky-400" />}
          >
            Export STL
          </Button>
        </div>

        {preview.isDirty && (
          <p className="text-[11px] text-amber-400 text-center">
            Apply pending dimension changes to enable export.
          </p>
        )}
        {!preview.isDirty && hasModel && validation && !validation.brepValid && validation.errors.length > 0 && (
          <p className="text-[11px] text-rose-400 text-center">
            B-Rep geometry failed validation; Save &amp; Export STEP are disabled.
          </p>
        )}
      </div>

      {/* Save Project / Version Modal */}
      <Modal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title={activeProject ? 'Save New Project Version' : 'Save Project to Cloud'}
        description={
          activeProject
            ? `Creates a new verified B-Rep version under "${activeProject.name}".`
            : 'Uploads the original STEP file and records B-Rep metadata in your workspace.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaveModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saving}
              onClick={() => void handleConfirmSave()}
            >
              {activeProject ? 'Commit Version' : 'Create Project'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {!activeProject && (
            <Input
              label="Project Name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Mounting Bracket Rev A"
              required
            />
          )}
          {(activeProject || isModified) && (
            <Input
              label="Version Label (optional)"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="e.g. Scaled +15% for M6 clearance"
            />
          )}
        </div>
      </Modal>
    </section>
  );
}
