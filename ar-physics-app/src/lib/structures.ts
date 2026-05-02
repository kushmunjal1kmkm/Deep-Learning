/**
 * Predefined structural models for stability analysis and comparison.
 * Each structure is a collection of primitive elements (box, cylinder, sphere)
 * arranged to demonstrate different structural behaviors.
 */

import type { StructuralElement } from './PhysicsEngine';

export interface StructureDefinition {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  category: 'stable' | 'unstable';
  accent: string;
  elements: (StructuralElement & { label?: string })[];
}

export const STRUCTURES: Record<string, StructureDefinition> = {
  wide_column: {
    key: 'wide_column',
    label: 'Wide-Base Column',
    shortLabel: 'Wide Base',
    description:
      'Broad foundation with proportional column — low center of gravity and excellent lateral stability.',
    category: 'stable',
    accent: '#4361ee',
    elements: [
      { type: 'box', scale: [3.0, 0.3, 3.0], position: [0, 0.15, 0], label: 'Wide Base' },
      { type: 'cylinder', scale: [1.2, 2.0, 1.2], position: [0, 1.3, 0], label: 'Column' },
      { type: 'box', scale: [2.0, 0.25, 2.0], position: [0, 2.55, 0], label: 'Capital' },
    ],
  },
  narrow_tower: {
    key: 'narrow_tower',
    label: 'Narrow-Base Tower',
    shortLabel: 'Narrow Base',
    description:
      'Minimal base supporting a tall slender column with heavy top — high slenderness and buckling risk.',
    category: 'unstable',
    accent: '#ef233c',
    elements: [
      { type: 'box', scale: [0.6, 0.2, 0.6], position: [0, 0.1, 0], label: 'Tiny Base' },
      {
        type: 'cylinder',
        scale: [0.35, 3.5, 0.35],
        position: [0, 1.95, 0],
        label: 'Slender Column',
      },
      { type: 'box', scale: [1.8, 0.25, 1.8], position: [0, 3.85, 0], label: 'Heavy Top' },
    ],
  },
  cantilever: {
    key: 'cantilever',
    label: 'Cantilever Beam',
    shortLabel: 'Cantilever',
    description:
      'Horizontal beam fixed at one end — high bending stress at the support, no load path at the free end.',
    category: 'unstable',
    accent: '#f77f00',
    elements: [
      {
        type: 'box',
        scale: [1.2, 2.5, 1.2],
        position: [-2.0, 1.25, 0],
        label: 'Wall Support',
      },
      {
        type: 'box',
        scale: [3.5, 0.3, 1.0],
        position: [0.5, 2.65, 0],
        label: 'Cantilever Arm',
      },
    ],
  },
  supported_beam: {
    key: 'supported_beam',
    label: 'Supported Beam',
    shortLabel: 'Supported',
    description:
      'Beam resting on two columns — load distributed to both supports, minimal overturning risk.',
    category: 'stable',
    accent: '#06d6a0',
    elements: [
      { type: 'box', scale: [0.6, 2.0, 0.6], position: [-2.5, 1.0, 0], label: 'Left Column' },
      { type: 'box', scale: [0.6, 2.0, 0.6], position: [2.5, 1.0, 0], label: 'Right Column' },
      { type: 'box', scale: [5.5, 0.3, 1.0], position: [0, 2.15, 0], label: 'Beam' },
    ],
  },
};

export const STRUCTURE_KEYS = Object.keys(STRUCTURES);
