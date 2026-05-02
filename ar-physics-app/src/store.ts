import { create } from 'zustand';
import * as THREE from 'three';
import type { PhysicsValidation, StructureComparison } from './lib/PhysicsEngine';

export type Gesture = 'Grab' | 'Release' | 'Rotate' | 'Scale' | 'None';
export type AppMode = 'explore' | 'compare';

interface AppState {
  /* Gesture / hand tracking */
  gesture: Gesture;
  handPosition: THREE.Vector3;
  handRotation: THREE.Euler;
  cameraAccess: boolean;
  modelLoaded: boolean;

  /* Structure selection */
  mode: AppMode;
  activeStructure: string;
  compareA: string;
  compareB: string;
  stressHeatmap: boolean;

  /* Physics results */
  physicsResult: PhysicsValidation | null;
  comparisonResult: StructureComparison | null;

  /* Actions */
  setGesture: (g: Gesture) => void;
  setHandTransform: (pos: THREE.Vector3, rot: THREE.Euler) => void;
  setCameraAccess: (v: boolean) => void;
  setModelLoaded: (v: boolean) => void;
  setMode: (m: AppMode) => void;
  setActiveStructure: (k: string) => void;
  setCompareA: (k: string) => void;
  setCompareB: (k: string) => void;
  toggleStressHeatmap: () => void;
  setPhysicsResult: (r: PhysicsValidation | null) => void;
  setComparisonResult: (r: StructureComparison | null) => void;
}

export const useStore = create<AppState>((set) => ({
  gesture: 'None',
  handPosition: new THREE.Vector3(0, 0, 0),
  handRotation: new THREE.Euler(),
  cameraAccess: false,
  modelLoaded: false,

  mode: 'explore',
  activeStructure: 'wide_column',
  compareA: 'wide_column',
  compareB: 'narrow_tower',
  stressHeatmap: false,

  physicsResult: null,
  comparisonResult: null,

  setGesture: (gesture) => set((s) => (s.gesture !== gesture ? { gesture } : {})),
  setHandTransform: (pos, rot) => set({ handPosition: pos, handRotation: rot }),
  setCameraAccess: (cameraAccess) => set({ cameraAccess }),
  setModelLoaded: (modelLoaded) => set({ modelLoaded }),
  setMode: (mode) => set({ mode, physicsResult: null, comparisonResult: null }),
  setActiveStructure: (activeStructure) => set({ activeStructure, physicsResult: null }),
  setCompareA: (compareA) => set({ compareA, comparisonResult: null }),
  setCompareB: (compareB) => set({ compareB, comparisonResult: null }),
  toggleStressHeatmap: () => set((s) => ({ stressHeatmap: !s.stressHeatmap })),
  setPhysicsResult: (physicsResult) => set({ physicsResult }),
  setComparisonResult: (comparisonResult) => set({ comparisonResult }),
}));
