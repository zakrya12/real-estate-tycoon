import * as THREE from "three";
import { mat } from "./materials";

export interface PersonOptions {
  shirt: number;
  pants: number;
  skin?: number;
  hair?: number;
  outfit?: "casual" | "suit" | "worker" | "thobe";
}
export interface Person { group: THREE.Group; animate: (phase: number, amount: number) => void }

const sphere = (w: number, h: number, d: number, sx = 1, sy = 1, sz = 1) => {
  const g = new THREE.SphereGeometry(1, 28, 20); g.scale(w * sx, h * sy, d * sz); return g;
};
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 8, 18);

/** A higher-detail, anatomically proportioned procedural character. Front faces +Z. */
export function person(o: PersonOptions): Person {
  const outfit = o.outfit ?? "casual";
  const skin = mat.color(o.skin ?? 0xb97855, 0.82);
  const shirt = mat.color(o.shirt, 0.88);
  const pants = mat.color(o.pants, 0.9);
  const hair = mat.color(o.hair ?? 0x17120f, 0.92);
  const shoe = mat.color(0x17191d, 0.48, 0.08);
  const dark = mat.color(0x25282d, 0.78);
  const white = mat.color(0xf5f1e8, 0.55);
  const group = new THREE.Group();
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, x:number,y:number,z:number, rz=0) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x,y,z); m.rotation.z=rz; m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
  };
  const box = (parent: THREE.Object3D, material: THREE.Material, w:number,h:number,d:number,x:number,y:number,z:number, rz=0) => {
    const m=add(parent,new THREE.BoxGeometry(w,h,d),material,x,y,z,rz); return m;
  };
  const cyl = (parent: THREE.Object3D, material: THREE.Material, rt:number,rb:number,h:number,x:number,y:number,z:number) => add(parent,new THREE.CylinderGeometry(rt,rb,h,20),material,x,y,z);

  // Legs: tapered upper/lower limbs, articulated at hip and knee.
  const legs: THREE.Group[]=[]; const knees: THREE.Group[]=[]; const arms: THREE.Group[]=[]; const elbows: THREE.Group[]=[];
  const pelvis = add(group, sphere(.205,.16,.135), pants, 0,.96,0);
  if (outfit === "thobe") {
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(.19,.29,.98,32,1,false), shirt);
    robe.position.y=.66; robe.castShadow=true; robe.receiveShadow=true; group.add(robe);
    // natural cloth folds and front placket
    for(let i=-2;i<=2;i++) box(group,mat.color(o.shirt,0.98),.012,.78,.012,i*.065,.66,.285);
    box(group,mat.color(0xd7d4cb),.018,.65,.012,0,.72,.292);
  } else {
    // shaped torso, shoulders and chest
    add(group,sphere(.235,.34,.145,1,.98,1),shirt,0,1.29,0);
    add(group,sphere(.285,.135,.15),shirt,0,1.48,0);
    box(group,shirt,.105,.16,.025,0,1.49,.15);
    if(outfit === "suit") {
      // jacket fronts, lapels, shirt and tie
      add(group,sphere(.205,.31,.153),mat.color(o.shirt,0.78),0,1.29,.018);
      const jacket=mat.color(o.shirt,0.82);
      const lapelL=box(group,jacket,.105,.31,.025,-.09,1.42,.151,-.27);
      const lapelR=box(group,jacket,.105,.31,.025,.09,1.42,.151,.27);
      box(group,white,.105,.29,.018,0,1.34,.162);
      const tie=mat.color(0x8a2530,0.48);
      add(group,new THREE.ConeGeometry(.047,.09,4),tie,0,1.48,.18,Math.PI);
      add(group,new THREE.ConeGeometry(.027,.25,4),tie,0,1.29,.183,Math.PI);
      box(group,dark,.012,.012,.012,-.11,1.22,.17); box(group,dark,.012,.012,.012,-.11,1.29,.17);
      void lapelL; void lapelR;
    }
    if(outfit === "worker") {
      const vest=mat.color(0xf08a19,.7);
      add(group,sphere(.245,.25,.17),vest,0,1.31,.035);
      box(group,white,.045,.45,.012,-.12,1.32,.17); box(group,white,.045,.45,.012,.12,1.32,.17);
      box(group,mat.color(0x30343a),.08,.25,.018,0,1.29,.19);
    }
  }

  for(const s of [-1,1]) {
    const hip=new THREE.Group(); hip.position.set(s*.115,.91,0); group.add(hip);
    add(hip,capsule(.083,.25),pants,0,-.20,0);
    const knee=new THREE.Group(); knee.position.y=-.40; hip.add(knee);
    add(knee,capsule(.067,.27),pants,0,-.17,0);
    add(knee,sphere(.074,.055,.085),pants,0,-.02,.005);
    const foot=add(knee,new THREE.BoxGeometry(.13,.105,.28),shoe,0,-.365,.075);
    foot.geometry.translate(0,0,.035);
    box(knee,mat.color(0x34363a),.125,.025,.20,0,-.421,.09);
    legs.push(hip); knees.push(knee);

    const shoulder=new THREE.Group(); shoulder.position.set(s*.285,1.48,0); group.add(shoulder);
    add(shoulder,sphere(.105,.12,.115),shirt,0,-.035,0);
    add(shoulder,capsule(.067,.22),shirt,0,-.19,0,-s*.04);
    const elbow=new THREE.Group(); elbow.position.y=-.31; shoulder.add(elbow);
    add(elbow,sphere(.063,.07,.067),shirt,0,0,0);
    add(elbow,capsule(.052,.20),outfit === "casual" ? skin : shirt,0,-.14,0);
    add(elbow,sphere(.055,.07,.052),skin,0,-.29,.005);
    // individual fingers and thumb
    for(let f=0;f<4;f++) add(elbow,capsule(.012,.055),skin,-.033+f*.022,-.355,.018);
    add(elbow,capsule(.014,.045),skin,s*.065,-.32,.035,s*.55);
    arms.push(shoulder); elbows.push(elbow);
  }

  // Neck and realistic head silhouette
  cyl(group,skin,.067,.073,.13,0,1.61,0);
  add(group,sphere(.139,.18,.132,.98,1.08,1),skin,0,1.81,.012);
  // jaw and cheek volume
  add(group,sphere(.112,.085,.105),skin,0,1.735,.047);
  for(const s of [-1,1]) {
    add(group,sphere(.032,.047,.025),skin,s*.139,1.805,0);
    add(group,sphere(.033,.021,.014),mat.color(0x9d6250),s*.139,1.805,.019);
    // eye sockets, whites, irises and eyebrows
    add(group,sphere(.033,.023,.012),mat.color(0x765448),s*.052,1.835,.125);
    add(group,sphere(.023,.015,.012),white,s*.052,1.837,.135);
    add(group,sphere(.010,.012,.008),mat.color(0x39251d),s*.052,1.837,.146);
    box(group,hair,.061,.014,.018,s*.052,1.87,.126,s*.04);
    add(group,sphere(.044,.012,.012),hair,s*.052,1.866,.13);
  }
  // nose bridge, tip, nostrils and mouth
  add(group,new THREE.ConeGeometry(.025,.095,12),skin,0,1.79,.151,Math.PI);
  add(group,sphere(.026,.018,.023),skin,0,1.755,.157);
  add(group,sphere(.009,.006,.006),mat.color(0x56362d),-.014,1.75,.174);
  add(group,sphere(.009,.006,.006),mat.color(0x56362d),.014,1.75,.174);
  box(group,mat.color(0x70443b),.052,.009,.009,0,1.714,.145);
  // hair cap with side/back coverage
  add(group,sphere(.143,.083,.14,1,1,.98),hair,0,1.92,-.012);
  add(group,sphere(.13,.055,.09),hair,0,1.884,-.092);
  if(outfit === "worker") {
    add(group,new THREE.CylinderGeometry(.155,.16,.035,32),mat.color(0xf0b51d,.55),0,2.005,0);
    add(group,new THREE.SphereGeometry(.145,24,12,0,Math.PI*2,0,Math.PI/2),mat.color(0xf0b51d,.55),0,2.02,0);
  }
  if(outfit === "thobe") {
    // white ghutra with black agal, layered folds
    add(group,sphere(.155,.07,.15),white,0,1.965,-.005);
    const ghutra=add(group,new THREE.ConeGeometry(.155,.20,32,1,true),white,0,1.88,-.02);
    ghutra.scale.set(1,1,.95);
    add(group,new THREE.TorusGeometry(.112,.014,8,32),dark,0,2.005,-.005);
  }
  // belt and polished shoes
  if(outfit !== "thobe") {
    box(group,dark,.34,.045,.27,0,.965,0);
    box(group,mat.color(0xc1a15c,.28,.75),.045,.035,.012,0,.965,.14);
  }
  // subtle ground-contact shadow is handled by the world lighting

  return { group, animate:(p,a)=>{
    for(let i=0;i<2;i++) {
      const ph=p+i*Math.PI;
      legs[i].rotation.x=Math.sin(ph)*.48*a;
      knees[i].rotation.x=Math.max(0,Math.cos(ph))*.72*a;
      arms[i].rotation.x=-Math.sin(ph)*.38*a;
      elbows[i].rotation.x=-.12-.2*a;
    }
    group.position.y=Math.abs(Math.cos(p*2))*.025*a;
  }};
}
