import * as THREE from 'three';
import { Captain } from './captain';
import type { RoomId } from './hunt';
import type { Collider, Room } from './room';

const CREW = [
  { name: 'Cem', room: 'corridor', color: '#347d92', hair: 'short', beard: 'short', path: [[-3.4,.55],[3.4,.55]], lines: ['Kaptanım, devriye tamam. Halı yine benden hızlı yürümüş.', 'Gemide her şey yolunda. Yolların birazı yamuk.'] },
  { name: 'Ece', room: 'bridge', color: '#405b84', hair: 'short', beard: 'none', path: [[-2.6,.5],[-1,.5],[-1,1.5],[-2.6,1.5]], lines: ['Radar temiz kaptanım. Sadece çaydanlık yaklaşmakta.', 'Konumu sabitledik. Sandalyeyi sabitleyemedik.'] },
  { name: 'Nuri', room: 'mess', color: '#b96c37', hair: 'bald', beard: 'goatee', path: [[-2.9,1.65],[2.7,1.65]], lines: ['Çay düz, masa örtüsü tartışmalı.', 'Kahveniz hazır. Telvesinde yine vardiya çıktı.'] },
  { name: 'Derya', room: 'deck', color: '#55795c', hair: 'short', beard: 'none', path: [[-.8,-2.1],[1.8,-2.1],[1.8,-.8],[-.8,-.8]], lines: ['Halat sağlam kaptanım. Benim sabrımdan sağlam.', 'Ekipman yerinde. Deniz biraz fazla hareketli.'] },
] as const;

export class CrewPatrol {
  readonly people: { name: string; model: Captain; collider: Extract<Collider,{kind:'circle'}>; path: readonly (readonly number[])[]; waypoint: number; wait: number; line: number; lines: readonly string[] }[] = [];
  constructor(private room: Room, id: RoomId) {
    for (const spec of CREW) {
      if (spec.room !== id) continue;
      const model = new Captain({ uniform: spec.color, pants: '#263b50', hairStyle: spec.hair, beard: spec.beard, headScale: .96 });
      model.group.name = `crew-${spec.name}`;
      model.group.scale.setScalar(.88);
      model.group.position.set(spec.path[0][0],0,spec.path[0][1]);
      room.group.add(model.group);
      const collider = { kind: 'circle' as const, x: spec.path[0][0], z: spec.path[0][1], r: .22 };
      room.colliders.push(collider);
      this.people.push({ name: spec.name, model, collider, path: spec.path, waypoint: 1, wait: 0, line: 0, lines: spec.lines });
    }
  }
  update(dt: number, captain: THREE.Vector2, frozen: boolean): void {
    for (const p of this.people) {
      p.wait = Math.max(0,p.wait-dt);
      const pos = p.model.group.position;
      const near = Math.hypot(pos.x-captain.x,pos.z-captain.y) < .85;
      let speed = 0;
      if (!frozen && !near && p.wait <= 0) {
        const target = p.path[p.waypoint];
        const dx=target[0]-pos.x, dz=target[1]-pos.z, distance=Math.hypot(dx,dz);
        if (distance < .04) { p.waypoint=(p.waypoint+1)%p.path.length; p.wait=.6; }
        else {
          const step=Math.min(distance,dt*.65);
          const x=pos.x+dx/distance*step, z=pos.z+dz/distance*step;
          if (this.free(x,z,p.collider)) { pos.x=x; pos.z=z; speed=.65; p.model.group.rotation.y=Math.atan2(dx,dz); }
          else { p.waypoint=(p.waypoint+1)%p.path.length; p.wait=.6; }
        }
      } else if (near) p.model.group.rotation.y=Math.atan2(captain.x-pos.x,captain.y-pos.z);
      p.collider.x=pos.x; p.collider.z=pos.z;
      pos.y=this.room.floorHeight(pos.x,pos.z);
      p.model.update(dt,speed);
    }
  }
  private free(x:number,z:number,own:Collider):boolean {
    if(Math.abs(x)>this.room.w-.25 || Math.abs(z)>this.room.d-.25) return false;
    return this.room.colliders.every(c => c===own || (c.kind==='box'
      ? x<c.x0-.22 || x>c.x1+.22 || z<c.z0-.22 || z>c.z1+.22
      : Math.hypot(x-c.x,z-c.z)>c.r+.22));
  }
  /** Sohbet süresince kişi durur ve kaptana bakar. */
  hold(name: string, on: boolean): void {
    const p = this.people.find((x) => x.name === name);
    if (p) p.wait = on ? 1e9 : 1.5;
  }
  talk(name: string): string {
    const p=this.people.find(p=>p.name===name)!;
    p.wait=5;
    return `${p.name}: ${p.lines[p.line++ % p.lines.length]}`;
  }
  dispose():void {
    for(const p of this.people) {
      p.model.group.removeFromParent(); p.model.dispose();
      const i=this.room.colliders.indexOf(p.collider);
      if(i>=0) this.room.colliders.splice(i,1);
    }
    this.people.length=0;
  }
}
