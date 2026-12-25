import type * as THREE from 'three';
export interface Piece { readonly group: THREE.Group; readonly finished: boolean; readonly duration: number; update(dt: number): void; reset(): void; seek?(t: number): void; setOptions(o: Record<string, unknown>): void; setCameraPosition?(p: THREE.Vector3): void }
