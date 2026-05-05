import { create } from 'zustand';
import * as THREE from 'three';
import type { MaterialKey } from './lib/PhysicsEngine';
import type { StructuralAnalysis } from './lib/PhysicsEngine';

export type Gesture = 'Grab' | 'Release' | 'Rotate' | 'Scale' | 'None';
export type ShapeType = 'Cube' | 'Sphere' | 'Cylinder' | 'Table' | 'Dumbbell' | 'House';

interface AppState {
  gesture: Gesture;
  handPosition: THREE.Vector3;
  handRotation: THREE.Euler;
  cameraAccess: boolean;
  shape: ShapeType;
  material: MaterialKey;
  stressLevel: number;
  isStable: boolean;
  physicsAlert: string | null;
  selectedTime: number;
  appliedForce: number;
  modelLoaded: boolean;
  analysis: StructuralAnalysis | null;

  setGesture: (g: Gesture) => void;
  setHandTransform: (pos: THREE.Vector3, rot: THREE.Euler) => void;
  setCameraAccess: (access: boolean) => void;
  setShape: (shape: ShapeType) => void;
  setMaterial: (material: MaterialKey) => void;
  setAppliedForce: (force: number) => void;
  updatePhysics: (stress: number, isStable: boolean, alert: string | null) => void;
  setModelLoaded: (v: boolean) => void;
  setAnalysis: (a: StructuralAnalysis | null) => void;
}

export const useStore = create<AppState>((set) => ({
  gesture: 'None',
  handPosition: new THREE.Vector3(0, 0, 0),
  handRotation: new THREE.Euler(),
  cameraAccess: false,
  shape: 'Cube',
  material: 'Steel',
  stressLevel: 0,
  isStable: true,
  physicsAlert: null,
  selectedTime: 0,
  appliedForce: 0,
  modelLoaded: false,
  analysis: null,

  setGesture: (gesture) => set((state) => (state.gesture !== gesture ? { gesture } : {})),
  setHandTransform: (pos, rot) => set({ handPosition: pos, handRotation: rot }),
  setCameraAccess: (cameraAccess) => set({ cameraAccess }),
  setShape: (shape) => set({ shape, selectedTime: Date.now(), analysis: null }),
  setMaterial: (material) => set({ material, analysis: null }),
  setAppliedForce: (appliedForce) => set({ appliedForce }),
  updatePhysics: (stress, isStable, physicsAlert) => set({ stressLevel: stress, isStable, physicsAlert }),
  setModelLoaded: (modelLoaded) => set({ modelLoaded }),
  setAnalysis: (analysis) => set({ analysis }),
}));
