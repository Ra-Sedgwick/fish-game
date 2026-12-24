import * as THREE from 'three';

/**
 * Color palette derived directly from Tinh Hoang's "Low poly - game art"
 * (https://tinhhoang.artstation.com/projects/0mEk5).
 */
export const PALETTE = {
  // Sky & atmosphere
  skyTop: 0x1ca3ec,
  skyHorizon: 0x67b8f0,
  fog: 0x56ace8,

  // Diorama base & rock
  dioramaRim: 0x45485c,
  sandLight: 0xd9c5b4,
  sandDeep: 0xbfa693,
  rockLight: 0x9aa6b2,
  rockMid: 0x6c7885,
  rockDark: 0x535d69,
  steppingStone: 0xa8b2bc,

  // Grass terraces
  grassTop: 0x3be083,
  grassMid: 0x24d67b,
  grassRim: 0x1db88a,
  grassRimDark: 0x149e7a,

  // Water & foam
  waterShallow: 0x10d4c8,
  waterDeep: 0x178fd6,
  foam: 0xf7f5ee,

  // Foliage & flowers
  palmTrunkLight: 0xd4d8ca,
  palmTrunkDark: 0xb0bab2,
  treeTrunk: 0xc4a88a,
  frondBase: 0x10d4c8,
  frondTip: 0x5bf068,
  leafCobalt: 0x1e4ec8,
  leafTurquoise: 0x14c4b8,
  leafEmerald: 0x22c86e,
  leafLemon: 0xf2e229,
  flowerMagenta: 0xd9299b,
  flowerViolet: 0xa81ce0,
  flowerCenter: 0xf5df2e,

  // Hero fish (echoing cottage marigold + bird cyan/cream accents)
  fishOrangeLight: 0xffad2b,
  fishOrangeDeep: 0xe06a14,
  fishBelly: 0xf7ebd2,
  fishFinBase: 0x1ca8f2,
  fishFinTip: 0xf5df2e,
  fishEye: 0x1e2433,

  // Companion minnows (bird cyan-to-lime gradient)
  minnowHead: 0x1ca8f2,
  minnowBody: 0x14d8c4,
  minnowTail: 0x5bf068,

  // Pellets & clouds
  pelletCore: 0xf5df2e,
  pelletGlow: 0xf59e1b,
  cloudTop: 0xf7f5ee,
  cloudUnder: 0xc4ca58,

  // Fisherman boat & combat accents (Dale Gribble-inspired fisherman)
  boatWoodLight: 0xd9a066,
  boatWoodMid: 0xb5733b,
  boatWoodDark: 0x6b4022,
  capOrangeLight: 0xff7b1c,
  capOrangeDark: 0xd94e0f,
  shirtMaroonLight: 0x9c5a5a,
  shirtMaroonDark: 0x733d3f,
  undershirtWhite: 0xf4f2eb,
  jeansNavy: 0x2b4570,
  aviatorLens: 0x1c212b,
  aviatorFrame: 0xc9b37e,
  fishermanSkin: 0xf2c9a0,
  cigaretteEmber: 0xff5a1f,
  smokePuff: 0xe6ecee,
  coolerRed: 0xd93b48,
  motorCowling: 0x3b6e8c,
  motorMetal: 0x383e4a,
  bobberRed: 0xe84855,
  attackArc: 0x4ef5e8,
  ironArc: 0xe6f2ff,
  dangerTelegraph: 0xff4757,
  dangerCore: 0xff9f43,

  // Gummy worm currency
  gummyPink: 0xff3f8e,
  gummyLime: 0x62f556,
  gummyBlue: 0x24d2ff,
  gummyYellow: 0xffe438,
  gummyOrange: 0xff8a24,

  // Sushi chef squid & pond-edge stall
  squidCoral: 0xff6b8b,
  squidCoralDark: 0xd9486b,
  squidCream: 0xffd8e2,
  chefWhite: 0xf7f5ee,
  chefBand: 0xe84855,
  noriDark: 0x1d2b25,
  tunaRed: 0xf04456,
  shackRoof: 0xe84b54,
  shackWood: 0xc98a52,
  shackWoodDark: 0x7a4b26,
  lanternGlow: 0xffd166,

  // Catfish skin & Iron Jaws upgrade
  catfishTop: 0x3b4e66,
  catfishMid: 0x627e91,
  catfishBelly: 0xdbe2d4,
  catfishFin: 0x2c3d50,
  catfishWhisker: 0x90b0ba,
  ironLight: 0xe2ecf5,
  ironMid: 0x90a3b2,
  ironDark: 0x465463,

  // Catfish Tesla-Coil & electric shock upgrade (Option 2)
  teslaCopperLight: 0xd98744,
  teslaCopperDark: 0x8f4c24,
  teslaBrass: 0xe8b948,
  teslaBatteryYellow: 0xf5cc2e,
  teslaBatteryDark: 0x262c36,
  electricCyan: 0x3ef2ff,
  electricYellow: 0xfff05a,
  electricCore: 0xe8ffff,

  // Experimental tactical utility pig rescue chopper (Concept B)
  chopperOliveLight: 0x628270,
  chopperOliveDark: 0x3b5347,
  chopperYellowLight: 0xf7cf38,
  chopperYellowDark: 0xd99f1c,
  chopperGlass: 0x325066,
  chopperDarkMetal: 0x2f3844,
  pigPinkLight: 0xffa6be,
  pigPinkDark: 0xe37898,
  pigSnout: 0xffc4d4,
  pigEarInner: 0xd65b82,
} as const;

export type GradientAxis = 'x' | 'y' | 'z';

/**
 * Applies a smooth two- or three-stop vertex-color gradient along an axis
 * so geometries match Tinh Hoang's single-gradient-atlas low-poly aesthetic
 * while retaining crisp flat-shaded facets.
 */
export function applyVertexGradient(
  geometry: THREE.BufferGeometry,
  colorStart: THREE.ColorRepresentation,
  colorEnd: THREE.ColorRepresentation,
  axis: GradientAxis = 'y',
  jitter = 0.03
): THREE.BufferGeometry {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const pos = geo.attributes.position;
  const minVal = box.min[axis];
  const span = Math.max(0.0001, box.max[axis] - minVal);

  const cA = new THREE.Color(colorStart);
  const cB = new THREE.Color(colorEnd);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);

  // Apply uniform subtle variation per triangle face to accentuate flat facets
  for (let i = 0; i < pos.count; i += 3) {
    const faceJitter = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const delta = (faceJitter - 0.5) * jitter;

    for (let k = 0; k < 3 && i + k < pos.count; k++) {
      const idx = i + k;
      const coord =
        axis === 'x' ? pos.getX(idx) : axis === 'y' ? pos.getY(idx) : pos.getZ(idx);
      const t = THREE.MathUtils.clamp((coord - minVal) / span + delta, 0, 1);
      tmp.copy(cA).lerp(cB, t);
      colors[idx * 3] = tmp.r;
      colors[idx * 3 + 1] = tmp.g;
      colors[idx * 3 + 2] = tmp.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createLowPolyMaterial(
  options: THREE.MeshStandardMaterialParameters = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    flatShading: true,
    roughness: 0.78,
    metalness: 0.04,
    ...options,
  });
}
