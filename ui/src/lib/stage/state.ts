/* What the view holds between two changes of its owner: the figures being dragged, the free look and the chosen one */
import type { Camera, StageFigure, StageScene, Who } from './types';

export interface StageEvents {
  /** A gesture or a button has changed the figures: one step for the film. */
  onFigures?(who: Who): void;
  onSelect?(name: string): void;
  /** Looking around without moving the camera. null: back at the camera. */
  onLook?(look: Camera | null): void;
  onCamera?(camera: Camera): void;
}

export class StageState {
  scene!: StageScene;
  selected = '';
  look: Camera | null = null;
  held = false; // a figure in the hand stays there
  private given: Who | null = null;

  constructor(readonly events: () => StageEvents) {}

  setScene(scene: StageScene): void {
    const same = this.held || scene.who === this.given;
    const who = same ? this.scene.who : structuredClone(scene.who);
    if (!same) this.given = scene.who;
    this.scene = { ...scene, who };
  }

  /** The scene as it is seen: from the camera, or from where one looks. */
  view(): StageScene {
    return this.look ? { ...this.scene, camera: this.look } : this.scene;
  }

  setFigure(name: string, figure: StageFigure): void {
    this.scene.who[name] = figure;
  }

  commit(who: Who = this.scene.who): void {
    this.scene = { ...this.scene, who };
    this.events().onFigures?.(structuredClone(who));
  }

  looked(): void {
    this.events().onLook?.(this.look && { ...this.look });
  }
}
