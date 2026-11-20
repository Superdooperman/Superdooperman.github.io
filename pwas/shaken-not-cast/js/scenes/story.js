// Generic cutscene: a set, some actors, and a dialogue. Skippable.
import * as C from '../engine/palette.js';
import { W } from '../engine/gfx.js';
import { Dialogue, drawButton } from '../engine/ui.js';
import { figure } from '../art/chars.js';

export class StoryScene {
  // o: {set(g,t), actors:[{id,x,y,pose,flip}], lines, onDone, music, name}
  constructor(game, o) {
    this.game = game; this.o = o; this.t = 0; this.name = o.name || 'story';
    this.music = o.music ?? 'map';
    this.touch = { dirs: 'none', act: 'NEXT' };
    this.dlg = new Dialogue(game, o.lines, { onDone: () => this.finish() });
    this.finished = false;
  }
  finish() { if (this.finished) return; this.finished = true; this.o.onDone && this.o.onDone(); }
  update(dt) {
    this.t += dt;
    if (this.game.clicked('skip')) { this.game.sfx.play('back'); this.dlg.skipAll(); return; }
    this.dlg.update(dt);
  }
  draw(g) {
    const t = this.t;
    this.o.set(g, t);
    const speaking = this.dlg.line && this.dlg.line.who;
    for (const a of this.o.actors || []) {
      const bob = a.id === speaking ? -(Math.floor(t * 4) % 2) : 0;
      figure(g, a.x, a.y + bob, a.id, { pose: a.id === speaking && a.pose === 'stand' ? 'stand' : a.pose, flip: a.flip, t, sparkle: a.id === 'rob' && this.game.save.sparkle });
    }
    if (this.o.draw) this.o.draw(g, t);
    this.dlg.draw(g);
    if (!this.finished) drawButton(this.game, g, 'skip', W - 46, 3, 42, 12, 'SKIP ▶▶', { fill: C.OL0 });
  }
}
