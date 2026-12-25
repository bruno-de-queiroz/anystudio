import type { Camera, StageFigure, StageScene, Who } from './types';

export interface StageEvents {
  onFigures?(who: Who): void;
  onSelect?(name: string): void;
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

  view(): StageScene {
    return this.look ? { ...this.scene, camera: this.look } : this.scene;
  }

  setFigure(name: string, figure: StageFigure): void {
    this.scene.who[name] = figure;
  }

  commit(who: Who = this.scene.who): void {
    this.scene = { ...this.scene, who };
    const saved = structuredClone(who);
    for (const p of Object.values(saved)) delete p.b;
    this.events().onFigures?.(saved);
  }

  looked(): void {
    this.events().onLook?.(this.look && { ...this.look });
  }
}
