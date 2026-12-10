// The see-through bubble and name around each list in the 3D graph.
import { BackSide, Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import SpriteText from 'three-spritetext';
import type { GGroup } from './graph3dLayout.ts';

export interface Bubble extends GGroup { name: string; color: string; active: boolean }

const SPHERE = new SphereGeometry(1, 32, 24); // shared, scaled per bubble
const noRaycast = () => {}; // bubbles must not swallow clicks meant for the balls inside

export function buildBubbles(bubbles: Bubble[]): Group {
  const all = new Group();
  for (const b of bubbles) {
    const shell = new Mesh(SPHERE, new MeshBasicMaterial({
      color: b.color, transparent: true, opacity: b.active ? 0.16 : 0.05, side: BackSide, depthWrite: false,
    }));
    shell.position.set(b.x, b.y, b.z);
    shell.scale.setScalar(b.r);
    shell.raycast = noRaycast;

    const title = new SpriteText(b.name, 0.026, b.color);
    title.fontWeight = 'bold';
    title.material.sizeAttenuation = false;
    title.material.depthWrite = false;
    title.material.opacity = b.active ? 1 : 0.45;
    title.position.set(b.x, b.y + b.r + 14, b.z);
    title.raycast = noRaycast;
    all.add(shell, title);
  }
  return all;
}

export function disposeBubbles(all: Group) {
  all.removeFromParent();
  for (const o of all.children as (Mesh<SphereGeometry, MeshBasicMaterial> | SpriteText)[]) {
    if (o instanceof SpriteText) o.material.map?.dispose();
    o.material.dispose();
  }
}
