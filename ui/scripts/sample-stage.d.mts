/* Types for the made-up scene, so the TypeScript tests and the comparison page can import it. */
import type { Camera, PlaceGeo, PlainGeo, StageFigure, StageScene, Vec3 } from '../src/lib/stage';

export const ROOM_CAM: Camera;
export const CAMERAS: Record<'home' | 'turned' | 'near' | 'high' | 'slid' | 'side', Camera>;
export const WHO: Record<string, StageFigure>;
export function sampleShape(w?: number, h?: number): { w: number; h: number; P: (Vec3 | null)[] };
export function sampleGeo(w?: number, h?: number): PlaceGeo;
export function encodeShape(shape: { w: number; h: number; P: (Vec3 | null)[] }): { width: number; height: number; data: Uint8ClampedArray };
export function roomPixels(w?: number, h?: number): { width: number; height: number; data: Uint8ClampedArray };
export const PLAIN_GEO: PlainGeo;
export const SHEETS: Record<string, [number, number, number, number, string][]>;
export function paintSheet(g: CanvasRenderingContext2D, pieces: [number, number, number, number, string][]): void;
export function oldAssets(): Record<string, unknown>[];
export function newScene(camera: Camera, url?: (name: string) => string): StageScene;
