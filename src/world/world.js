import { Terrain } from './terrain.js';
import { Flora } from './flora.js';
export class World { constructor(scene, tex, q) { this.terrain = new Terrain(scene, tex, q); this.flora = new Flora(scene, this.terrain, tex, q); this.ground = this.terrain.ground; }
  update(cam, c, dew = 1) { this.terrain.update(c); this.flora.update(cam, c, dew); } }
