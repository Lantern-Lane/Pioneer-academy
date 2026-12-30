import * as THREE from 'https://esm.sh/three@0.170.0';
import { RoundedBoxGeometry } from 'https://esm.sh/three@0.170.0/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/OutputPass.js';

const _targetVec = new THREE.Vector3();
const _targetScale = new THREE.Vector3();
const _focusVec = new THREE.Vector3();

function detectSoftwareGl() {
  let gl = null;
  try {
    const probe = document.createElement('canvas');
    gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return { supported: false, isSoftware: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftware };
  } catch {
    return { supported: false, isSoftware: true };
  } finally {
    if (gl) {
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // Ignore cleanup failures on restricted contexts
      }
    }
  }
}

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x091b33);

  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const stripGeo = new THREE.PlaneGeometry(1, 1);

  const mats = [];
  const makePanel = (color, intensity, pos, rot, scale, geo = panelGeo) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    envScene.add(mesh);
    mats.push(mat);
    return mesh;
  };

  // Warm cream overhead key softbox
  makePanel(0xfff5e6, 3.6, [4.2, 7.2, 4.4], [Math.PI / 2.5, 0.3, 0], [8.5, 6.2, 1]);
  // Crisp architectural rim strip for glass specular edges
  makePanel(0xffffff, 5.2, [6.5, 2.5, 3.5], [0, -Math.PI / 2.4, 0], [0.9, 9.0, 1], stripGeo);
  // Cool sky-blue broad side fill panel
  makePanel(0x88bae8, 2.2, [-7.2, 2.2, 2.2], [0, Math.PI / 2, 0], [10.5, 6.5, 1]);
  // Warm orange studio rim bounce (matches Pioneer accent)
  makePanel(0xf26419, 2.8, [4.8, -1.2, -6.2], [0, -0.5, 0], [6.5, 5.2, 1]);
  // Narrow cool top-back catchlight strip for beveled edges
  makePanel(0xdbeeff, 4.0, [-3.0, 6.0, -5.0], [Math.PI / 3, 0.4, 0], [7.5, 1.1, 1], stripGeo);
  // Neutral front fill catchlight for glass refraction depth
  makePanel(0xffffff, 1.65, [-1.8, 1.2, 7.5], [0, Math.PI, 0], [6.2, 4.2, 1]);
  // Deep ink-blue studio floor bounce
  makePanel(0x0c2240, 1.1, [0, -6.2, 0], [-Math.PI / 2, 0, 0], [16, 16, 1]);

  const envRT = pmrem.fromScene(envScene, 0.032);
  panelGeo.dispose();
  stripGeo.dispose();
  mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return envRT;
}

function createStudioBackdropTexture(centerXRatio, centerYRatio, maxAnisotropy) {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep ink studio base
  ctx.fillStyle = '#051121';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural cool halo behind sculpture (calibrated for ACESFilmic)
  const cx = w * centerXRatio;
  const cy = h * centerYRatio;
  const rad = ctx.createRadialGradient(cx, cy, w * 0.02, cx, cy, w * 0.6);
  rad.addColorStop(0, '#1e4a82');
  rad.addColorStop(0.32, '#102e54');
  rad.addColorStop(0.68, '#081a30');
  rad.addColorStop(1, '#040e1c');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Faint warm studio bounce right behind sculpture rim for richer glass refraction
  const warm = ctx.createRadialGradient(cx - w * 0.1, cy + h * 0.06, 0, cx - w * 0.1, cy + h * 0.06, w * 0.32);
  warm.addColorStop(0, 'rgba(232, 90, 23, 0.16)');
  warm.addColorStop(1, 'rgba(232, 90, 23, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, w, h);

  // Subtle precision grid hairlines softly faded into background (great behind refractive glass!)
  ctx.strokeStyle = 'rgba(155, 196, 240, 0.06)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPaperMaps(maxAnisotropy) {
  const w = 512;
  const h = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const actx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d');

  actx.fillStyle = '#f3ede2';
  actx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const varTone = ((y * 17) % 13) / 13;
    const alpha = y % 4 === 0 ? 0.14 + varTone * 0.06 : 0.04 + varTone * 0.03;
    actx.fillStyle = `rgba(11, 31, 58, ${alpha.toFixed(3)})`;
    actx.fillRect(0, y, w, 1);

    const bVal = Math.round(92 + (y % 4 === 0 ? 48 : -26) + varTone * 24);
    bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.fillRect(0, y, w, 1);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

function createClothMaps(maxAnisotropy) {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  // Base linen roughness ~ 0.72 -> 184
  rctx.fillStyle = '#b8b8b8';
  rctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    const shade = y % 8 === 0 ? '#9c9c9c' : '#646464';
    bctx.fillStyle = shade;
    bctx.fillRect(0, y, size, 2);

    const rShade = y % 8 === 0 ? '#cfcfcf' : '#a4a4a4';
    rctx.fillStyle = rShade;
    rctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    bctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.22)';
    bctx.fillRect(x, 0, 2, size);

    rctx.fillStyle = x % 8 === 0 ? 'rgba(240,240,240,0.22)' : 'rgba(130,130,130,0.22)';
    rctx.fillRect(x, 0, 2, size);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.5, 2.5);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.5, 2.5);
  roughnessMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap };
}

function createClothCoverAlbedo(hexColor, accentHex, foilRuleHex, maxAnisotropy) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven linen tonal modulation
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let i = 0; i < size; i += 4) {
    ctx.fillRect(i, 0, 1, size);
    ctx.fillRect(0, i, size, 1);
  }

  // Slight edge darkening around hardcover perimeter
  const edgeGrad = ctx.createRadialGradient(size / 2, size / 2, size * 0.25, size / 2, size / 2, size * 0.72);
  edgeGrad.addColorStop(0, 'rgba(255,255,255,0.04)');
  edgeGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  // Debossed architectural cover frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 7;
  ctx.strokeRect(42, 42, size - 84, size - 84);

  ctx.strokeStyle = foilRuleHex;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(58, 58, size - 116, size - 116);

  // Subtle geometric emblem (compass/orbit motif embossed on cover)
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 96, 36, -0.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 96, 36, 0.45, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBrushedMetalRoughness(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#484848';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const t = ((y * 73) % 29) / 29;
    const v = Math.round(42 + t * 52);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRulerTickTexture(maxAnisotropy) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(232, 90, 23, 0.92)';

  // Scale graduation ticks along bottom edge & left edge
  for (let i = 0; i <= 40; i++) {
    const pos = 36 + (i / 40) * 440;
    const len = i % 10 === 0 ? 32 : i % 5 === 0 ? 22 : 13;
    ctx.lineWidth = i % 10 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(pos, size - 16);
    ctx.lineTo(pos, size - 16 - len);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(16, size - pos);
    ctx.lineTo(16 + len, size - pos);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function enableShadows(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function buildHardcoverBook({
  width,
  depth,
  thickness,
  coverTex,
  spineColor,
  foilColor,
  ribbonColor,
  clothMaps,
  paperMaps,
  metalRoughTex,
  disposables,
}) {
  const group = new THREE.Group();
  const coverThickness = 0.048;
  const pageHeight = thickness - coverThickness * 2;
  const pageWidth = width - 0.1;
  const pageDepth = depth - 0.1;

  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: coverTex,
    bumpMap: clothMaps.bumpMap,
    bumpScale: 0.012,
    roughnessMap: clothMaps.roughnessMap,
    roughness: 0.86,
    metalness: 0.05,
    sheen: 0.48,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xdbe8f8),
  });
  const spineMat = new THREE.MeshPhysicalMaterial({
    color: spineColor,
    bumpMap: clothMaps.bumpMap,
    bumpScale: 0.01,
    roughnessMap: clothMaps.roughnessMap,
    roughness: 0.82,
    metalness: 0.08,
    sheen: 0.4,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0xc8dcf5),
  });
  const foilMat = new THREE.MeshPhysicalMaterial({
    color: foilColor,
    roughnessMap: metalRoughTex,
    roughness: 0.45,
    metalness: 0.92,
    anisotropy: 0.68,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: paperMaps.map,
    bumpMap: paperMaps.bumpMap,
    bumpScale: 0.008,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: ribbonColor,
    roughness: 0.48,
    metalness: 0.06,
    sheen: 0.85,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(ribbonColor).offsetHSL(0, 0, 0.2),
  });

  // Beveled rounded hardcover boards
  const boardGeo = new RoundedBoxGeometry(width, coverThickness, depth, 4, 0.014);
  const topBoard = new THREE.Mesh(boardGeo, coverMat);
  topBoard.position.y = (thickness - coverThickness) * 0.5;
  const bottomBoard = new THREE.Mesh(boardGeo, coverMat);
  bottomBoard.position.y = -(thickness - coverThickness) * 0.5;

  // Beveled recessed page block
  const pageGeo = new RoundedBoxGeometry(pageWidth, pageHeight, pageDepth, 3, 0.01);
  const pages = new THREE.Mesh(pageGeo, pageMat);
  pages.position.x = 0.036;

  // High-subdivision curved spine cylinder along -X edge
  const spineGeo = new THREE.CylinderGeometry(
    thickness * 0.5,
    thickness * 0.5,
    depth - 0.006,
    36,
    2,
    false,
    Math.PI,
    Math.PI
  );
  spineGeo.rotateX(Math.PI / 2);
  const spine = new THREE.Mesh(spineGeo, spineMat);
  spine.position.set(-width * 0.5 + 0.018, 0, 0);

  // Sculpted raised foil spine hubs (5 classic binder ribs)
  const bandGeo = new THREE.TorusGeometry(thickness * 0.506, 0.014, 16, 36, Math.PI);
  bandGeo.rotateY(Math.PI / 2);
  bandGeo.rotateX(Math.PI / 2);
  const bandZPositions = [-depth * 0.38, -depth * 0.19, 0, depth * 0.19, depth * 0.38];
  bandZPositions.forEach((bz) => {
    const band = new THREE.Mesh(bandGeo, foilMat);
    band.position.set(-width * 0.5 + 0.018, 0, bz);
    group.add(band);
  });

  // Precision metallic corner protectors on front-right corners of top board
  const cornerGeo = new RoundedBoxGeometry(0.14, coverThickness + 0.008, 0.14, 3, 0.012);
  const corner1 = new THREE.Mesh(cornerGeo, foilMat);
  corner1.position.set(width * 0.5 - 0.068, (thickness - coverThickness) * 0.5, depth * 0.5 - 0.068);
  const corner2 = new THREE.Mesh(cornerGeo, foilMat);
  corner2.position.set(width * 0.5 - 0.068, (thickness - coverThickness) * 0.5, -depth * 0.5 + 0.068);

  // Head & tail sewn endbands visible at top/bottom of page block spine
  const endbandGeo = new THREE.CylinderGeometry(0.022, 0.022, pageHeight + 0.004, 16);
  const headBand = new THREE.Mesh(endbandGeo, foilMat);
  headBand.position.set(-width * 0.5 + 0.052, 0, depth * 0.45);
  const tailBand = new THREE.Mesh(endbandGeo, foilMat);
  tailBand.position.set(-width * 0.5 + 0.052, 0, -depth * 0.45);

  // Sculpted beveled bookmark ribbon protruding along +Z
  const ribbonShape = new THREE.Shape();
  ribbonShape.moveTo(-0.048, 0);
  ribbonShape.lineTo(0.048, 0);
  ribbonShape.lineTo(0.048, 0.38);
  ribbonShape.lineTo(0, 0.27);
  ribbonShape.lineTo(-0.048, 0.38);
  ribbonShape.closePath();
  const ribbonGeo = new THREE.ExtrudeGeometry(ribbonShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  ribbonGeo.rotateX(Math.PI / 2);
  const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbon.position.set(width * 0.16, 0.016, depth * 0.44);

  group.add(bottomBoard, pages, topBoard, spine, corner1, corner2, headBand, tailBand, ribbon);
  enableShadows(group, true, true);

  disposables.geometries.push(boardGeo, pageGeo, spineGeo, bandGeo, cornerGeo, endbandGeo, ribbonGeo);
  disposables.materials.push(coverMat, spineMat, foilMat, pageMat, ribbonMat);
  return group;
}

function buildOpenBook(paperMaps, clothMaps, metalRoughTex, disposables) {
  const group = new THREE.Group();

  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2a4f,
    bumpMap: clothMaps.bumpMap,
    bumpScale: 0.01,
    roughnessMap: clothMaps.roughnessMap,
    roughness: 0.84,
    metalness: 0.08,
    sheen: 0.45,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xb8d4f5),
  });
  const spineMat = new THREE.MeshPhysicalMaterial({
    color: 0xe85a17,
    roughnessMap: metalRoughTex,
    roughness: 0.38,
    metalness: 0.62,
    clearcoat: 0.6,
    clearcoatRoughness: 0.22,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: paperMaps.map,
    bumpMap: paperMaps.bumpMap,
    bumpScale: 0.006,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xe85a17,
    roughness: 0.45,
    sheen: 0.9,
    sheenRoughness: 0.32,
  });

  // Beveled wing cover boards
  const wingGeo = new RoundedBoxGeometry(0.88, 0.04, 1.14, 4, 0.012);
  const leftCover = new THREE.Mesh(wingGeo, coverMat);
  leftCover.position.set(-0.46, -0.02, 0);
  leftCover.rotation.z = 0.22;

  const rightCover = new THREE.Mesh(wingGeo, coverMat);
  rightCover.position.set(0.46, -0.02, 0);
  rightCover.rotation.z = -0.22;

  // High-segment curved spine cradle
  const spineGeo = new THREE.CylinderGeometry(0.056, 0.056, 1.15, 32);
  spineGeo.rotateX(Math.PI / 2);
  const spine = new THREE.Mesh(spineGeo, spineMat);
  spine.position.set(0, -0.105, 0);

  // High-curve-segment arched page blocks with subtle bevel
  const makeArchPage = (sign, offsetY, thickness, insetX) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(sign * 0.38, 0.16, sign * (0.8 - insetX), 0.16);
    s.lineTo(sign * (0.8 - insetX), 0.16 + thickness);
    s.quadraticCurveTo(sign * 0.38, 0.21 + thickness * 0.5, 0, 0.042);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.02,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 30,
    });
    g.translate(0, 0, -0.51);
    const m = new THREE.Mesh(g, pageMat);
    m.position.y = -0.08 + offsetY;
    disposables.geometries.push(g);
    return m;
  };

  // Sculpted gutter silk ribbon
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, -0.46),
    new THREE.Vector3(0, 0.0, 0.1),
    new THREE.Vector3(0.08, -0.04, 0.58),
    new THREE.Vector3(0.14, -0.16, 0.72),
  ]);
  const cordGeo = new THREE.TubeGeometry(cordCurve, 28, 0.012, 10, false);
  const cord = new THREE.Mesh(cordGeo, ribbonMat);

  group.add(
    leftCover,
    rightCover,
    spine,
    makeArchPage(1, 0, 0.068, 0),
    makeArchPage(-1, 0, 0.056, 0),
    makeArchPage(1, 0.05, 0.014, 0.04),
    makeArchPage(-1, 0.046, 0.014, 0.05),
    cord
  );
  enableShadows(group, true, true);

  disposables.geometries.push(wingGeo, spineGeo, cordGeo);
  disposables.materials.push(coverMat, spineMat, pageMat, ribbonMat);
  return group;
}

function buildSetSquare(isSoftware, rulerTex, disposables) {
  // Smooth rounded drafting triangle via rounded bevels
  const outer = new THREE.Shape();
  outer.moveTo(0.05, 0);
  outer.lineTo(1.02, 0);
  outer.quadraticCurveTo(1.08, 0, 1.04, 0.06);
  outer.lineTo(0.06, 1.04);
  outer.quadraticCurveTo(0, 1.08, 0, 1.02);
  outer.lineTo(0, 0.05);
  outer.quadraticCurveTo(0, 0, 0.05, 0);

  const hole = new THREE.Path();
  hole.moveTo(0.2, 0.19);
  hole.lineTo(0.62, 0.19);
  hole.lineTo(0.19, 0.62);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 5,
    curveSegments: 24,
  });
  geo.center();

  // Optical frosted clear acrylic glass!
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f9ff,
    roughness: 0.1,
    metalness: 0.02,
    transmission: isSoftware ? 0 : 0.9,
    ior: 1.49,
    thickness: 0.28,
    attenuationColor: new THREE.Color(0xcce4ff),
    attenuationDistance: 1.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: isSoftware ? 0.52 : 1,
  });

  // Etched orange scale marks aligned cleanly outside front & back bevel faces
  const tickGeo = new THREE.PlaneGeometry(1.04, 1.04);
  const tickMat = new THREE.MeshBasicMaterial({
    map: rulerTex,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const ticksFront = new THREE.Mesh(tickGeo, tickMat);
  ticksFront.position.set(0.0, 0.0, 0.049);
  const ticksBack = new THREE.Mesh(tickGeo, tickMat);
  ticksBack.position.set(0.0, 0.0, -0.049);
  ticksBack.scale.x = -1;

  const edgeGeo = new THREE.EdgesGeometry(geo, 24);
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xf26419,
    transparent: true,
    opacity: 0.85,
  });

  const group = new THREE.Group();
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = true;
  body.receiveShadow = true;
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  group.add(body, edges, ticksFront, ticksBack);

  disposables.geometries.push(geo, edgeGeo, tickGeo);
  disposables.materials.push(mat, edgeMat, tickMat);
  return group;
}

function buildLatheCollar(radius, metalMat, disposables) {
  // Sculpted machined orbital collar profile
  const pts = [
    new THREE.Vector2(radius * 0.75, -0.062),
    new THREE.Vector2(radius * 1.35, -0.056),
    new THREE.Vector2(radius * 1.55, -0.024),
    new THREE.Vector2(radius * 1.38, 0),
    new THREE.Vector2(radius * 1.55, 0.024),
    new THREE.Vector2(radius * 1.35, 0.056),
    new THREE.Vector2(radius * 0.75, 0.062),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  disposables.geometries.push(geo);
  return new THREE.Mesh(geo, metalMat);
}

export function initHeroScene({ stageEl, canvasWrapEl, fallbackEl }) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const { supported, isSoftware } = detectSoftwareGl();

  const showFallback = () => {
    if (canvasWrapEl) canvasWrapEl.innerHTML = '';
    if (fallbackEl) fallbackEl.hidden = false;
    if (stageEl) stageEl.setAttribute('data-scene-state', 'fallback');
  };

  if (!supported || !canvasWrapEl) {
    showFallback();
    return { destroy: () => {} };
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftware,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    showFallback();
    return { destroy: () => {} };
  }

  const disposables = { geometries: [], materials: [], textures: [] };

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const dpr = isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = !isSoftware;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasWrapEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07172c, 0.036);

  const envRT = createStudioEnvironment(renderer);
  scene.environment = envRT.texture;

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Seamless studio radial gradient backdrop inside the scene so optical glass refracts real ink-blue + faint grid lines
  const bgDesktopTex = createStudioBackdropTexture(0.7, 0.42, maxAniso);
  const bgMobileTex = createStudioBackdropTexture(0.5, 0.34, maxAniso);
  disposables.textures.push(bgDesktopTex, bgMobileTex);
  scene.background = bgDesktopTex;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);

  // Calibrated 3-point studio lighting rig with soft PCF shadows
  const hemiLight = new THREE.HemisphereLight(0xaad0fa, 0x0b1e38, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff3e0, 2.8);
  keyLight.position.set(5.2, 7.2, 6.2);
  if (!isSoftware) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1.5;
    keyLight.shadow.camera.far = 22;
    const d = 4.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.025;
    keyLight.shadow.radius = 5;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff7b33, 1.75);
  rimLight.position.set(-4.8, 2.4, -5.6);
  scene.add(rimLight);

  const coolFill = new THREE.DirectionalLight(0x82b8ff, 0.9);
  coolFill.position.set(-6.2, -1.2, 4.2);
  scene.add(coolFill);

  // Subtle internal warm core point light to illuminate glass refractions from within
  const coreLight = new THREE.PointLight(0xff843d, 2.8, 5.4, 2);
  coreLight.position.set(0, 0.9, 0);

  const paperMaps = createPaperMaps(maxAniso);
  const clothMaps = createClothMaps(maxAniso);
  const metalRoughTex = createBrushedMetalRoughness(maxAniso);
  const rulerTex = createRulerTickTexture(maxAniso);
  const coverNavyTex = createClothCoverAlbedo('#0f294d', '#f26419', 'rgba(255,255,255,0.45)', maxAniso);
  const coverWhiteTex = createClothCoverAlbedo('#f4f7fc', '#0b1f3a', 'rgba(232,90,23,0.65)', maxAniso);
  const coverOrangeTex = createClothCoverAlbedo('#df5410', '#fff4ec', 'rgba(11,31,58,0.45)', maxAniso);
  disposables.textures.push(
    paperMaps.map,
    paperMaps.bumpMap,
    clothMaps.bumpMap,
    clothMaps.roughnessMap,
    metalRoughTex,
    rulerTex,
    coverNavyTex,
    coverWhiteTex,
    coverOrangeTex
  );

  // Master sculpture root
  const sculpture = new THREE.Group();
  sculpture.add(coreLight);
  scene.add(sculpture);

  const parts = [];
  const registerPart = (obj, restPos, restRot, explodeDir, explodeRot, order) => {
    obj.position.copy(restPos);
    obj.rotation.set(restRot[0], restRot[1], restRot[2]);
    sculpture.add(obj);
    parts.push({
      obj,
      restPos: restPos.clone(),
      restRot: [...restRot],
      explodeDir: explodeDir.clone(),
      explodeRot: [...explodeRot],
      order,
    });
  };

  // 1. Orbiting Atom Assembly — high-subdivision nucleons + transmissive optical glass shell
  // Elevated cleanly above the hardcover book stack so rings never intersect the top book
  const atomCenter = new THREE.Vector3(0, 0.9, 0);
  const nucleusGroup = new THREE.Group();

  const protonGeo = new THREE.SphereGeometry(0.155, 36, 28);
  const orangeCeramicMat = new THREE.MeshPhysicalMaterial({
    color: 0xf26419,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });
  const inkSteelMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e4a82,
    roughnessMap: metalRoughTex,
    roughness: 0.42,
    metalness: 0.92,
    anisotropy: 0.72,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
  });
  const chalkMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fc,
    roughness: 0.46,
    metalness: 0.06,
    sheen: 0.28,
    sheenRoughness: 0.6,
  });

  const nucleonOffsets = [
    [0, 0, 0, 0],
    [0.18, 0.08, 0.06, 1],
    [-0.17, 0.11, 0.08, 2],
    [0.06, -0.17, 0.11, 0],
    [-0.08, -0.12, -0.16, 1],
    [0.12, 0.14, -0.14, 2],
    [-0.15, -0.04, 0.14, 0],
    [0.05, 0.2, 0.03, 1],
    [-0.03, -0.19, -0.03, 2],
    [0.18, -0.08, -0.09, 0],
  ];
  const nucMats = [orangeCeramicMat, inkSteelMat, chalkMat];
  nucleonOffsets.forEach(([x, y, z, mIdx]) => {
    const sphere = new THREE.Mesh(protonGeo, nucMats[mIdx]);
    sphere.position.set(x, y, z);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    nucleusGroup.add(sphere);
  });

  // Optical glass containment orb enveloping the nucleus
  const glassOrbGeo = new THREE.SphereGeometry(0.52, 48, 36);
  const glassOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.03,
    metalness: 0.0,
    transmission: isSoftware ? 0 : 0.94,
    ior: 1.52,
    thickness: 0.9,
    attenuationColor: new THREE.Color(0xc4dfff),
    attenuationDistance: 2.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    specularIntensity: 1.0,
    envMapIntensity: 1.6,
    transparent: true,
    opacity: isSoftware ? 0.24 : 1,
    depthWrite: !isSoftware,
  });
  const glassOrb = new THREE.Mesh(glassOrbGeo, glassOrbMat);
  glassOrb.castShadow = false;
  glassOrb.receiveShadow = false;
  nucleusGroup.add(glassOrb);

  disposables.geometries.push(protonGeo, glassOrbGeo);
  disposables.materials.push(orangeCeramicMat, inkSteelMat, chalkMat, glassOrbMat);

  registerPart(
    nucleusGroup,
    atomCenter,
    [0, 0, 0],
    new THREE.Vector3(0, 0.45, 0.4),
    [0.4, 0.8, 0.2],
    0.0
  );

  // 3 High-subdivision machined orbital rings with LatheGeometry collars + 6 orbiting electrons
  // Radii tuned so lowest arc floats crisply above the top hardcover book
  const orbitConfigs = [
    { rx: 1.38, ry: 1.38, tilt: [0.46, 0.14, -0.34], color: 0xf4f7fc, metal: 0.88, rough: 0.22, speed: 0.82, radius: 0.023 },
    { rx: 1.5, ry: 1.5, tilt: [-0.58, 0.44, 0.52], color: 0xf26419, metal: 0.72, rough: 0.28, speed: -0.64, radius: 0.025 },
    { rx: 1.2, ry: 1.2, tilt: [1.14, -0.22, 0.18], color: 0x99c2f0, metal: 0.92, rough: 0.2, speed: 0.96, radius: 0.019 },
  ];

  const electronGeo = new THREE.SphereGeometry(0.088, 28, 22);
  const electronHaloGeo = new THREE.TorusGeometry(0.132, 0.009, 14, 36);
  const electronMatWhite = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xdbe9ff,
    emissiveIntensity: 0.7,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const electronMatOrange = new THREE.MeshPhysicalMaterial({
    color: 0xff7b33,
    emissive: 0xf26419,
    emissiveIntensity: 0.92,
    roughness: 0.14,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  disposables.geometries.push(electronGeo, electronHaloGeo);
  disposables.materials.push(electronMatWhite, electronMatOrange);

  const orbitalAnimators = [];
  orbitConfigs.forEach((cfg, idx) => {
    const orbitGroup = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(cfg.rx, cfg.radius, 24, 128);
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: cfg.color,
      roughnessMap: metalRoughTex,
      roughness: cfg.rough + 0.15,
      metalness: cfg.metal,
      anisotropy: 0.75,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.castShadow = true;
    ringMesh.receiveShadow = true;
    orbitGroup.add(ringMesh);
    disposables.geometries.push(ringGeo);
    disposables.materials.push(ringMat);

    // Sculpted metallic collars mounted on each orbital ring
    const collarCount = 4;
    for (let c = 0; c < collarCount; c++) {
      const ang = (c / collarCount) * Math.PI * 2 + idx * 0.4;
      const collar = buildLatheCollar(cfg.radius, idx === 1 ? orangeCeramicMat : inkSteelMat, disposables);
      collar.position.set(Math.cos(ang) * cfg.rx, Math.sin(ang) * cfg.ry, 0);
      collar.rotation.z = ang;
      collar.castShadow = true;
      orbitGroup.add(collar);
    }

    const electrons = [];
    for (let e = 0; e < 2; e++) {
      const eGroup = new THREE.Group();
      const sphere = new THREE.Mesh(electronGeo, e === 0 ? electronMatOrange : electronMatWhite);
      sphere.castShadow = true;
      const halo = new THREE.Mesh(electronHaloGeo, ringMat);
      eGroup.add(sphere, halo);
      const phase = e * Math.PI + idx * 0.9;
      eGroup.position.set(Math.cos(phase) * cfg.rx, Math.sin(phase) * cfg.ry, 0);
      orbitGroup.add(eGroup);
      electrons.push({ eGroup, phase });
    }

    orbitalAnimators.push({
      orbitGroup,
      electrons,
      rx: cfg.rx,
      ry: cfg.ry,
      speed: cfg.speed,
      baseTilt: cfg.tilt,
    });

    const outDir = new THREE.Vector3(
      idx === 0 ? 1.15 : idx === 1 ? -1.1 : 0.2,
      idx === 2 ? 1.25 : 0.45,
      idx === 1 ? -0.8 : 0.7
    );
    registerPart(
      orbitGroup,
      atomCenter,
      cfg.tilt,
      outDir,
      [0.35, -0.5, 0.45],
      0.14 + idx * 0.1
    );
  });

  // 2. Beveled Hardcover Book Stack (lowered cleanly below orbiting atom rings)
  const book1 = buildHardcoverBook({
    width: 1.94,
    depth: 1.4,
    thickness: 0.29,
    coverTex: coverNavyTex,
    spineColor: 0x0b1f3a,
    foilColor: 0xf26419,
    ribbonColor: 0xf26419,
    clothMaps,
    paperMaps,
    metalRoughTex,
    disposables,
  });
  registerPart(
    book1,
    new THREE.Vector3(-0.08, -1.44, 0.18),
    [0.05, 0.34, -0.02],
    new THREE.Vector3(-1.35, -1.15, 0.75),
    [0.35, 0.7, -0.25],
    0.42
  );

  const book2 = buildHardcoverBook({
    width: 1.68,
    depth: 1.24,
    thickness: 0.25,
    coverTex: coverWhiteTex,
    spineColor: 0xd5dfec,
    foilColor: 0x13335d,
    ribbonColor: 0x0b1f3a,
    clothMaps,
    paperMaps,
    metalRoughTex,
    disposables,
  });
  registerPart(
    book2,
    new THREE.Vector3(0.14, -1.15, 0.06),
    [-0.03, -0.28, 0.03],
    new THREE.Vector3(1.25, -0.75, 0.85),
    [-0.25, -0.65, 0.22],
    0.52
  );

  const book3 = buildHardcoverBook({
    width: 1.44,
    depth: 1.08,
    thickness: 0.22,
    coverTex: coverOrangeTex,
    spineColor: 0xb84308,
    foilColor: 0xfff3ea,
    ribbonColor: 0xffffff,
    clothMaps,
    paperMaps,
    metalRoughTex,
    disposables,
  });
  registerPart(
    book3,
    new THREE.Vector3(-0.18, -0.88, -0.04),
    [0.04, 0.56, -0.04],
    new THREE.Vector3(-0.95, -0.35, -1.1),
    [0.45, 0.5, 0.32],
    0.6
  );

  // Floating open study book balancing right flank
  const openBook = buildOpenBook(paperMaps, clothMaps, metalRoughTex, disposables);
  openBook.scale.setScalar(0.84);
  registerPart(
    openBook,
    new THREE.Vector3(1.62, -0.34, 0.34),
    [0.42, -0.58, -0.18],
    new THREE.Vector3(1.75, 0.35, 1.05),
    [0.55, -0.8, 0.35],
    0.68
  );

  // 3. Precision Geometric Solids — anodized metal + refractive quartz glass icosahedron
  const octGeo = new THREE.OctahedronGeometry(0.38, 0);
  const octMat = new THREE.MeshPhysicalMaterial({
    color: 0xf26419,
    roughnessMap: metalRoughTex,
    roughness: 0.32,
    metalness: 0.84,
    anisotropy: 0.65,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  const octEdgeGeo = new THREE.EdgesGeometry(octGeo, 10);
  const octEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82 });
  const octGroup = new THREE.Group();
  const octMesh = new THREE.Mesh(octGeo, octMat);
  octMesh.castShadow = true;
  octMesh.receiveShadow = true;
  octGroup.add(octMesh, new THREE.LineSegments(octEdgeGeo, octEdgeMat));

  // Corner precision rivets on octahedron vertices
  const rivetGeo = new THREE.SphereGeometry(0.036, 16, 12);
  const rivetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.94 });
  const octVerts = [
    [0.38, 0, 0],
    [-0.38, 0, 0],
    [0, 0.38, 0],
    [0, -0.38, 0],
    [0, 0, 0.38],
    [0, 0, -0.38],
  ];
  octVerts.forEach(([x, y, z]) => {
    const r = new THREE.Mesh(rivetGeo, rivetMat);
    r.position.set(x, y, z);
    octGroup.add(r);
  });
  disposables.geometries.push(octGeo, octEdgeGeo, rivetGeo);
  disposables.materials.push(octMat, octEdgeMat, rivetMat);

  registerPart(
    octGroup,
    new THREE.Vector3(-1.54, 0.5, 0.62),
    [0.48, 0.64, 0.22],
    new THREE.Vector3(-1.7, 0.85, 1.15),
    [1.1, 0.9, -0.4],
    0.74
  );

  // Optical glass icosahedron enclosing a luminous faceted inner crystal!
  const icoGeo = new THREE.IcosahedronGeometry(0.39, 0);
  const icoGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef6ff,
    roughness: 0.04,
    metalness: 0.0,
    transmission: isSoftware ? 0 : 0.95,
    ior: 1.58,
    thickness: 1.25,
    attenuationColor: new THREE.Color(0x9ecaff),
    attenuationDistance: 1.8,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    specularIntensity: 1.0,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: isSoftware ? 0.42 : 1,
  });
  const icoCoreGeo = new THREE.OctahedronGeometry(0.16, 0);
  const icoCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0xf26419,
    emissive: 0xe85a17,
    emissiveIntensity: 0.65,
    roughness: 0.16,
    metalness: 0.82,
  });
  const icoEdgeGeo = new THREE.EdgesGeometry(icoGeo, 10);
  const icoEdgeMat = new THREE.LineBasicMaterial({ color: 0xdbeeff, transparent: true, opacity: 0.68 });
  const icoGroup = new THREE.Group();
  const icoMesh = new THREE.Mesh(icoGeo, icoGlassMat);
  const icoCore = new THREE.Mesh(icoCoreGeo, icoCoreMat);
  icoCore.rotation.set(0.3, 0.6, 0.2);
  icoGroup.add(icoMesh, icoCore, new THREE.LineSegments(icoEdgeGeo, icoEdgeMat));
  disposables.geometries.push(icoGeo, icoCoreGeo, icoEdgeGeo);
  disposables.materials.push(icoGlassMat, icoCoreMat, icoEdgeMat);

  registerPart(
    icoGroup,
    new THREE.Vector3(1.48, 1.56, -0.36),
    [0.32, 0.52, -0.25],
    new THREE.Vector3(1.65, 1.35, -0.95),
    [-0.95, 0.75, 0.55],
    0.8
  );

  const setSquare = buildSetSquare(isSoftware, rulerTex, disposables);
  setSquare.scale.setScalar(0.86);
  registerPart(
    setSquare,
    new THREE.Vector3(-1.46, -0.82, -0.18),
    [-0.28, 0.56, 0.42],
    new THREE.Vector3(-1.55, -0.85, -1.25),
    [-0.6, 0.85, 0.7],
    0.86
  );

  // Instanced faceted dust nodes (near & far spread so Bokeh depth-of-field reads naturally)
  const nodeCount = 54;
  const nodeGeo = new THREE.OctahedronGeometry(0.036, 1);
  const nodeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.62,
    clearcoat: 0.5,
  });
  const dust = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
  const dummy = new THREE.Object3D();
  const cWhite = new THREE.Color(0xffffff);
  const cOrange = new THREE.Color(0xf26419);
  const cIce = new THREE.Color(0x9bc4f0);

  for (let i = 0; i < nodeCount; i++) {
    const phi = Math.acos(1 - 2 * ((i + 0.5) / nodeCount));
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const rad = 2.05 + (i % 6) * 0.28;
    dummy.position.set(
      rad * Math.sin(phi) * Math.cos(theta),
      rad * Math.cos(phi) * 0.8 + 0.12,
      rad * Math.sin(phi) * Math.sin(theta)
    );
    dummy.rotation.set(i * 0.4, i * 0.7, 0);
    const sc = 0.7 + (i % 4) * 0.2;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    dust.setMatrixAt(i, dummy.matrix);
    dust.setColorAt(i, i % 4 === 0 ? cOrange : i % 3 === 0 ? cIce : cWhite);
  }
  dust.instanceMatrix.needsUpdate = true;
  if (dust.instanceColor) dust.instanceColor.needsUpdate = true;
  dust.computeBoundingSphere();
  sculpture.add(dust);
  disposables.geometries.push(nodeGeo);
  disposables.materials.push(nodeMat);

  // Real-time PCF soft shadow catcher plane + subtle AO contact disc beneath bottom hardcover book
  const shadowPlaneGeo = new THREE.PlaneGeometry(7.2, 7.2);
  if (!isSoftware) {
    const shadowCatchMat = new THREE.ShadowMaterial({ color: 0x020812, opacity: 0.48 });
    const shadowCatch = new THREE.Mesh(shadowPlaneGeo, shadowCatchMat);
    shadowCatch.rotation.x = -Math.PI / 2;
    shadowCatch.position.set(0, -1.62, 0);
    shadowCatch.receiveShadow = true;
    sculpture.add(shadowCatch);
    disposables.materials.push(shadowCatchMat);
  }

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 256;
  aoCanvas.height = 256;
  const sctx = aoCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(128, 128, 16, 128, 128, 120);
  grad.addColorStop(0, 'rgba(2, 8, 18, 0.58)');
  grad.addColorStop(0.55, 'rgba(2, 8, 18, 0.24)');
  grad.addColorStop(1, 'rgba(2, 8, 18, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const aoTex = new THREE.CanvasTexture(aoCanvas);
  const aoDiscGeo = new THREE.PlaneGeometry(4.4, 4.4);
  const aoDiscMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
  });
  const aoDisc = new THREE.Mesh(aoDiscGeo, aoDiscMat);
  aoDisc.rotation.x = -Math.PI / 2;
  aoDisc.position.set(0, -1.63, 0.08);
  sculpture.add(aoDisc);
  disposables.geometries.push(shadowPlaneGeo, aoDiscGeo);
  disposables.materials.push(aoDiscMat);
  disposables.textures.push(aoTex);

  // Subtle Photographic Bokeh Depth-of-Field pipeline (real GPUs only)
  let composer = null;
  let bokehPass = null;
  if (!isSoftware && !reducedMotion) {
    try {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(dpr);
      const renderPass = new RenderPass(scene, camera);
      bokehPass = new BokehPass(scene, camera, {
        focus: 8.4,
        aperture: 0.00022,
        maxblur: 0.0042,
      });
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bokehPass);
      composer.addPass(outputPass);
    } catch {
      composer = null;
      bokehPass = null;
    }
  }

  const renderScene = () => {
    if (composer) {
      if (bokehPass?.uniforms?.focus) {
        sculpture.getWorldPosition(_focusVec);
        bokehPass.uniforms.focus.value = camera.position.distanceTo(_focusVec);
      }
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  // Responsive framing: push sculpture up on mobile portrait, right on desktop landscape with breathing margin
  const applyLayout = () => {
    const width = stageEl.clientWidth || window.innerWidth;
    const height = stageEl.clientHeight || window.innerHeight;
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (composer) {
      composer.setSize(width, height);
    }

    if (width >= 768) {
      sculpture.position.set(width >= 1120 ? 1.86 : 1.48, -0.02, 0);
      sculpture.scale.setScalar(width >= 1120 ? 0.86 : 0.76);
      camera.position.set(0, 0.28, 8.65);
      scene.background = bgDesktopTex;
    } else {
      sculpture.position.set(0, 1.44, 0);
      sculpture.scale.setScalar(0.5);
      camera.position.set(0, 0.24, 9.5);
      scene.background = bgMobileTex;
    }
    camera.lookAt(0, 0.1, 0);
  };

  applyLayout();

  // State for assembly, scroll explosion, touch tilt, and pausing offscreen
  const assemblyStartTime = performance.now();
  const assemblyDurationMs = 1100;
  const state = {
    elapsed: 0,
    assembly: reducedMotion ? 1 : 0,
    scrollTarget: 0,
    scrollCurrent: 0,
    pointerTargetX: 0,
    pointerTargetY: 0,
    pointerCurrentX: 0,
    pointerCurrentY: 0,
    spinOffset: 0,
    isDragging: false,
    lastDragX: 0,
    isVisible: true,
    isTabActive: !document.hidden,
    destroyed: false,
    contextLost: false,
  };

  if (stageEl) {
    stageEl.setAttribute('data-scene-state', reducedMotion ? 'static' : 'assembling');
  }

  const updateScrollProgress = () => {
    const heroH = Math.max(stageEl.clientHeight || window.innerHeight, 1);
    const ratio = Math.min(Math.max(window.scrollY / (heroH * 0.92), 0), 1);
    state.scrollTarget = ratio;
  };
  updateScrollProgress();

  const onPointerMove = (e) => {
    const rect = stageEl.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    state.pointerTargetX = THREE.MathUtils.clamp(nx, -1, 1);
    state.pointerTargetY = THREE.MathUtils.clamp(ny, -1, 1);
    if (state.isDragging) {
      const dx = e.clientX - state.lastDragX;
      state.lastDragX = e.clientX;
      state.spinOffset += dx * 0.008;
    }
  };

  const onPointerDown = (e) => {
    if (e.target.closest('a, button, select, input, label')) return;
    state.isDragging = true;
    state.lastDragX = e.clientX;
  };

  const onPointerUp = () => {
    state.isDragging = false;
  };

  const onResize = () => {
    if (state.destroyed || state.contextLost) return;
    applyLayout();
    if (reducedMotion) renderScene();
  };

  const onContextLost = (e) => {
    e.preventDefault();
    state.contextLost = true;
    stopLoop();
    showFallback();
  };

  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  const heroEl = stageEl.closest('.hero') || stageEl;
  heroEl.addEventListener('pointermove', onPointerMove, { passive: true });
  heroEl.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });

  const easeOutBackSoft = (t) => {
    const c1 = 0.85;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  const updateTransforms = (dt, now) => {
    if (!reducedMotion && state.assembly < 1) {
      state.assembly = Math.min((now - assemblyStartTime) / assemblyDurationMs, 1);
      if (state.assembly >= 1 && stageEl) {
        stageEl.setAttribute('data-scene-state', 'idle');
      }
    }

    const dampK = reducedMotion ? 100 : 7.5;
    state.scrollCurrent = THREE.MathUtils.damp(state.scrollCurrent, state.scrollTarget, dampK, dt);
    state.pointerCurrentX = THREE.MathUtils.damp(state.pointerCurrentX, state.pointerTargetX, 5, dt);
    state.pointerCurrentY = THREE.MathUtils.damp(state.pointerCurrentY, state.pointerTargetY, 5, dt);

    const ex = state.scrollCurrent;

    sculpture.rotation.y =
      (reducedMotion ? -0.18 : -0.18 + state.elapsed * 0.19) +
      state.spinOffset +
      state.pointerCurrentX * 0.32 +
      ex * 0.55;
    sculpture.rotation.x = state.pointerCurrentY * 0.15 + ex * 0.18;

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const localStart = p.order * 0.42;
      const localSpan = 0.58;
      const rawT = reducedMotion
        ? 1
        : THREE.MathUtils.clamp((state.assembly - localStart) / localSpan, 0, 1);
      const eased = easeOutBackSoft(rawT);
      const inv = 1 - eased;

      const bob = reducedMotion ? 0 : Math.sin(state.elapsed * 1.15 + i * 0.85) * 0.04;

      _targetVec.copy(p.restPos);
      _targetVec.addScaledVector(p.explodeDir, inv * 0.72 + ex * 1.6);
      _targetVec.y += bob;
      p.obj.position.copy(_targetVec);

      const baseScale = p.obj === openBook || p.obj === setSquare ? 0.84 : 1;
      const scaleVal = reducedMotion
        ? baseScale
        : THREE.MathUtils.clamp(baseScale * (0.62 + 0.38 * eased), 0.25, baseScale * 1.05);
      _targetScale.setScalar(scaleVal);
      p.obj.scale.copy(_targetScale);

      p.obj.rotation.set(
        p.restRot[0] + p.explodeRot[0] * (inv * 0.55 + ex * 0.72),
        p.restRot[1] + p.explodeRot[1] * (inv * 0.55 + ex * 0.72),
        p.restRot[2] + p.explodeRot[2] * (inv * 0.55 + ex * 0.72)
      );
    }

    orbitalAnimators.forEach((orb) => {
      orb.electrons.forEach(({ eGroup, phase }) => {
        const ang = phase + state.elapsed * orb.speed;
        eGroup.position.set(Math.cos(ang) * orb.rx, Math.sin(ang) * orb.ry, 0);
      });
    });

    dust.rotation.y = -state.elapsed * 0.06;
    dust.rotation.x = ex * 0.22;
  };

  let frameId = 0;
  let lastTime = performance.now();

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || !gl.fenceSync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (state.destroyed || state.contextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const stopLoop = () => {
    window.cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
    frameId = 0;
  };

  const renderFrame = (now) => {
    if (state.destroyed || state.contextLost) return;
    if (!state.isVisible || !state.isTabActive) {
      frameId = 0;
      return;
    }

    const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.15);
    lastTime = now;
    if (!reducedMotion) state.elapsed += dt;

    updateTransforms(dt, now);
    renderScene();

    if (reducedMotion) {
      frameId = 0;
      return;
    }

    if (isSoftware) {
      afterDraw(() => renderFrame(performance.now()));
    } else {
      frameId = window.requestAnimationFrame(renderFrame);
    }
  };

  const startLoop = () => {
    if (state.destroyed || state.contextLost || frameId) return;
    if (!state.isVisible || !state.isTabActive) return;
    lastTime = performance.now();
    if (reducedMotion) {
      updateTransforms(0.016, lastTime);
      renderScene();
      return;
    }
    frameId = window.requestAnimationFrame(renderFrame);
  };

  const observer =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const visible = entries.some((entry) => entry.isIntersecting);
            state.isVisible = visible;
            if (visible) startLoop();
            else stopLoop();
          },
          { threshold: 0.02 }
        )
      : null;

  if (observer) observer.observe(heroEl);

  const onVisibilityChange = () => {
    state.isTabActive = !document.hidden;
    if (state.isTabActive && state.isVisible) startLoop();
    else stopLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Initial draw / start
  updateTransforms(0.016, assemblyStartTime);
  renderScene();
  if (!reducedMotion) {
    startLoop();
  }

  return {
    destroy: () => {
      state.destroyed = true;
      stopLoop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', updateScrollProgress);
      heroEl.removeEventListener('pointermove', onPointerMove);
      heroEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      if (composer) {
        try {
          composer.dispose();
        } catch {
          // Ignore older composer cleanup quirks
        }
      }
      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();
    },
  };
}
