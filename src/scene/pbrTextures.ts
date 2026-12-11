import * as THREE from 'three';

function createCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

/**
 * Generates an anisotropic brushed-metal bump/roughness texture for copper, gold, and steel.
 */
export function makeBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 112 + Math.floor(Math.sin(y * 0.7) * 14 + (Math.random() - 0.5) * 24);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Generates a woven Rogers/FR4 fiberglass + RF micro-via grid PCB bump map.
 */
export function makePcbWeaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6c6c6c';
  ctx.fillRect(0, 0, size, size);

  const step = 8;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const alt = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = alt ? '#8d8d8d' : '#5f5f5f';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  ctx.strokeStyle = 'rgba(180,225,245,0.2)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  return tex;
}

/**
 * Generates a high-resolution lithographic sapphire-silicon wafer & CPW bus texture.
 */
export function makeSiliconDieTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#07111c';
  ctx.fillRect(0, 0, size, size);

  // Fine reticle lithography grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Sub-die lithographic gold alignment crosshairs & CPW shielding rails
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = 64; i < size; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(94, 234, 212, 0.12)';
  for (let y = 32; y < size; y += 64) {
    for (let x = 32; x < size; x += 64) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}
