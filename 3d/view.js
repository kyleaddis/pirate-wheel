// The 3D picture: sea, sky, ship, creatures, weather and effects.
// game.js decides what happens; this file only shows it.
//
// The ship and camera never move. Everything else sits in `world`, which rolls the other way when the
// iPad is turned, so the horizon stays level. Things at sea have a compass bearing (b) and distance (d).
import * as T from './vendor/engine.js';

const { sin, cos, abs, max, min, PI, hypot, atan2, floor, exp, random } = Math;
const TAU = PI * 2;
const R = (a, b) => a + random() * (b - a);
const pick = a => a[floor(random() * a.length)];
const clamp = (v, a, b) => max(a, min(b, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) };
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a };
const v3 = (x, y, z) => new T.Vector3(x, y, z);

const EYE = v3(0, 3.65, 1.5), WATER = -2.2, WHEEL = v3(0, 1.62, -1.2);
let scene, cam, renderer, world, shipG, ocean, sky, sun, hemi, lamp, fireLight, skyG, M = {}, parts, sparks, S, t = 0, W = 1, H = 1, ratio = 1;
const travel = { x: 0, z: 0 };
const U = { time: { value: 0 }, head: { value: 0 }, trav: { value: new T.Vector2() }, amp: { value: 1 } };

/* ---------- colours through the day and weather ---------- */
const C = h => new T.Color(h);
const PAL = {
  day: { st: '#1569c4', sm: '#4fa6e8', sb: '#d6f1ff', wt: '#33bfd2', wb: '#0a5f9e', sun: '#fff3d0', cl: '#ffffff', cs: '#a9c9e8', land: '#7aa3bd' },
  dusk: { st: '#27357f', sm: '#c0628a', sb: '#ffc070', wt: '#b8746a', wb: '#1b2f63', sun: '#ffa04a', cl: '#ffd0b4', cs: '#9a6489', land: '#5a466f' },
  night: { st: '#040822', sm: '#101c52', sb: '#2a3a76', wt: '#23407c', wb: '#050d2a', sun: '#a9bcff', cl: '#46568c', cs: '#19224a', land: '#111a3b' },
  snow: { st: '#8d9aa8', sm: '#b9c4cf', sb: '#e4eaef', wt: '#7d9fb3', wb: '#2b4a63', sun: '#ffffff', cl: '#f2f5f8', cs: '#b4bfca', land: '#d2dce4' },
  storm: { st: '#262f39', sm: '#434f5b', sb: '#74828d', wt: '#3f6470', wb: '#0f2430', sun: '#cfd6dc', cl: '#5b6672', cs: '#323b45', land: '#38424b' },
  lava: { st: '#360d09', sm: '#862812', sb: '#ff9848', wt: '#a8503a', wb: '#33121a', sun: '#ffb06a', cl: '#8c5a4a', cs: '#4b2a24', land: '#47201a' }
};
for (const k in PAL) for (const c in PAL[k]) PAL[k][c] = C(PAL[k][c]);
const TK = [[0, 'day'], [150, 'day'], [180, 'dusk'], [205, 'night'], [255, 'night'], [280, 'dusk'], [300, 'day']];
const P = {}; for (const c in PAL.day) P[c] = PAL.day[c].clone();
let night = 0, sunEl = 1, stormy = 0;
function palette() {
  const s = (t + 30) % 300; let a = 'day', b = 'day', k = 0;
  for (let i = 0; i < TK.length - 1; i++) if (s >= TK[i][0] && s < TK[i + 1][0]) { a = TK[i][1]; b = TK[i + 1][1]; k = (s - TK[i][0]) / (TK[i + 1][0] - TK[i][0]); break }
  for (const c in P) P[c].copy(PAL[a][c]).lerp(PAL[b][c], k);
  night = a === 'night' ? (b === 'night' ? 1 : 1 - k) : (b === 'night' ? k : 0);
  sunEl = s < 150 ? 1 : s < 195 ? 1 - (s - 150) / 45 * 1.15 : s < 262 ? -.15 : s < 300 ? -.15 + (s - 262) / 38 * 1.15 : 1;
  stormy = min(1, clamp(max(S.storm, S.hurricane) / 2, 0, 1) * .85 + (S.objs.some(o => o.kind === 'tornado') ? .45 : 0));
  const lk = clamp(S.lava, 0, 1) * .7, bk = clamp(S.snow / 2, 0, 1) * .75;
  for (const c in P) { if (stormy) P[c].lerp(PAL.storm[c], stormy); if (lk) P[c].lerp(PAL.lava[c], lk); if (bk) P[c].lerp(PAL.snow[c], bk) }
}

/* ---------- the sea ---------- */
// direction x, z, wavelength, height, speed
const WAVES = [[.8, .6, 31, .34, 5.2], [-.5, .86, 19, .22, 4.2], [.95, -.3, 11.5, .12, 3.4], [-.75, -.66, 6.7, .06, 2.6]];
const waveGLSL = `
float waves(vec2 p, float time, out vec2 g){ float h=0.; g=vec2(0.);
${WAVES.map(([x, z, L, a, s]) => { const k = TAU / L; return `{float f=dot(p,vec2(${x.toFixed(3)},${z.toFixed(3)}))*${k.toFixed(4)}+time*${(s * k).toFixed(4)};float e=exp(sin(f)-1.);h+=${(a * 2).toFixed(3)}*(e-.42);g+=vec2(${x.toFixed(3)},${z.toFixed(3)})*${(a * 2 * k).toFixed(4)}*e*cos(f);}` }).join('\n')}
return h;}`;
export function waveAt(lx, lz) { // height of the sea at a spot given relative to the ship
  const h = S.heading, c = cos(h), s = sin(h), x = lx * c - lz * s + travel.x, z = lx * s + lz * c + travel.z; let y = 0;
  for (const [dx, dz, L, a, sp] of WAVES) { const k = TAU / L; y += a * 2 * (exp(sin((x * dx + z * dz) * k + t * sp * k) - 1) - .42) }
  return y * U.amp.value * smooth(2, 14, hypot(lx, lz + 5));
}
function makeSea() {
  const rings = 96, segs = 120, pos = [], idx = [];
  for (let i = 0; i <= rings; i++) { const r = 1.5 + 398 * Math.pow(i / rings, 2.6); for (let j = 0; j < segs; j++) { const a = TAU * (j + (i % 2) * .5) / segs; pos.push(sin(a) * r, 0, -cos(a) * r) } }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const k = (j + 1) % segs, a = i * segs + j, b = i * segs + k, c = a + segs, d = b + segs; if (i % 2) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new T.ShaderMaterial({
    uniforms: { ...U, wt: { value: P.wt }, wb: { value: P.wb }, sb: { value: P.sb }, sm: { value: P.sm }, sunC: { value: P.sun }, sunD: { value: v3(0, 1, 0) }, night: { value: 0 }, foam: { value: 1 }, eye: { value: v3(0, EYE.y - WATER, EYE.z) } },
    vertexShader: `uniform float time,head,amp;uniform vec2 trav;varying vec3 vP;varying vec2 vW;varying float vH;${waveGLSL}
      void main(){vec3 p=position;float c=cos(head),s=sin(head);vW=vec2(p.x*c-p.z*s,p.x*s+p.z*c)+trav;vec2 g;
      float r=length(p.xz);vH=waves(vW,time,g);p.y+=vH*amp*smoothstep(2.,14.,length(p.xz+vec2(0.,5.)))*(1.-smoothstep(150.,330.,r));vP=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float time,head,amp,night,foam;uniform vec3 wt,wb,sb,sm,sunC,sunD,eye;varying vec3 vP;varying vec2 vW;varying float vH;${waveGLSL}
      float hash(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 g;waves(vW,time,g);float r=length(vP.xz);float near=1.-smoothstep(18.,120.,r);
      vec2 q=vW*.55;float n1=noise(q+vec2(time*.5,time*.3)),n2=noise(q*2.3-vec2(time*.7,-time*.4));
      vec2 dg=vec2(noise(vW*1.1+time*.9)-noise(vW*1.1+vec2(.6,0.)+time*.9),noise(vW*1.1+time*.9)-noise(vW*1.1+vec2(0.,.6)+time*.9))*.55*near;
      g=g*amp*mix(.35,1.,near)+dg;float c=cos(head),s=sin(head);vec2 lg=vec2(g.x*c+g.y*s,-g.x*s+g.y*c);
      vec3 N=normalize(vec3(-lg.x,1.,-lg.y)),V=normalize(eye-vP);
      float fr=pow(1.-max(dot(N,V),0.),4.);
      float lit=clamp(dot(N,sunD)*.5+.5,0.,1.);
      float crest=smoothstep(-.25,.75,vH);
      vec3 col=mix(wb,wt,clamp(crest*.62+lit*.28+(n1-.5)*.22,0.,1.));
      vec3 Rf=reflect(-V,N);vec3 skyc=mix(sb,sm,smoothstep(.0,.45,Rf.y));
      col=mix(col,skyc,clamp(fr*.72,0.,.75));
      float sp=pow(max(dot(Rf,sunD),0.),180.)*1.5+pow(max(dot(Rf,sunD),0.),24.)*.16;
      col+=sunC*sp*(.35+1.1*step(.52,n2));
      // foam on the crests, and the white water our own ship pushes aside
      float f=smoothstep(.46,.78,vH+(n1*.55+n2*.35-.45))*near*foam;
      f=max(f,smoothstep(.72,.74,n1*.6+n2*.5)*.35*near*crest);
      float ax=abs(vP.x),bz=vP.z+12.5;float w=2.6+max(bz,0.)*.42;
      float bow=(1.-smoothstep(.0,1.5+bz*.05,abs(ax-w+1.)))*smoothstep(-2.,1.,bz)*(1.-smoothstep(8.,34.,bz));
      f=max(f,smoothstep(.35,.75,bow*(.45+n1*.55+n2*.35)));
      col=mix(col,mix(vec3(1.),sb,.25)*mix(1.,.42,night),clamp(f,0.,1.)*.92);
      col+=vec3(.1,.55,.6)*night*smoothstep(.86,.97,n2)*near*.5; // glowing plankton
      col=mix(col,sb,smoothstep(110.,360.,r));
      gl_FragColor=vec4(col,1.);\n#include <colorspace_fragment>\n}` });
  ocean = new T.Mesh(g, m); ocean.position.y = WATER; ocean.frustumCulled = false; world.add(ocean);
}

/* ---------- the sky ---------- */
const clouds = [], lands = [];
let swirl;
function makeSky() {
  skyG = new T.Group(); world.add(skyG);
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: { time: U.time, st: { value: P.st }, sm: { value: P.sm }, sb: { value: P.sb }, sunC: { value: P.sun }, sunD: { value: v3(0, 1, 0) }, moonD: { value: v3(0, 1, 0) }, night: { value: 0 }, dull: { value: 0 }, flash: { value: 0 }, bow: { value: 0 }, bowD: { value: v3(0, 0, -1) } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float time,night,dull,flash,bow;uniform vec3 st,sm,sb,sunC,sunD,moonD,bowD;varying vec3 d;
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      vec3 hue(float h){return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);}
      void main(){vec3 D=normalize(d);float e=max(D.y,0.);
      vec3 c=mix(sb,sm,smoothstep(0.,.24,e));c=mix(c,st,smoothstep(.16,.8,e));
      float a=max(dot(D,sunD),0.);float clear=1.-dull;
      c+=sunC*(pow(a,7.)*.2+pow(a,60.)*.3)*clear*(1.-night);
      c=mix(c,mix(sunC,vec3(1.),.55),smoothstep(.9975,.9982,a)*clear*(1.-night));
      // moon with a couple of craters, and twinkling stars
      float mo=max(dot(D,moonD),0.);vec3 mc=vec3(.95,.96,.86);
      vec3 mx=normalize(cross(vec3(0.,1.,0.),moonD)),my=cross(moonD,mx);vec2 mp=vec2(dot(D,mx),dot(D,my))*18.;
      mc*=1.-.13*(smoothstep(.34,.28,length(mp-vec2(.3,.2)))+smoothstep(.24,.19,length(mp+vec2(.35,.1)))+smoothstep(.2,.15,length(mp-vec2(-.1,.55))));
      c+=mc*pow(mo,90.)*.3*night*clear;c=mix(c,mc,smoothstep(.9984,.9988,mo)*night*clear);
      if(night>.02){vec3 q=D*72.;vec3 i=floor(q);float r=h3(i);if(r>.93){vec3 o=vec3(h3(i+3.1),h3(i+7.7),h3(i+1.3))*.6+.2;float s=smoothstep(.17,.0,length(fract(q)-o));c+=vec3(.95,.97,1.)*s*night*clear*(.6+.5*sin(time*(1.+r*30.-27.)+r*900.))*smoothstep(.02,.2,e);}}
      if(bow>0.){float ang=acos(clamp(dot(D,bowD),-1.,1.));float k=(ang-.62)/.13;if(k>0.&&k<1.&&D.y>-.02){float al=smoothstep(0.,.12,k)*smoothstep(1.,.88,k);c=mix(c,hue(.8*(1.-k))*.9+.12,al*.62*bow);}}
      c+=vec3(.8,.85,1.)*flash*.55;
      gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` });
  sky = new T.Mesh(new T.SphereGeometry(430, 40, 24), m); sky.frustumCulled = false; sky.renderOrder = -10; skyG.add(sky);
  const cm = new T.MeshLambertMaterial({ vertexColors: true, fog: false, emissive: '#8899aa' });
  for (let i = 0; i < 15; i++) {
    const c = new T.Mesh(M['cloud' + i % 3].geometry, cm), a = i / 15 * TAU + R(-.1, .1), el = R(.1, .36), r = 330;
    c.userData = { a, sp: R(.0015, .004) }; const s = R(9, 17); c.scale.set(s * 1.25, s, s); c.position.set(0, r * el, 0); c.userData.r = r * cos(el); skyG.add(c); clouds.push(c);
  }
  clouds.mat = cm;
  const lm = new T.MeshBasicMaterial({ vertexColors: true, fog: false }); lands.mat = lm;
  for (const [a, s] of [[-2.1, 4], [1.75, 3], [2.9, 5], [-.9, 2]]) { const l = new T.Mesh(M.farland.geometry, lm); l.position.set(sin(a) * 350, WATER - 1, -cos(a) * 350); l.rotation.y = -a; l.scale.set(s, s * .8, s); skyG.add(l); lands.push(l) }
  // hurricane: a great spiral of cloud overhead
  swirl = new T.Mesh(new T.CircleGeometry(400, 48), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: U.time, k: { value: 0 } },
    vertexShader: 'varying vec2 p;void main(){p=position.xy/400.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float time,k;varying vec2 p;void main(){float r=length(p),a=atan(p.y,p.x);float s=sin(a*3.+log(r+.02)*9.+time*1.6)*.5+.5;s=mix(s,sin(a*5.+log(r+.02)*14.+time*2.3)*.5+.5,.35);
      vec3 c=mix(vec3(.16,.2,.25),vec3(.62,.68,.74),s);float al=smoothstep(.03,.12,r)*smoothstep(1.,.45,r);gl_FragColor=vec4(c,al*k*(.45+.5*s));}` }));
  swirl.rotation.x = PI / 2; swirl.position.set(0, 120, -190); swirl.visible = false; world.add(swirl);
}

/* ---------- particles ---------- */
class Bits {
  constructor(n, parent) {
    this.n = n; this.list = []; const g = this.g = new T.BufferGeometry();
    this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n * 2);
    g.setAttribute('position', new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('col', new T.BufferAttribute(this.c, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute('sz', new T.BufferAttribute(this.s, 2).setUsage(T.DynamicDrawUsage));
    this.u = { px: { value: 1 } };
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: 'attribute vec4 col;attribute vec2 sz;varying vec4 c;varying float k;uniform float px;void main(){c=col;k=sz.y;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(sz.x*px/max(-m.z,.1),420.);gl_Position=projectionMatrix*m;}',
      // k: 0 water drop, 1 smoke, 2 glowing spark
      fragmentShader: 'varying vec4 c;varying float k;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;float a=c.a;vec3 q=linearToOutputTexel(vec4(c.rgb,1.)).rgb;if(k<.5){a*=smoothstep(1.,.75,r);q+=.35*smoothstep(.5,.0,length(p-vec2(-.3,-.35)));gl_FragColor=vec4(q,1.)*a;}else if(k<1.5){a*=(1.-r*r)*(1.-r*.4);q*=.86+.2*(-p.y);gl_FragColor=vec4(q,1.)*a;}else{float g=pow(1.-r,2.);q=mix(q,vec3(1.),smoothstep(.5,.0,r)*.7);gl_FragColor=vec4(q*g*a*1.5,min(1.,g*a*1.1));}}' });
    this.m = new T.Points(g, m); this.m.frustumCulled = false; this.m.renderOrder = 5; parent.add(this.m);
  }
  add(x, y, z, o) { if (this.list.length >= this.n) this.list.shift(); const p = { x, y, z, vx: 0, vy: 0, vz: 0, g: 9, life: 1, r: .15, gr: 0, k: 0, a: 1, drag: 0, ...o }; p.max = p.life; p.c = o.c.isColor ? o.c : C(o.c); this.list.push(p) }
  tick(dt) {
    let i = 0; const L = this.list = this.list.filter(p => (p.life -= dt) > 0);
    for (const p of L) {
      p.vy -= p.g * dt; if (p.drag) { const q = exp(-p.drag * dt); p.vx *= q; p.vy *= q; p.vz *= q } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.gr * dt;
      const a = p.a * min(1, p.life / p.max * (p.k === 1 ? 1.4 : 2.5)) * (p.k === 1 ? min(1, (p.max - p.life) * 8) : 1);
      this.p[i * 3] = p.x; this.p[i * 3 + 1] = p.y; this.p[i * 3 + 2] = p.z; this.c[i * 4] = p.c.r; this.c[i * 4 + 1] = p.c.g; this.c[i * 4 + 2] = p.c.b; this.c[i * 4 + 3] = a; this.s[i * 2] = p.r; this.s[i * 2 + 1] = p.k; i++;
    }
    this.g.setDrawRange(0, i); for (const k of ['position', 'col', 'sz']) { this.g.attributes[k].clearUpdateRanges(); if (i) { this.g.attributes[k].addUpdateRange(0, i * this.g.attributes[k].itemSize); this.g.attributes[k].needsUpdate = true } }
  }
}
// particles at sea live in map coordinates so they stay put while the ship sails and turns past them
function sea(lx, y, lz, o) { const c = cos(S.heading), s = sin(S.heading); parts.add(lx * c - lz * s + travel.x, y, lx * s + lz * c + travel.z, o) }
const WHITE = C('#ffffff'), SPRAY = C('#e8f8ff');
function splashAt(x, z, n, size = 1, col) {
  const y = WATER + waveAt(x, z), c = col ? C(col) : SPRAY;
  for (let i = 0; i < n * 2; i++) { const a = R(0, TAU), s = R(.5, 3.2) * size; sea(x + sin(a) * .5 * size, y, z + cos(a) * .5 * size, { vx: sin(a) * s, vz: cos(a) * s, vy: R(3, 9) * size ** .6, g: 13, life: R(.7, 1.3), r: R(.18, .5) * size, c: random() < .4 ? SPRAY : c }) }
  for (let i = 0; i < 8; i++) sea(x + R(-1, 1) * size, y + .4, z + R(-1, 1) * size, { vy: R(1, 3) * size, g: 3, life: R(.6, 1.1), r: 1.4 * size, gr: 2.4 * size, k: 1, a: .55, c: SPRAY });
  foamRing(x, z, size);
}
const rings = [];
function foamRing(x, z, size) { const r = rings.find(r => r.life <= 0) || rings[0]; rings.push(rings.splice(rings.indexOf(r), 1)[0]); r.life = 1.6; r.x = x; r.z = z; r.size = size }

/* ---------- models ---------- */
export async function load(onProgress) {
  const l = new T.GLTFLoader(); l.setMeshoptDecoder(T.MeshoptDecoder);
  const g = await l.loadAsync(new URL('./assets/models.glb', import.meta.url).href, e => onProgress && e.total && onProgress(e.loaded / e.total));
  const seen = new Map();
  const fix = m => { // glowing things ignore the light; everything else keeps its Blender finish
    if (seen.has(m)) return seen.get(m); let n = m;
    if (m.name.startsWith('glow')) n = new T.MeshBasicMaterial({ vertexColors: true, name: m.name });
    else { m.vertexColors = true; m.side = m.name === 'cloth' || m.name === 'wood' ? T.DoubleSide : T.FrontSide; m.envMapIntensity = m.name === 'metal' ? 1.15 : .4;
      if (m.name === 'metal') { m.metalness = .7; m.roughness = .32 } if (m.name === 'jelly') { m.transparent = true; m.opacity = .72; m.depthWrite = false } if (m.name === 'glass') { m.metalness = 0 } }
    seen.set(m, n); return n };
  for (const c of [...g.scene.children]) { c.traverse(o => { if (o.isMesh) { o.material = fix(o.material); if (o.isSkinnedMesh) o.frustumCulled = false } if (o.isBone) o.userData.q = o.quaternion.clone() }); M[c.name.replace(/_rig$/, '')] = c; c.position.set(0, 0, 0) }
  M.lib = seen;
}
const lib = n => [...M.lib.values()].find(m => m.name === n);
function make(name) { const o = T.cloneSkinned(M[name]); o.traverse(b => { if (b.isBone) b.userData.q = b.quaternion.clone() }); return o }
const find = (o, n) => o.getObjectByName(n);
const bones = o => { const r = []; o.traverse(b => { if (b.isBone && !b.name.endsWith('_root')) r.push(b) }); return r };
const E = new T.Euler(), Q = new T.Quaternion();
function bend(b, x, y, z) { b.quaternion.copy(b.userData.q).multiply(Q.setFromEuler(E.set(x, y, z))) }
// give one copy its own tint or see-through finish
function recolour(o, f) { o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); f(m.material, m) } }) }
function face(o, dx, dz) { o.rotation.y = atan2(-dx, -dz) }

/* ---------- things at sea ---------- */
// k: size, off: how far its middle stays from the ship, h: tap centre height, r: tap radius
const KIND = {
  dolphin: { k: 2.01, off: 3.2, h: 1.1, r: 4.2 }, shark: { k: 1.84, off: 4.4, h: 1.3, r: 5.8 }, whale: { k: 1.74, off: 10.9, h: 2.0, r: 9.4 }, turtle: { k: 2.62, off: 3.2, h: 1.2, r: 4.5 },
  kraken: { k: 2.33, off: 10.1, h: 7.0, r: 9.3 }, squid: { k: 1.88, off: 8.4, h: 6.8, r: 8.2 }, jelly: { k: 2.55, off: 1.6, h: 1.4, r: 3.1 }, ffish: { k: 3.04, off: 5.2, h: 2.7, r: 4.2 }, mermaid: { k: 2.71, off: 4.3, h: 4.0, r: 5.6 },
  bottle: { k: 2.89, off: 1.6, h: 1.0, r: 3.7 }, iceberg: { k: 2.09, off: 15.4, h: 5.4, r: 10.8 }, volcano: { k: 2.03, off: 46.2, h: 17.4, r: 29.0 }, island: { k: 1.81, off: 15.0, h: 5.1, r: 13.0 }, bunnyisle: { k: 1.81, off: 15.0, h: 5.1, r: 13.0 },
  pirates: { k: 1.61, off: 10.6, h: 8.4, r: 11.2 }, ghostship: { k: 1.47, off: 10.6, h: 8.4, r: 11.2 }, tornado: { k: 1.15, off: 6.7, h: 16.1, r: 9.2 }, present: { k: 2.29, off: 1.6, h: 1.4, r: 3.4 }, egg: { k: 1.87, off: 1.6, h: 1.5, r: 3.4 }, pumpkin: { k: 2.46, off: 1.6, h: 1.5, r: 3.4 }, rock: { k: 1.65, off: 5.6, h: 0.0, r: 0.0 }
};
const NEAR = 15;
export function place(o) { // where a thing is, relative to the ship
  const K = KIND[o.kind] || KIND.bottle, rel = wrap(o.b - S.heading), sd = o.side || (rel < 0 ? -1 : 1);
  if (o.d < 12 && !o.side) o.side = sd; // pick a side to slide past on
  let a = rel + (o.d < 12 ? sd * smooth(12, -8, o.d) * 1.35 : 0), D = NEAR + K.off + o.d * .8;
  if (o.kind === 'shark') a += sin(t * 1.5) * .2 * smooth(-8, 22, o.d); // zigzags in
  return { x: sin(a) * D, z: -cos(a) * D, a, D, rel, K };
}
const BUILD = {
  dolphin(o) { const m = make('dolphin'), b = bones(m); return { m, up(p, dt) {
    const w = t * 2.6 + o.ph, j = sin(w), sd = o.vb < 0 ? -1 : 1; m.position.y += j * 4.6 - 1.1; face(m, sd * cos(p.a) - sin(p.a) * .25, sd * sin(p.a) + cos(p.a) * .25); m.rotation.order = 'YXZ'; m.rotation.x = cos(w) * .75;
    b.forEach((q, i) => bend(q, sin(t * 9 - i * .7) * .2 - cos(w) * .1, 0, 0));
    const above = j > .12; if (above !== o.above) { o.above = above; splashAt(p.x, p.z, 7, .75) } } } },
  shark(o) { const m = make('shark'), b = bones(m); return { m, up(p) {
    const c = smooth(68, 30, o.d); m.position.y += -1.7 + c * 2.1 + smooth(24, 11, o.d) * smooth(-6, 3, o.d) * 2.2 + sin(t * 2) * .15; const wv = sin(t * 1.7) * .45 * (1 - c * .6); face(m, -sin(p.a) + cos(p.a) * wv, cos(p.a) + sin(p.a) * wv); m.rotation.z = sin(t * 2.2) * .07; m.rotation.x = c * .1;
    b.forEach((q, i) => bend(q, 0, 0, sin(t * 6 - i * .8) * (.1 + i * .05))) }, wake: 1.3 } },
  whale(o) { const m = make('whale'), b = bones(m); return { m, up(p) {
    const sd = o.vb < 0 ? -1 : 1; m.position.y += -.6 + sin(t * .9) * .5; face(m, sd * cos(p.a) - sin(p.a) * .55, sd * sin(p.a) + cos(p.a) * .55); m.rotation.order = 'YXZ'; m.rotation.x = sin(t * .9 + 1) * .06; b.forEach((q, i) => bend(q, sin(t * 1.8 - i * .6) * .13, 0, 0));
    if (o.blow) { o.blow = 0; const f = m.localToWorld(v3(0, 2.2, -2.3)); world.worldToLocal(f); for (let i = 0; i < 70; i++) sea(f.x, f.y, f.z, { vx: R(-1.7, 1.7), vz: R(-1.7, 1.7), vy: R(10, 17), g: 11, life: R(1.5, 2.4), r: R(.35, .9), c: SPRAY }); for (let i = 0; i < 12; i++) sea(f.x, f.y + i * .5, f.z, { vy: 6, g: 5, vx: R(-1, 1), vz: R(-1, 1), life: 1.5, r: 1.5, gr: 2, k: 1, a: .5, c: SPRAY }) } }, wake: 3.4 } },
  turtle(o) { const m = make('turtle'), f = [0, 1, 2, 3].map(i => find(m, 'turtleflip' + i)); return { m, up(p) {
    const sd = o.vb < 0 ? -1 : 1; m.position.y += -.12; face(m, sd * cos(p.a) - sin(p.a) * .7, sd * sin(p.a) + cos(p.a) * .7); m.rotation.z = sin(t * 1.6 + o.ph) * .07;
    f.forEach((q, i) => { const s = i % 2 ? 1 : -1, w = t * 2.4 + o.ph + (i > 1 ? 2 : 0); q.rotation.set(sin(w + 1) * .2, s * cos(w) * .3, s * sin(w) * .42) }) }, wake: 1.4 } },
  kraken(o) {
    const m = new T.Group(), h = make('kraken'), arms = []; m.add(h);
    for (let i = 0; i < 8; i++) { const a = (i < 4 ? 1 : -1) * (.75 + (i % 4) * .62), q = make('tentacle'); q.position.set(sin(a) * 4.6, -.3, -cos(a) * 3.9); q.rotation.y = -a; const s = R(.75, 1.15); q.scale.set(s, s, s); m.add(q); arms.push({ b: bones(q), ph: i * 1.7, q }) }
    return { m, up(p) { face(m, -sin(p.a), cos(p.a)); h.position.y = sin(t * 1.4) * .3 - .2; h.rotation.z = sin(t * 1.1) * .1; h.rotation.x = -.06;
      for (const a of arms) a.b.forEach((q, i) => bend(q, sin(t * 1.9 + a.ph - i * .55) * .2, 0, cos(t * 1.4 + a.ph - i * .5) * .16)) }, wake: 4.8 } },
  squid(o) { const m = make('squid'), b = bones(m); return { m, up(p) { face(m, -sin(p.a), cos(p.a)); const k = sin(t * 2.2); m.position.y += .1 + k * .3; m.rotation.z = sin(t * 1.3) * .08; m.scale.y *= 1 + k * .03;
    for (const q of b) { const [, a, i] = q.name.split('_'), n = +a.slice(1), j = +i; if (j) bend(q, sin(t * 2.4 + n * 1.3 - j * .6) * .22, 0, cos(t * 1.8 + n - j * .5) * .16) } }, wake: 4 } },
  jelly(o) { const m = make('jelly'), c = new T.Color().setHSL(o.hue / 360, .85, .66); recolour(m, a => { if (a.name === 'jelly') { a.color.copy(c); a.emissive.copy(c); o.em = a } });
    return { m, up(p) { o.em.emissiveIntensity = .22 + night * .7 + .12 * sin(t * 3 + o.ph); const s = 1 + sin(t * 3 + o.ph) * .09; m.scale.x *= s; m.scale.z *= s; m.scale.y *= 2 - s; m.position.y += -.1 + sin(t * 1.5 + o.ph) * .45; face(m, -sin(p.a), cos(p.a)); m.rotation.z = sin(t * 1.2 + o.ph) * .16 } } },
  ffish(o) { const m = make('ffish'), l = find(m, 'ffwingL'), r = find(m, 'ffwingR'); return { m, up(p) {
    const u = (t * .75 + o.ph) % 1.4, sd = o.vb < 0 ? -1 : 1, on = u < 1; m.visible = on; m.position.y += sin(min(u, 1) * PI) * 8; face(m, sd * cos(p.a), sd * sin(p.a)); m.rotation.order = 'YXZ'; m.rotation.x = cos(u * PI) * .7; const f = sin(t * 26 + o.ph) * .35; l.rotation.z = -.2 - f; r.rotation.z = .2 + f;
    if (on !== o.on) { o.on = on; splashAt(p.x, p.z, 3, .45) } } } },
  mermaid(o) { const m = make('mermaid'), a = find(m, 'mermaidarm'); return { m, up(p) { m.position.y = WATER - .1; face(m, -sin(p.a), cos(p.a)); a.rotation.z = sin(t * 5) * .4 - .1; m.rotation.z = sin(t * 1.5) * .02 }, wake: 2.1 } },
  bottle(o) { const m = make('bottle'); return { m, up() { m.position.y += .15; m.rotation.set(sin(t * 1.7) * .22, t * .3, cos(t * 1.4) * .25) }, wake: 1 } },
  iceberg(o) {
    const m = make('iceberg'), pg = [], ray = new T.Raycaster(); m.updateMatrixWorld(true); let tries = 0;
    while (pg.length < 6 && tries++ < 160) { const x = R(-4.6, 4.6), z = R(-4.6, .4); ray.set(v3(x, 20, z), v3(0, -1, 0)); const h = ray.intersectObject(m, true)[0]; if (!h || h.point.y < .4 || h.point.y > 3.2 || h.face.normal.y < .72 || pg.some(q => hypot(q.position.x - x, q.position.z - z) < 1)) continue;
      const q = make('penguin'); q.position.copy(h.point); q.userData = { y: h.point.y, ph: R(0, 6), l: find(q, 'penwingL'), r: find(q, 'penwingR') }; q.scale.setScalar(.95); q.rotation.y = R(-.4, .4); pg.push(q) }
    pg.forEach(q => m.add(q));
    return { m, up(p) { m.position.y = WATER + sin(t * .8) * .12; face(m, -sin(p.a), cos(p.a)); for (const q of pg) { const u = q.userData, j = max(0, sin(t * 3 + u.ph)); q.position.y = u.y + j * .55; u.l.rotation.z = -j * 1.5 - .1; u.r.rotation.z = j * 1.5 + .1; q.rotation.z = sin(t * 2 + u.ph) * .12 } }, wake: 7.4 } },
  volcano(o) { const m = make('volcano'), lava = find(m, 'volcanolava'); recolour(lava, () => { }); const lm = lava.material; let acc = 0; return { m, up(p, dt) {
    m.position.y = WATER + .1; face(m, -sin(p.a), cos(p.a)); const e = o.erupt > 0 ? 1 : 0; o.glow = (o.glow || 0) + (e - (o.glow || 0)) * min(1, dt * 1.5); const k = .28 + o.glow * .85 + sin(t * 6) * .06 * o.glow; lm.color.setRGB(k, k * .92, k * .85);
    const v_k = KIND.volcano.k, top = v3(p.x, WATER + 13.2 * v_k * (o.size / 4), p.z); acc += dt * (e ? 60 : 3);
    while (acc > 1) { acc--; if (e && random() < .72) sea(top.x + R(-2.5, 2.5), top.y, top.z + R(-2.5, 2.5), { vx: R(-9, 9), vz: R(-9, 9), vy: R(14, 30), g: 15, life: R(1.6, 3.2), r: R(1.8, 4.2), k: 2, c: pick(['#ff3b1f', '#ff8c1a', '#ffd23f']) }); else { const g = R(.12, .3); sea(top.x + R(-2, 2), top.y + 1, top.z + R(-2, 2), { vx: R(-.6, 2), vy: R(3, 6), vz: R(-1, 1), g: -.4, life: R(2.6, 4.2), r: e ? 8 : 4, gr: 4, k: 1, a: e ? .75 : .4, c: new T.Color(g, g * .9, g * .9) }) } } }, wake: 0 } },
  island() { const m = make('island'); return { m, up(p) { m.position.y = WATER + .25; face(m, -sin(p.a), cos(p.a)) }, wake: 9.6 } },
  bunnyisle() { const m = make('bunnyisle'), b = find(m, 'bunny'), y = b.position.y; return { m, up(p) { m.position.y = WATER + .25; face(m, -sin(p.a), cos(p.a)); const j = abs(sin(t * 3.4)); b.position.y = y + j * .75; b.scale.y = 1.7 * (1 + (1 - j) * -.09 + .04) }, wake: 9.6 } },
  pirates(o) { const m = make('pirateship'), f = find(m, 'pirateflag'); return { m, up(p) { sail(m, o, p); f.rotation.y = sin(t * 4) * .3; if (o.bang) { o.bang = 0; const a = m.localToWorld(v3((o.vb < 0 ? -1 : 1) * 2.8, 1.6, .5)); world.worldToLocal(a); puff(a, 10) } }, wake: 5.2, long: 1.9 } },
  ghostship(o) {
    const m = make('pirateship'), gs = []; recolour(m, a => { a.transparent = true; a.opacity = .5; a.depthWrite = true; if (a.emissive) { a.emissive.set('#3fffb0'); a.emissiveIntensity = .3; a.color.set('#9affd8') } else a.color.set('#caffb0') });
    for (let i = 0; i < 3; i++) { const g = make('ghost'); recolour(g, a => { if (a.name === 'skin') { a.transparent = true; a.opacity = .9; a.emissive.set('#b8ffe8'); a.emissiveIntensity = .35 } }); g.scale.setScalar(1.7); m.add(g); gs.push(g) }
    return { m, up(p) { sail(m, o, p); const c = cos(-m.rotation.y), s = sin(-m.rotation.y); gs.forEach((g, i) => { g.userData.k = (g.userData.k ?? 1) + ((i < o.hp ? 1 : 0) - (g.userData.k ?? 1)) * .08; g.visible = g.userData.k > .03; g.scale.setScalar(1.7 * g.userData.k); const x = (i - 1) * 5.4, y = 5.4 + sin(t * 1.8 + i * 2) * 1.2 + (1 - g.userData.k) * 6, z = 6; g.position.set(x * c - z * s * 1, y, x * s + z * c); g.rotation.y = PI - m.rotation.y - p.a + sin(t + i) * .3 }); if (random() < .3) sea(p.x + R(-6, 6), WATER + R(0, 9), p.z + R(-3, 3), { vy: R(.3, 1), g: 0, life: 2, r: R(.5, 1.1), k: 2, a: .6, c: '#7dffcf' }) }, wake: 5.2, long: 1.9 } },
  tornado(o) {
    const m = new T.Group(), g = new T.CylinderGeometry(1, 1, 1, 40, 36, true), u = { time: U.time, col: { value: C('#8b98a5') } };
    for (const k of [1, .72]) { const f = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...u, k: { value: k } },
      vertexShader: 'uniform float time,k;varying vec2 q;varying float sh;void main(){float h=uv.y;q=uv;float r=(1.2+9.5*pow(h,1.7))*k;vec3 p=vec3(position.x*r,h*34.,position.z*r);p.x+=sin(h*5.+time*2.)*1.7*h;p.z+=cos(h*4.+time*1.6)*1.4*h;sh=.6+.4*position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: 'uniform float time,k;uniform vec3 col;varying vec2 q;varying float sh;void main(){float s=sin(q.x*18.85+q.y*26.-time*9.)*.5+.5;float s2=sin(q.x*37.7+q.y*61.-time*14.)*.5+.5;float a=(.42+.5*s*.7+.25*s2)*smoothstep(0.,.05,q.y)*smoothstep(1.,.72,q.y);gl_FragColor=vec4(col*(.75+.45*s)*(.55+.55*sh)*1.35,a*.8);\n#include <colorspace_fragment>\n}' })); f.frustumCulled = false; m.add(f) }
    const junk = ['bottle', 'coin', 'ffish', 'coin', 'pumpkin', 'leaf', 'leaf'].map((n, i) => { const q = make(n); q.scale.setScalar(n === 'leaf' ? 2.5 : 1.2); m.add(q); return { q, h: R(4, 22), a: R(0, 6), s: R(3, 5) } });
    return { m, up(p, dt) { m.position.x += sin(t * .9 + o.wob) * 1.6; for (const j of junk) { const r = 2.4 + 9.5 * Math.pow(j.h / 34, 1.7); j.a += j.s * dt; j.q.position.set(cos(j.a) * r, j.h + sin(t * 2 + j.a) * .7, sin(j.a) * r); j.q.rotation.set(t * 3, t * 4, 0) }
      u.col.value.copy(P.cl).lerp(P.cs, .3).lerp(C('#8b98a5'), .5); for (let i = 0; i < 2; i++) { const a = R(0, TAU); sea(m.position.x + cos(a) * 2.4, WATER + .3, m.position.z + sin(a) * 2.4, { vx: -sin(a) * 6, vz: cos(a) * 6, vy: R(2, 7), g: 7, life: 1, r: R(.4, 1.3), k: random() < .5 ? 1 : 0, a: .7, c: SPRAY }) } }, wake: 4 } },
  present(o) { const m = make('present'); recolour(m, (a, q) => { if (q.name !== 'presentbow' && q.parent?.name !== 'presentbow') a.color.set(o.c) }); return { m, up() { m.position.y += o.z > 0 ? o.z * 42 : -.1; m.rotation.set(sin(t * 2 + o.ph) * .16, o.ph + t * (o.z > 0 ? 2 : .35), cos(t * 1.7 + o.ph) * .16); if (o.z > 0 && random() < .5) sea(m.position.x, m.position.y + 1, m.position.z, { vy: 1, g: 1, life: 1.1, r: R(.4, .8), k: 2, c: '#ffe9a0' }) }, wake: 1.2 } },
  egg(o) { const m = make('egg' + (floor(o.ph * 7) % 5)); return { m, up() { m.position.y += .1; m.rotation.set(sin(t * 2 + o.ph) * .2, o.ph, cos(t * 1.6 + o.ph) * .22) }, wake: .8 } },
  pumpkin(o) { const m = make('pumpkin'); return { m, up(p) { m.position.y += -.1; face(m, -sin(p.a), cos(p.a)); m.rotation.z = sin(t * 2 + o.ph) * .16 }, wake: 1.1 } },
  rock(o) { const m = make('lavarock'); return { m, up() { m.position.y = WATER + o.z * 46; m.rotation.set(t * 5, t * 4, 0); for (let i = 0; i < 2; i++) sea(m.position.x + R(-.4, .4), m.position.y + R(0, 1.4), m.position.z, { vy: 3, g: 0, life: R(.3, .7), r: R(1, 2.4), k: 2, c: pick(['#ff5a14', '#ffb030', '#ff8c1a']) }); if (random() < .5) sea(m.position.x, m.position.y + 1.5, m.position.z, { vy: 2, g: 0, life: 1.1, r: 1.3, gr: 1.5, k: 1, a: .4, c: '#50403c' }) } } }
};
function sail(m, o, p) { const sd = o.vb < 0 ? -1 : 1; face(m, sd * cos(p.a) - sin(p.a) * .3, sd * sin(p.a) + cos(p.a) * .3); m.position.y += -.1 + sin(t * 1.1) * .2; m.rotation.z = sin(t * 1.3) * .06 + (o.sink || 0) * .5; m.rotation.x = (o.sink || 0) * -.35 }
function puff(a, n) { for (let i = 0; i < n; i++) sea(a.x + R(-.4, .4), a.y + R(-.3, .3), a.z + R(-.4, .4), { vx: R(-2, 2), vy: R(0, 2), vz: R(-2, 2), drag: 1.5, g: -.3, life: R(1, 1.9), r: R(1.2, 2.2), gr: 1.8, k: 1, a: .8, c: '#f0ece4' }); for (let i = 0; i < 8; i++) sea(a.x, a.y, a.z, { vx: R(-6, 6), vy: R(-1, 6), vz: R(-6, 6), g: 5, life: .5, r: R(.6, 1.4), k: 2, c: '#ffb040' }) }

let wakeGeo, wakeMat, dangerMat;
const leaving = [];
const tmp = v3(0, 0, 0);
function screen(x, y, z, g = world) { tmp.set(x, y, z); if (g) g.localToWorld(tmp); const D = tmp.distanceTo(cam.position); tmp.project(cam); return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, s: H / 2 / Math.tan(cam.fov * PI / 360) / D, front: tmp.z < 1 } }
function showObjs(dt) {
  for (const o of S.objs) {
    if (!o.view) { const b = BUILD[o.kind]; if (!b) continue; const v = o.view = b(o); world.add(v.m); v.in = 0;
      if (v.wake) { v.w = new T.Mesh(wakeGeo, wakeMat.clone()); v.w.material.uniforms = { ...wakeMat.uniforms, a: { value: .8 }, red: { value: 0 } }; v.w.renderOrder = 2; world.add(v.w) } }
    const v = o.view, p = place(o), K = p.K, base = { island: 2, bunnyisle: 2, volcano: 4, iceberg: 3.4, squid: 2.4, whale: 2.2, pirates: 1.8, ghostship: 1.8, kraken: 1.6, shark: 1.3, mermaid: 1.3, turtle: 1.25, tornado: 2, present: .9, egg: .9, pumpkin: .9, bottle: .9, jelly: .8, ffish: .6, rock: .8 }[o.kind] || 1;
    v.in = min(1, v.in + dt * 1.6); const pop = v.in < 1 ? 1 - Math.pow(1 - v.in, 3) : 1;
    const y = waveAt(p.x, p.z), s = K.k * (o.size || 1) / base * max(.01, pop); v.s = s;
    v.m.position.set(p.x, WATER + y, p.z); v.m.scale.set(s, s, s); v.up(p, dt);
    if (o.hop > 0) { v.m.position.y += sin(o.hop * PI) * 1.8 * max(1, s * .8); v.m.rotation.z += sin(o.hop * TAU) * .2 }
    if (o.sink) { v.m.position.y -= o.sink * o.sink * 13 * K.k; if (random() < .6) sea(p.x + R(-3, 3), WATER + y, p.z + R(-3, 3), { vy: R(2, 5), g: 9, life: .9, r: R(.4, 1), c: SPRAY }) }
    if (v.w) { v.w.position.set(p.x, WATER + y * .8 + .16, p.z); const q = v.wake * s * 1.5; v.w.scale.set(q * (v.long || 1), 1, q); v.w.rotation.y = v.long ? v.m.rotation.y + PI / 2 : 0; const u = v.w.material.uniforms; u.a.value = (o.sink ? 1 - o.sink : 1) * (o.z > 0 ? 0 : .85) * pop; u.red.value = o.danger && !o.sink ? .5 + .5 * sin(t * 8) : 0 }
    const c = screen(p.x, WATER + y + K.h * s / K.k + (o.z || 0) * 42, p.z); if (abs(p.rel) < 1.25 && c.front) { o.px = c.x; o.py = c.y; o.psz = K.r * c.s } else o.px = null;
  }
}
export function drop(o) { // it has gone: shrink it away
  const v = o.view; if (!v) return; o.view = null; if (v.w) { world.remove(v.w); v.w.material.dispose() } leaving.push({ m: v.m, k: 1, s: v.m.scale.x });
}
function clearOut(dt) { for (const l of leaving) { l.k -= dt * 3.5; const s = max(.001, l.s * l.k); l.m.scale.set(s, s, s); if (l.k <= 0) world.remove(l.m) } for (let i = leaving.length; i--;) if (leaving[i].k <= 0) leaving.splice(i, 1) }

/* ---------- our ship ---------- */
let wheel, barrel, cannonG, lanternO, parrot, pBody, pHead, wingL, wingR, flames = [], coins = [], coinMesh, tosses = [], snow = [], leaves, leafs = [], recoil = 0, flashL, bulbs = [], gulls = [], bats = [], sleigh, sleighBits, rain, flakes, boltM, balls = [], frame = 0;
const PARROT = v3(2.3, 1.97, -3.35), HEAD = v3(2.3, 2.6, -3.35);
export const SPOTS = [v3(-1.95, 1.02, -5.45), v3(1.95, .98, -5.9), v3(-.95, .05, -6.7)];
const flameMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: U.time },
  vertexShader: 'uniform float time;varying vec3 n,v;varying float h;void main(){vec3 p=position;h=p.y;p.x+=sin(time*9.+p.y*5.)*.09*p.y;p.z+=cos(time*8.+p.y*4.)*.08*p.y;vec4 m=modelViewMatrix*vec4(p,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}',
  fragmentShader: 'uniform float time;varying vec3 n,v;varying float h;void main(){float f=max(dot(normalize(n),normalize(v)),0.);float k=f*1.25-h*.28+.07*sin(h*14.-time*16.);vec3 c=mix(vec3(1.,.2,.03),vec3(1.,.55,.05),smoothstep(.2,.5,k));c=mix(c,vec3(1.,.86,.25),smoothstep(.5,.75,k));c=mix(c,vec3(1.,.98,.8),smoothstep(.8,1.05,k));gl_FragColor=vec4(c,smoothstep(.02,.3,f)*.94);}' });
function makeShip(holiday) {
  shipG = new T.Group(); scene.add(shipG); const s = M.ship; shipG.add(s);
  wheel = find(s, 'wheel'); wheel.position.copy(WHEEL); find(s, 'wheelpost').position.y += .54; cannonG = find(s, 'cannon'); barrel = find(s, 'barrel'); lanternO = find(s, 'lantern');
  const glass = find(s, 'lanternglass'); glass.material = new T.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: .3, depthWrite: false });
  parrot = M.parrot; parrot.position.copy(PARROT); parrot.rotation.y = 2.72; shipG.add(parrot); pHead = find(parrot, 'parrothead'); wingL = find(parrot, 'parrotwingL'); wingR = find(parrot, 'parrotwingR');
  const hat = M['hat_' + ({ christmas: 'santa', halloween: 'witch', easter: 'bunny' }[holiday] || 'pirate')]; hat.position.set(0, .215, -.01); hat.scale.setScalar(1.12); hat.rotation.x = .08; pHead.add(hat);
  shipG.traverse(o => { if (o.isMesh) { o.castShadow = !['rigging', 'deck', 'lanternglass'].includes(o.name) && !['rigging', 'deck'].includes(o.parent?.name); o.receiveShadow = true } });
  for (let i = 0; i < 3; i++) { const f = make('flame'); f.visible = false; f.traverse(q => { if (q.isMesh) { q.material = flameMat; q.renderOrder = 4 } }); f.position.copy(SPOTS[i]); shipG.add(f); flames.push(f) }
  const cg = []; M.coin.traverse(o => { if (o.isMesh) cg.push(o) }); coinMesh = new T.InstancedMesh(cg[0].geometry, cg[0].material, 70); coinMesh.count = 0; coinMesh.frustumCulled = false; shipG.add(coinMesh);
  // snow that settles on the ship
  const snowM = new T.MeshStandardMaterial({ color: '#f7fbff', roughness: .9 });
  const pile = (x, y, z, r) => { const q = new T.Mesh(M.snowpile.geometry, snowM); q.position.set(x, y, z); q.userData.r = r; q.visible = false; q.receiveShadow = true; q.rotation.y = R(0, 6); shipG.add(q); snow.push(q) };
  const hw = y => 3.05 * (1 - Math.pow(max(0, (y - 3.5) / 8.7), 2.3)) + .06, sh = y => .75 * smooth(4, 12.5, y);
  for (const sd of [-1, 1]) for (let y = .6; y < 11.7; y += .3) { pile(sd * hw(y), sh(y) + 1.12, -y, [R(.14, .17), R(.15, .2), R(.3, .4)]); snow.at(-1).rotation.y = sd * atan2(hw(y) - hw(y + .3), .3) }
  for (let i = 0; i < 16; i++) { const y = R(2.6, 10), x = R(-1, 1) * (hw(y) - .5); pile(x, sh(y) - .02, -y, [R(.35, .7), R(.12, .25), R(.35, .7)]) }
  for (const [x, y, z, r] of [[-2.35, 1, -5.2, .4], [-1.62, .92, -5.75, .36], [-2.25, .98, -6.15, .38], [1.45, .8, -6.5, .4], [2.3, 2.02, -3.35, .16]]) pile(x, y, z, [r, .14, r]);
  // holiday things along the rail
  const rail = (n, f) => { for (const sd of [-1, 1]) for (let i = 0; i < n; i++) { const y = 1.8 + i / n * 9.6; f(sd * (hw(y) - .03), sh(y), -y, i, sd) } };
  if (holiday === 'christmas') rail(17, (x, y, z, i, sd) => { const q = new T.Mesh(M.bulb.geometry, new T.MeshBasicMaterial({ color: ['#ff3b30', '#34d058', '#ffd23f', '#3fa0ff', '#ff5fc8'][i % 5] })); q.position.set(x - sd * .15, y + 1.02 - .1 * abs(sin(i * 1.57)), z); q.scale.setScalar(1.15); q.userData = { c: q.material.color.clone(), i }; shipG.add(q); bulbs.push(q) });
  if (holiday === 'halloween') rail(5, (x, y, z, i, sd) => { const q = make('pumpkin'); q.scale.setScalar(.27); q.position.set(x, y + 1.15, z); q.rotation.y = PI - sd * .5; shipG.add(q) });
  if (holiday === 'easter') rail(15, (x, y, z, i, sd) => { const q = make('flower'); q.traverse(o => { if (o.isMesh && o.name === 'flower') { o.material = o.material.clone(); o.material.color.set(['#ff8fc0', '#ffe066', '#ffffff', '#b79bff', '#8fd8ff'][i % 5]) } }); q.position.set(x - sd * .16, y + 1.08, z); q.rotation.set(PI / 3, 0, sd * .5); q.scale.setScalar(1.15); shipG.add(q) });
  if (holiday === 'halloween') for (let i = 0; i < 7; i++) { const q = make('bat'); q.scale.setScalar(2.2); world.add(q); bats.push({ q, l: find(q, 'batwingL'), r: find(q, 'batwingR'), a: R(0, 6), ph: R(0, 6), h: R(9, 22) }) }
  for (let i = 0; i < 5; i++) { const q = make('gull'); q.scale.setScalar(1.6); world.add(q); gulls.push({ q, l: find(q, 'gullwingL'), r: find(q, 'gullwingR'), c: R(0, TAU), rad: R(14, 26), h: R(8, 17), sp: R(.18, .32) * (i % 2 ? 1 : -1), ph: R(0, 6) }) }
  for (let i = 0; i < 28; i++) leafs.push({ x: R(-14, 14), y: R(0, 9), z: R(-22, -3), ph: R(0, 6), s: R(.5, 1.1) });
  leaves = new T.InstancedMesh(M.leaf.geometry, new T.MeshLambertMaterial({ color: '#ffffff', side: T.DoubleSide }), leafs.length); leafs.forEach((l, i) => leaves.setColorAt(i, C(pick(['#5da036', '#c9862a', '#8fbf3f', '#b5502a'])))); leaves.visible = false; leaves.frustumCulled = false; scene.add(leaves);
  // Santa
  sleigh = new T.Group(); const sl = make('sleigh'); sleigh.add(sl); sleighBits = [];
  for (let i = 0; i < 3; i++) { const r = make('reindeer'); r.position.set(0, .1, -5 - i * 3.3); sleigh.add(r); sleighBits.push({ r, legs: [0, 1, 2, 3].map(k => find(r, 'deerleg' + k)) }); if (i === 2) { const n = make('rednose'); n.scale.setScalar(1.4); n.position.set(0, 2.44, -1.94); r.add(n); const gl = new T.Sprite(new T.SpriteMaterial({ map: dot(), color: '#ff3020', blending: T.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(1.7); gl.position.copy(n.position); r.add(gl) } }
  const rope = new T.Mesh(new T.CylinderGeometry(.04, .04, 11, 5), new T.MeshLambertMaterial({ color: '#7a4a24' })); rope.rotation.x = PI / 2; rope.position.set(0, 1.75, -7); sleigh.add(rope); sleigh.visible = false; sleigh.scale.setScalar(1.7); world.add(sleigh);
}
let _dot; function dot() { if (_dot) return _dot; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return _dot = new T.CanvasTexture(c) }

function makeWeather() {
  const n = 900, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = R(-1, 1), y = R(0, 1), z = R(-1, 1); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1 }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('e', new T.BufferAttribute(e, 1));
  rain = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: U.time, k: { value: 0 }, wind: { value: 0 } },
    vertexShader: 'attribute float e;uniform float time,wind;varying float f;void main(){float y=fract(position.y-time*1.35);vec3 p=vec3(position.x*26.,y*26.-6.,position.z*24.-14.);p.x+=(1.-y)*wind*14.;p.y+=e*1.1;p.x-=e*(wind*.75+.1);f=e;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;if(-m.z<4.5)gl_Position.z=2.*gl_Position.w;}',
    fragmentShader: 'uniform float k;varying float f;void main(){gl_FragColor=vec4(.82,.9,1.,(.15+.45*f)*k);}' })); rain.frustumCulled = false; rain.renderOrder = 6; world.add(rain);
  const m = 1100, q = new Float32Array(m * 3); for (let i = 0; i < m; i++) q.set([R(-1, 1), R(0, 1), R(-1, 1)], i * 3); const h = new T.BufferGeometry(); h.setAttribute('position', new T.BufferAttribute(q, 3));
  flakes = new T.Points(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: U.time, k: { value: 0 }, px: { value: 1 } },
    vertexShader: 'uniform float time,px;void main(){float r=fract(position.x*91.7+position.z*37.1);float y=fract(position.y-time*(.1+r*.07));vec3 p=vec3(mod(position.x*20.+time*(1.5+r*2.)+20.,40.)-20.+sin(time*1.4+r*40.)*.8,y*20.-5.,position.z*16.-12.);vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=min((.09+r*.11)*px/max(-m.z,.3),26.);gl_Position=projectionMatrix*m;if(-m.z<1.6)gl_Position.z=2.*gl_Position.w;}',
    fragmentShader: 'uniform float k;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(1.,1.,1.,smoothstep(1.,.35,r)*k*.95);}' })); flakes.frustumCulled = false; flakes.renderOrder = 6; world.add(flakes);
  boltM = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#f4f6ff', fog: false, side: T.DoubleSide })); boltM.visible = false; boltM.frustumCulled = false; world.add(boltM);
  wakeGeo = new T.CircleGeometry(1, 40); wakeGeo.rotateX(-PI / 2);
  wakeMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { time: U.time, night: { value: 0 }, a: { value: 1 }, red: { value: 0 } },
    vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float time,a,red,night;varying vec2 p;void main(){float r=length(p),an=atan(p.y,p.x);float w=.05*sin(an*7.+time*2.)+.035*sin(an*13.-time*3.);
      float f=smoothstep(.56,.64,r+w)*smoothstep(.8,.68,r+w);f=max(f,.55*smoothstep(.84,.87,r+w*.7)*smoothstep(.95,.9,r+w*.7)*(.5+.5*sin(an*9.+time)));
      float g=red*smoothstep(1.,.97,r)*smoothstep(.86,.92,r);vec3 c=mix(vec3(1.)*mix(1.,.5,night),vec3(1.,.18,.12),g);float al=max(f*.8*a,g*.8);if(al<.01)discard;gl_FragColor=vec4(c,al);}` });
  for (let i = 0; i < 14; i++) { const m = new T.Mesh(wakeGeo, wakeMat.clone()); m.material.uniforms = { ...wakeMat.uniforms, a: { value: 0 }, red: { value: 0 } }; m.visible = false; m.renderOrder = 2; world.add(m); rings.push({ m, life: 0, x: 0, z: 0, size: 1 }) }
}

/* ---------- set up ---------- */
export function init(canvas, holiday) {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  scene = new T.Scene(); scene.fog = new T.Fog('#d6f1ff', 70, 400);
  cam = new T.PerspectiveCamera(60, 1, .1, 1000); cam.position.copy(EYE); cam.rotation.x = -.12; scene.add(cam);
  world = new T.Group(); world.position.copy(EYE); const inner = new T.Group(); inner.position.copy(EYE).negate(); world.add(inner); scene.add(world); world.spin = world; const outer = world; world = inner; world.outer = outer;
  sun = new T.DirectionalLight('#fff', 2.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = -7; sc.right = 7; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 50; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3; sun.target.position.set(0, .5, -5.5); scene.add(sun, sun.target);
  hemi = new T.HemisphereLight('#bfe3ff', '#4a5a6a', 1.5); scene.add(hemi);
  lamp = new T.PointLight('#ffb050', 0, 14, 1.4); lamp.position.set(-1.3, 3.9, -3.2); scene.add(lamp);
  fireLight = new T.PointLight('#ff7a20', 0, 12, 1.5); scene.add(fireLight); flashL = new T.PointLight('#ffc060', 0, 20, 1.4); flashL.position.set(0, 2.4, -9.5); scene.add(flashL);
  // soft reflections for the brass
  const es = new T.Scene(), em = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=n.y>0.?mix(vec3(.95,.98,1.),vec3(.3,.55,.95),n.y):mix(vec3(.55,.45,.3),vec3(.18,.11,.06),-n.y);c+=vec3(3.2,2.8,2.)*pow(max(dot(n,normalize(vec3(.5,.7,.4))),0.),28.);gl_FragColor=vec4(c,1.);}' })); es.add(em);
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, .03).texture; pm.dispose();
  makeSky(); makeSea(); makeWeather(); parts = new Bits(1500, new T.Group()); parts.holder = parts.m.parent; world.add(parts.holder); sparks = new Bits(500, scene); makeShip(holiday);
}
export function resize(w, h) {
  W = w; H = h; ratio = min(devicePixelRatio || 1, 1.75) * quality; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h;
  cam.fov = clamp(2 * Math.atan(Math.tan(.6) / cam.aspect) * 180 / PI, 58, 84); cam.updateProjectionMatrix();
  const px = h * ratio / Math.tan(cam.fov * PI / 360); parts.u.px.value = sparks.u.px.value = px; flakes.material.uniforms.px.value = px;
}
let quality = 1, slow = 0, seenF = 0;
function keepSmooth(dt) { // drop the resolution a little if this iPad struggles
  if (document.hidden || dt <= 0 || dt > .2) return; if (++seenF < 90) return; slow += ((dt > .036 ? 1 : 0) - slow) * .02;
  if (slow > .6 && quality > .7) { quality = max(.7, quality - .15); slow = 0; seenF = 0; resize(W, H) }
}

/* ---------- each frame ---------- */
const sunV = v3(0, 0, 0), moonV = v3(0, 0, 0), O3 = new T.Object3D();
let parrotY = 0, lampSwing = 0, rollNow = 0;
export function render(state, dt, realDt) {
  S = state; t = S.t; frame++; keepSmooth(realDt); palette();
  const sp = S.sailing ? S.speed : 2.5; travel.x += sin(S.heading) * sp * dt; travel.z -= cos(S.heading) * sp * dt;
  U.time.value = t; U.head.value = S.heading; U.trav.value.set(travel.x, travel.z); const hk = clamp(S.hurricane / 2, 0, 1); U.amp.value += ((1 + stormy * .35 + hk * .85) - U.amp.value) * min(1, dt * 1.5);
  // horizon stays level while the ship (the iPad) turns
  const o = world.outer; rollNow = (S.tilt || 0) - sin(t * .8) * (.02 + hk * .09); o.rotation.set(sin(t * 1.2) * (.011 + hk * .035), 0, rollNow); o.position.set(EYE.x, EYE.y + sin(t * 1.2 + 1) * (.1 + hk * .25), EYE.z);
  const k = S.shake; cam.position.set(EYE.x + (k ? R(-1, 1) * k * .09 : 0), EYE.y + (k ? R(-1, 1) * k * .09 : 0), EYE.z); cam.updateMatrixWorld(); o.updateMatrixWorld(true);
  // sun, moon and lights
  const az = .42, el = clamp(sunEl, -.15, 1) * .4 + .03; sunV.set(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); moonV.set(sin(-.45) * cos(.42), sin(.42), -cos(-.45) * cos(.42));
  skyG.rotation.y = S.heading; const su = sky.material.uniforms; su.sunD.value.copy(sunV); su.moonD.value.copy(moonV); su.night.value = night; su.dull.value = max(stormy, clamp(S.snow / 2, 0, 1) * .9); su.flash.value = S.flash; su.bow.value = clamp(min(S.rainbow, 16 - S.rainbow) / 1.5, 0, 1) * (S.rainbow > 0 ? 1 : 0); su.bowD.value.set(sin(S.rainbowB), -.28, -cos(S.rainbowB)).normalize();
  const L = (night > .5 ? moonV : sunV).clone(); L.applyAxisAngle(tmp.set(0, 1, 0), S.heading); const oc = ocean.material.uniforms; oc.sunD.value.copy(L); oc.night.value = night; wakeMat.uniforms.night.value = night;
  // on deck the light swings round as we steer, but stays high enough to look good
  const ld = L.clone(); ld.y = max(ld.y, .55); ld.z = ld.z * .45 + .35; ld.normalize(); sun.position.copy(sun.target.position).addScaledVector(ld, 24); sun.color.copy(P.sun); sun.intensity = (2.5 - night * 1.75) * (1 - stormy * .5) + S.flash * 2;
  hemi.color.copy(P.sm).lerp(WHITE, .5); hemi.groundColor.copy(P.wb).lerp(C('#9a7a5a'), .5); hemi.intensity = 1.75 - night * .95 - stormy * .35 + S.flash; scene.environmentIntensity = .95 - night * .65 - stormy * .3; scene.fog.color.copy(P.sb); scene.fog.near = 70 - stormy * 25 - clamp(S.snow / 2, 0, 1) * 45; scene.fog.far = 400 - clamp(S.snow / 2, 0, 1) * 230;
  lamp.intensity = (night * 26 + stormy * 9) * (1 + .06 * sin(t * 11) + .04 * sin(t * 23));
  clouds.mat.color.copy(P.cl); clouds.mat.emissive.copy(P.cs).multiplyScalar(.62); lands.mat.color.copy(P.land).lerp(P.sb, .25);
  for (const c of clouds) { const u = c.userData; u.a += u.sp * dt * (1 + hk * 14); c.position.x = sin(u.a) * u.r; c.position.z = -cos(u.a) * u.r; c.rotation.y = -u.a }
  swirl.visible = hk > .01; swirl.material.uniforms.k.value = hk * .9;
  rain.visible = S.storm > 0; rain.material.uniforms.k.value = clamp(S.storm / 2, 0, 1); rain.material.uniforms.wind.value = .1 + hk * 1.1; flakes.visible = S.snow > 0; flakes.material.uniforms.k.value = clamp(S.snow / 2, 0, 1);
  boltM.visible = S.flash > .45 && boltM.userData.on;
  // map-fixed effects
  const c = cos(S.heading), s = sin(S.heading); parts.holder.rotation.y = S.heading; parts.holder.position.set(-(travel.x * c + travel.z * s), 0, -(-travel.x * s + travel.z * c));
  const dl = S.sailing ? S.speed * dt : 0; for (const r of rings) { r.life -= dt; r.m.visible = r.life > 0; if (r.life > 0) { r.z += dl; const q = (1.6 - r.life) * 3.2 * r.size + .8; r.m.scale.set(q, 1, q); r.m.position.set(r.x, WATER + waveAt(r.x, r.z) + .2, r.z); r.m.material.uniforms.a.value = r.life / 1.6 } }
  showObjs(dt); clearOut(dt); showBalls(dt); showSky(dt); showShip(dt); parts.tick(dt); sparks.tick(dt);
  if (frame % 3 === 1) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, cam);
}
function showBalls() {
  for (const b of S.balls) { if (!b.m) { b.m = new T.Mesh(M.cannonball.geometry, M.cannonball.material); b.m.scale.setScalar(.42); world.add(b.m); balls.push(b) }
    const p = place({ b: b.b, d: b.d, kind: 'bottle', side: 1 }), k = smooth(4, 16, b.d), rel = wrap(b.b - S.heading), D = 10 + (b.d - 4) * 1.18; b.m.position.set(sin(rel) * D, 1.9 * (1 - k) + (WATER + 2.2) * k + sin(PI * clamp((b.d - 4) / 56, 0, 1)) * 6.5, -cos(rel) * D);
    sea(b.m.position.x, b.m.position.y, b.m.position.z, { g: 0, life: .5, r: .9, gr: 1, k: 1, a: .45, c: '#f0f0f0' }) }
  for (let i = balls.length; i--;) if (!S.balls.includes(balls[i])) { world.remove(balls[i].m); balls.splice(i, 1) }
}
function showSky(dt) {
  const calm = S.storm <= 0 && S.snow <= 0 && night < .7;
  for (const g of gulls) { g.c += g.sp * dt; const x = sin(g.c) * g.rad, z = -46 - cos(g.c) * g.rad; g.q.visible = calm; g.q.position.set(x, g.h + sin(t + g.ph) * 1.2, z); const d = Math.sign(g.sp); face(g.q, cos(g.c) * d, sin(g.c) * d); g.q.rotation.z = -d * .3; const f = sin(t * 6 + g.ph) * (.25 + .3 * max(0, sin(t * .7 + g.ph))); g.l.rotation.z = -f; g.r.rotation.z = f }
  for (const b of bats) { b.a += dt * .5; b.q.visible = night > .25; b.q.position.set(sin(b.a + b.ph) * 26, b.h + sin(t * 2 + b.ph) * 2, -38 + cos(b.a * 1.3 + b.ph) * 14); face(b.q, cos(b.a + b.ph), .8); const f = sin(t * 14 + b.ph) * .8; b.l.rotation.z = -f; b.r.rotation.z = f }
  sleigh.visible = !!S.sleigh; if (S.sleigh) { const q = S.sleigh, kk = t - q.t0, a = q.dir * (-1.05 + kk * .19) + wrap(q.b0 - S.heading), D = 58; sleigh.position.set(sin(a) * D, 12.5 + sin(kk * 1.6) * 1.2, -cos(a) * D); face(sleigh, q.dir * cos(a) - sin(a) * .25, q.dir * sin(a) + cos(a) * .25); sleigh.rotation.order = 'YXZ'; sleigh.rotation.x = cos(kk * 1.6) * .08; q.a = a;
    sleighBits.forEach((b, i) => { b.r.position.y = .1 + sin(t * 6 + i) * .22; b.legs.forEach((l, j) => l.rotation.x = sin(t * 9 + i + (j === 0 || j === 3 ? 0 : PI)) * .75) });
    for (let i = 0; i < 2; i++) { tmp.set(R(-1, 1), R(0, 1.5), 2.5); sleigh.localToWorld(tmp); world.worldToLocal(tmp); sea(tmp.x, tmp.y, tmp.z, { vx: R(-1, 1), vy: R(-1, 1), vz: R(-1, 1), g: 1.4, life: R(1, 2.2), r: R(.5, 1.3), k: 2, c: pick(['#fff3b0', '#ffd54a', '#ffffff']) }) } }
  const hk = S.hurricane > 0; leaves.visible = hk; if (hk) { leafs.forEach((l, i) => { l.x += dt * (13 + l.s * 9); if (l.x > 15) { l.x = -15; l.y = R(0, 9) } O3.position.set(l.x, l.y + sin(t * 3 + l.ph) * .8, l.z); O3.rotation.set(t * 4 + l.ph, t * 5, l.ph); O3.scale.setScalar(l.s * .7); O3.updateMatrix(); leaves.setMatrixAt(i, O3.matrix) }); leaves.instanceMatrix.needsUpdate = true }
}
function showShip(dt) {
  wheel.rotation.z = -S.drag; const sw = rollNow; lampSwing += (sw * .9 + sin(t * 1.3) * .05 - lampSwing) * min(1, dt * 5); lanternO.rotation.z = clamp(lampSwing, -1.2, 1.2); lanternO.rotation.x = sin(t * 1.1) * .05; lamp.position.x = -1.75 + sin(lanternO.rotation.z) * 1;
  recoil = max(0, recoil - dt * 2.4); barrel.position.z = -.05 + recoil * recoil * .6; cannonG.rotation.x = recoil * .05; flashL.intensity = max(0, recoil - .72) * 260;
  // parrot
  const f = S.flap; parrotY = S.hopP > 0 ? sin(S.hopP * PI) * .38 : 0; parrot.position.y = PARROT.y + parrotY + (f > 0 ? abs(sin(t * 13)) * .03 : 0); const wf = f > 0 ? 1.15 + sin(t * 24) * .75 : .06 + sin(t * 2) * .03; wingL.rotation.z = -wf; wingR.rotation.z = wf;
  const talk = S.talking ? sin(t * 17) * .09 : 0; pHead.rotation.set(sin(t * 2.3) * .06 + talk, sin(t * .7) * .38 * (f > 0 ? .2 : 1), sin(t * 1.1) * .14); parrot.rotation.z = -clamp(rollNow * .35, -.4, .4) * -1; parrot.scale.setScalar(1.05);
  // fire on deck
  let fi = 0; flames.forEach((m, i) => { const q = S.fires.find(q => q.k === i); m.visible = !!q; if (!q) return; const z = .95 * (.45 + q.hp / 5) * min(1, (t - q.born) * 2 + .05); q.sz = z; m.scale.set(z * (1 + sin(t * 13 + i) * .07), z * (1 + sin(t * 17 + i * 2) * .13), z * (1 + cos(t * 11 + i) * .07)); m.rotation.set(sin(t * 5 + i) * .06, t * 1.6, sin(t * 7 + i) * .08); fi += z; fireLight.position.copy(m.position).y += 1; if (random() < dt * 14) sparks.add(m.position.x + R(-.3, .3), m.position.y + z, m.position.z + R(-.3, .3), { vx: R(-.4, .4), vy: R(1.2, 2.6), vz: R(-.3, .3), g: -.3, life: R(.6, 1.3), r: R(.05, .12), k: 2, c: pick(['#ffd23f', '#ff8a1a']) }); if (random() < dt * 5) sparks.add(m.position.x, m.position.y + z * 1.4, m.position.z, { vx: R(-.2, .2), vy: R(.8, 1.4), g: -.1, life: 1.8, r: .28, gr: .3, k: 1, a: .3, c: '#6a6262' }) }); fireLight.intensity = fi * 14 * (1 + .2 * sin(t * 19));
  for (const q of snow) { const d = S.snowDepth; q.visible = d > .02; q.scale.set(q.userData.r[0] * (.4 + .6 * d), q.userData.r[1] * d * 1.5, q.userData.r[2] * (.4 + .6 * d)) }
  for (const b of bulbs) { const on = .55 + .45 * Math.sign(sin(t * 3 + b.userData.i * 1.26)); b.material.color.copy(b.userData.c).multiplyScalar(max(.35, on)) }
  // flying coins and treats
  coins = coins.filter(c => (c.life -= dt) > 0); coins.forEach((c, i) => { c.vy -= 9.5 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; O3.position.set(c.x, c.y, c.z); O3.rotation.set(t * c.s, t * c.s * .7, 0); O3.scale.setScalar(.34 * min(1, c.life * 4)); O3.updateMatrix(); coinMesh.setMatrixAt(i, O3.matrix) }); coinMesh.count = coins.length; coinMesh.instanceMatrix.needsUpdate = true;
  tosses = tosses.filter(c => { if ((c.life -= dt) > 0) { c.vy -= 8 * dt; c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt; c.m.rotation.y += dt * 3; c.m.rotation.z = sin(t * 6 + c.s) * .3; c.m.scale.setScalar(c.k * min(1, c.life * 4)); return true } shipG.remove(c.m); return false });
}

/* ---------- effects the game asks for ---------- */
export const fx = {
  splash(o, n = 14, col, size) { const p = place(o); splashAt(p.x, p.z, n, size || 1.2, col); if (col) for (let i = 0; i < n; i++) sea(p.x + R(-1, 1), WATER + R(1, 5), p.z + R(-1, 1), { vx: R(-6, 6), vy: R(2, 9), vz: R(-6, 6), g: 11, life: R(.6, 1.2), r: R(.3, .9), c: col }) },
  coins(n) { for (let i = 0; i < n && coins.length < 70; i++) coins.push({ x: R(-.8, .8), y: 1.6, z: R(-3.6, -2.8), vx: R(-2.2, 2.2), vy: R(4.6, 7.6), vz: R(-1.4, .3), life: R(1.3, 1.9), s: R(4, 11) }); for (let i = 0; i < n; i++) sparks.add(R(-1.2, 1.2), R(1.8, 3.4), -3.2, { vy: R(.5, 2), vx: R(-1, 1), g: 1, life: R(.6, 1.3), r: R(.08, .2), k: 2, c: '#ffe27a' }) },
  toss(names, n, k = .36) { for (let i = 0; i < n; i++) { const nm = pick(names), m = make(nm); m.position.set(R(-.8, .8), 1.7, R(-3.8, -3)); shipG.add(m); tosses.push({ m, vx: R(-1.9, 1.9), vy: R(4.8, 7), vz: R(-1, .1), life: R(1.4, 2), s: R(0, 6), k: k * (nm === 'chick' ? 1.1 : nm.startsWith('egg') ? .55 : 1) }) } },
  cannon() { recoil = 1; for (let i = 0; i < 16; i++) sparks.add(R(-.1, .1), 1.75 + R(-.1, .1), -9.6, { vx: R(-1.6, 1.6), vy: R(-.4, 1.4), vz: R(-7, -1), drag: 2.4, g: -.25, life: R(.9, 1.8), r: R(.7, 1.2), gr: 1.5, k: 1, a: .75, c: '#f3efe6' }); for (let i = 0; i < 14; i++) sparks.add(0, 1.75, -9.5, { vx: R(-2.5, 2.5), vy: R(-1, 3), vz: R(-10, -4), g: 4, life: R(.2, .5), r: R(.3, .8), k: 2, c: pick(['#ffd060', '#ff8a20']) }) },
  feathers() { for (let i = 0; i < 12; i++) sparks.add(HEAD.x + R(-.2, .2), HEAD.y, HEAD.z + .2, { vx: R(-1.3, 1.3), vy: R(.6, 2.4), vz: R(-.4, 1), g: 2.2, drag: .9, life: R(.8, 1.5), r: R(.05, .1), c: pick(['#ff5a3c', '#2a9d4a', '#1e6fd9', '#f2c12e']) }) },
  spray(k, tap) { const e = SPOTS[k], n = tap ? 34 : 46; for (let i = 0; i < n; i++) { const T0 = tap ? .3 : R(.38, .5), x = tap ? e.x + R(-.4, .4) : 1.5 + R(-.1, .1), y = tap ? e.y + 2.3 + R(0, .4) : 1.75, z = tap ? e.z + R(-.4, .4) : -1; sparks.add(x, y, z, { vx: (e.x - x) / T0 + R(-.5, .5), vz: (e.z - z) / T0 + R(-.5, .5), vy: (e.y + .5 - y) / T0 + 4.5 * T0 + R(-.6, .6), g: 9, life: T0 + .06, r: R(.08, .2), c: pick(['#7fd3ff', '#bfe9ff', '#3fa9f5']) }) } },
  steam(k, out) { const e = SPOTS[k]; for (let i = 0; i < 12; i++) sparks.add(e.x + R(-.3, .3), e.y + .5, e.z + R(-.3, .3), { vx: R(-.4, .4), vy: R(1, 2.3), vz: R(-.3, .3), g: -.2, life: R(.9, 1.7), r: R(.4, .8), gr: .9, k: 1, a: .65, c: '#eef4f8' }); if (out) for (let i = 0; i < 24; i++) sparks.add(e.x, e.y + .3, e.z, { vx: R(-2.6, 2.6), vy: R(1.5, 4), vz: R(-2, 2), g: 9, life: R(.5, .9), r: R(.06, .14), c: '#bfe9ff' }) },
  bolt() { const a = R(-.6, .6), D = R(90, 150), pts = [], side = v3(cos(a), 0, sin(a)); let x = sin(a) * D, z = -cos(a) * D, y = 78; const v = [], ix = []; while (y > WATER) { pts.push([x, y]); x += R(-6, 6); y -= R(5, 11) } pts.push([x, WATER]); pts.forEach(([x, y], i) => { const w = .9 * (1 - i / pts.length * .6); v.push(x - side.x * w, y, z - side.z * w, x + side.x * w, y, z + side.z * w); if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q - 1, q + 1, q) } }); boltM.geometry.dispose(); boltM.geometry = new T.BufferGeometry(); boltM.geometry.setAttribute('position', new T.Float32BufferAttribute(v, 3)); boltM.geometry.setIndex(ix); boltM.userData.on = 1 },
  rocket(cols, boom) { const a = R(-.5, .5), D = R(70, 105), x = sin(a) * D, z = -cos(a) * D, h = R(15, 27), T0 = 1.15; for (let i = 0; i < 26; i++) setTimeout(() => { const u = i / 26; sea(x + R(-.2, .2), WATER + h * (1 - (1 - u) ** 2), z, { vy: -2, g: 2, life: .5, r: R(.7, 1.2), k: 2, c: '#ffc85a' }) }, u0(i)); setTimeout(() => { boom(); const c0 = pick(cols), c1 = pick(cols), n = 130; for (let i = 0; i < n; i++) { const q = i / n * 2 - 1, f = i * 2.39996, r = Math.sqrt(1 - q * q), s = R(12, 15); sea(x, WATER + h, z, { vx: cos(f) * r * s, vy: q * s, vz: sin(f) * r * s, drag: 1.1, g: 3.2, life: R(1.5, 2.3), r: R(1.6, 2.8), k: 2, c: i % 3 ? c0 : c1 }) } }, T0 * 1000); function u0(i) { return i / 26 * T0 * 1000 } }
};
/* ---------- for taps and labels ---------- */
export const wheelGeom = () => { const a = screen(WHEEL.x, WHEEL.y, WHEEL.z, null), b = screen(WHEEL.x + .78, WHEEL.y, WHEEL.z, null); return { x: a.x, y: a.y, r: b.x - a.x } };
export const parrotAt = () => { const p = screen(PARROT.x, PARROT.y + .45, PARROT.z, null); return { x: p.x, y: p.y, r: p.s * .62, top: p.y - p.s * .75 } };
export const flameAt = f => { const s = SPOTS[f.k], p = screen(s.x, s.y + .5, s.z, null); return { x: p.x, y: p.y, r: max(44, p.s * .95) } };
export const onScreen = o => { const p = place(o); return abs(p.rel) < 1.25 };
export const stats = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, quality, ratio });
