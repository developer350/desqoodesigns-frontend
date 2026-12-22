import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Box as BoxIcon,
  Eye,
  Grid3X3,
  Maximize2,
  RotateCcw,
  Ruler,
} from 'lucide-react';
import { useCadStore } from '../../store/useCadStore';
import { getAnchorPoint } from '../../workers/cadGeometry';
import { formatDimension } from '../../utils/units';
import { Badge } from '../ui/Badge';
import { Spinner } from '../ui/Spinner';

export function CadViewport() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const pivotGroupRef = useRef<THREE.Group | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);
  const bboxGroupRef = useRef<THREE.Group | null>(null);

  const [showGrid, setShowGrid] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);

  const hasModel = useCadStore((s) => s.hasModel);
  const mesh = useCadStore((s) => s.mesh);
  const bbox = useCadStore((s) => s.bbox);
  const anchor = useCadStore((s) => s.anchor);
  const preview = useCadStore((s) => s.preview);
  const validation = useCadStore((s) => s.validation);
  const displayUnit = useCadStore((s) => s.displayUnit);
  const workerStatus = useCadStore((s) => s.workerStatus);
  const workerProgress = useCadStore((s) => s.workerProgress);

  const fitCameraToCurrentModel = useCallback(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const currentBbox = useCadStore.getState().bbox;
    if (!camera || !controls) return;

    if (!currentBbox) {
      camera.position.set(140, -140, 110);
      controls.target.set(0, 0, 0);
      controls.update();
      return;
    }

    const [cx, cy, cz] = currentBbox.center;
    const { length, depth, height } = currentBbox.dimensions;
    const maxDim = Math.max(length, depth, height, 10);
    const dist = maxDim * 1.9;

    camera.position.set(cx + dist * 0.72, cy - dist * 0.72, cz + dist * 0.56);
    camera.near = Math.max(0.01, maxDim * 0.001);
    camera.far = Math.max(10000, maxDim * 100);
    camera.updateProjectionMatrix();

    controls.target.set(cx, cy, cz);
    controls.update();
  }, []);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d16');
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50000);
    // Z-up CAD coordinate convention
    camera.up.set(0, 0, 1);
    camera.position.set(140, -140, 110);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.target.set(0, 0, 0);
    controls.update();
    controlsRef.current = controls;

    // CAD studio lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.55);
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.65);
    hemi.position.set(0, 0, 500);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(250, -200, 350);
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    fillLight.position.set(-220, 240, 140);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.35);
    rimLight.position.set(0, 260, -160);
    scene.add(ambient, hemi, keyLight, fillLight, rimLight);

    // XY Grid & RGB Axes (X: Red, Y: Green, Z: Blue)
    const gridGroup = new THREE.Group();
    const grid = new THREE.GridHelper(400, 40, 0x334155, 0x1e293b);
    grid.rotation.x = Math.PI / 2; // Rotate XZ grid onto XY plane for Z-up
    gridGroup.add(grid);

    const axes = new THREE.AxesHelper(60);
    gridGroup.add(axes);
    scene.add(gridGroup);
    gridGroupRef.current = gridGroup;

    // Pivot group for 60fps visual scale preview + inner model group
    const pivotGroup = new THREE.Group();
    const modelGroup = new THREE.Group();
    pivotGroup.add(modelGroup);
    scene.add(pivotGroup);
    pivotGroupRef.current = pivotGroup;
    modelGroupRef.current = modelGroup;

    const bboxGroup = new THREE.Group();
    pivotGroup.add(bboxGroup);
    bboxGroupRef.current = bboxGroup;

    let animFrameId = 0;
    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Toggle grid & axes visibility
  useEffect(() => {
    if (gridGroupRef.current) {
      gridGroupRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Toggle bounding box wireframe visibility
  useEffect(() => {
    if (bboxGroupRef.current) {
      bboxGroupRef.current.visible = showDimensions;
    }
  }, [showDimensions]);

  // Rebuild Three.js geometry whenever tessellated mesh or bbox changes
  useEffect(() => {
    const modelGroup = modelGroupRef.current;
    const pivotGroup = pivotGroupRef.current;
    const bboxGroup = bboxGroupRef.current;
    if (!modelGroup || !pivotGroup || !bboxGroup) return;

    // Dispose previous geometries/materials
    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        if (!child) break;
        grp.remove(child);
        if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      }
    };

    clearGroup(modelGroup);
    clearGroup(bboxGroup);

    if (!mesh || !bbox) {
      pivotGroup.position.set(0, 0, 0);
      pivotGroup.scale.set(1, 1, 1);
      return;
    }

    const [ax, ay, az] = getAnchorPoint(bbox, anchor);
    pivotGroup.position.set(ax, ay, az);
    pivotGroup.scale.set(1, 1, 1);

    // Solid shaded B-Rep mesh
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geometry.translate(-ax, -ay, -az);
    geometry.computeBoundingSphere();

    const material = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.35,
      roughness: 0.38,
      side: THREE.DoubleSide,
    });
    const solidMesh = new THREE.Mesh(geometry, material);
    modelGroup.add(solidMesh);

    // Crisp CAD B-Rep edge lines
    if (mesh.edgePositions.length > 0) {
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.BufferAttribute(mesh.edgePositions, 3));
      edgeGeo.translate(-ax, -ay, -az);
      const edgeMat = new THREE.LineBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.75,
      });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      modelGroup.add(edges);
    }

    // Bounding box wireframe in pivot local space
    const box = new THREE.Box3(
      new THREE.Vector3(bbox.min[0] - ax, bbox.min[1] - ay, bbox.min[2] - az),
      new THREE.Vector3(bbox.max[0] - ax, bbox.max[1] - ay, bbox.max[2] - az),
    );
    const boxHelper = new THREE.Box3Helper(box, new THREE.Color(0x38bdf8));
    bboxGroup.add(boxHelper);

    fitCameraToCurrentModel();
  }, [mesh, bbox, anchor, fitCameraToCurrentModel]);

  // 60fps transient visual scale preview without WASM re-tessellation
  useEffect(() => {
    const pivotGroup = pivotGroupRef.current;
    if (!pivotGroup) return;

    if (preview.enabled && preview.isDirty) {
      pivotGroup.scale.set(preview.scale.x, preview.scale.y, preview.scale.z);
    } else {
      pivotGroup.scale.set(1, 1, 1);
    }
  }, [preview.enabled, preview.isDirty, preview.scale.x, preview.scale.y, preview.scale.z]);

  const activeDims = preview.isDirty ? preview.targetDimensions : bbox?.dimensions ?? null;

  const isPreviewMode = preview.enabled && preview.isDirty;
  const isBusy = workerStatus === 'processing' || workerStatus === 'initializing';

  return (
    <div className="relative h-full w-full select-none">
      {/* Three.js Canvas Mount */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left Geometry Mode & Validation Status */}
      {hasModel && (
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          {isPreviewMode ? (
            <Badge variant="warning" className="backdrop-blur-xs">
              <Eye className="h-3 w-3" />
              Visual Preview (Mesh)
            </Badge>
          ) : preview.isDirty && !preview.enabled ? (
            <Badge variant="warning" className="backdrop-blur-xs">
              Unapplied Edits
            </Badge>
          ) : validation?.brepValid ? (
            <Badge variant="success" className="backdrop-blur-xs">
              <BoxIcon className="h-3 w-3" />
              Verified B-Rep Geometry
            </Badge>
          ) : (
            <Badge variant="danger" className="backdrop-blur-xs">
              Invalid B-Rep
            </Badge>
          )}
        </div>
      )}

      {/* Top-right Viewport Controls */}
      <div className="absolute top-3 right-3 flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/85 p-1 backdrop-blur-xs">
        <button
          type="button"
          onClick={fitCameraToCurrentModel}
          title="Fit Model to View"
          aria-label="Fit Model to View"
          className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-sky-300 cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (cameraRef.current && controlsRef.current) {
              cameraRef.current.position.set(140, -140, 110);
              controlsRef.current.target.set(0, 0, 0);
              controlsRef.current.update();
            }
          }}
          title="Reset Camera"
          aria-label="Reset Camera"
          className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 hover:text-sky-300 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          title="Toggle XY Grid & Axes"
          aria-label="Toggle XY Grid & Axes"
          aria-pressed={showGrid}
          className={`rounded-md p-1.5 cursor-pointer ${
            showGrid ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          <Grid3X3 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setShowDimensions((v) => !v)}
          title="Toggle Bounding Box & Dimensions"
          aria-label="Toggle Bounding Box & Dimensions"
          aria-pressed={showDimensions}
          className={`rounded-md p-1.5 cursor-pointer ${
            showDimensions ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:bg-slate-800'
          }`}
        >
          <Ruler className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom-left Dimension Indicators HUD */}
      {hasModel && activeDims && showDimensions && (
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/85 px-3 py-1.5 text-xs backdrop-blur-xs tabular-nums">
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="h-2 w-2 rounded-full bg-[var(--cad-axis-x)]" />
            <span className="text-slate-400">X Length:</span>
            <span className="font-medium">{formatDimension(activeDims.length, displayUnit)}</span>
          </span>
          <span className="text-slate-700">|</span>
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="h-2 w-2 rounded-full bg-[var(--cad-axis-y)]" />
            <span className="text-slate-400">Y Depth:</span>
            <span className="font-medium">{formatDimension(activeDims.depth, displayUnit)}</span>
          </span>
          <span className="text-slate-700">|</span>
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="h-2 w-2 rounded-full bg-[var(--cad-axis-z)]" />
            <span className="text-slate-400">Z Height:</span>
            <span className="font-medium">{formatDimension(activeDims.height, displayUnit)}</span>
          </span>
        </div>
      )}

      {/* Empty State */}
      {!hasModel && !isBusy && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 px-6 py-5 backdrop-blur-xs max-w-sm">
            <BoxIcon className="mx-auto h-9 w-9 text-sky-400/80" />
            <h3 className="mt-3 text-sm font-semibold text-slate-200">
              3D B-Rep CAD Viewport Ready
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Import a <code className="text-sky-300">.step</code> or{' '}
              <code className="text-sky-300">.stp</code> file from the left panel or open a saved
              project to inspect and resize exact B-Rep geometry.
            </p>
          </div>
        </div>
      )}

      {/* Worker Loading Overlay */}
      {isBusy && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs">
          <div className="w-72 rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <Spinner size="md" className="text-sky-400" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-100">
                  {workerProgress?.stage ?? 'Processing CAD geometry…'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                  OpenCascade WASM • {workerProgress?.percent ?? 0}%
                </p>
              </div>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-sky-400 transition-all duration-200"
                style={{ width: `${Math.max(8, workerProgress?.percent ?? 15)}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
