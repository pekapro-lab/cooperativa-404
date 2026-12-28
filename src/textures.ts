import * as THREE from 'three';

export function createPlazaFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base midnight wet stone
  ctx.fillStyle = '#0a1026';
  ctx.fillRect(0, 0, size, size);

  // Subtle cobblestone tiles
  const tile = 64;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const shade = 14 + ((x * 7 + y * 13) % 12);
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 28})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

      // Wet highlight corner
      ctx.fillStyle = 'rgba(110, 175, 255, 0.045)';
      ctx.fillRect(x + 4, y + 4, tile - 16, 4);
    }
  }

  // Glowing neon grid lines along major seams
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  ctx.strokeStyle = 'rgba(255, 43, 214, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(6, 11, 28, 0.92)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer neon border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Inner subtle border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

  // Title text
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 16;
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 74);

  // Subtitle text
  ctx.shadowBlur = 8;
  ctx.fillStyle = accentHex;
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 130);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEnvelopeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 180;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#eef7ff';
  ctx.fillRect(0, 0, 256, 180);

  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 170);

  // Flap lines
  ctx.strokeStyle = '#ff2bd6';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(10, 14);
  ctx.lineTo(128, 102);
  ctx.lineTo(246, 14);
  ctx.stroke();

  // Wax seal
  ctx.fillStyle = '#ff2bd6';
  ctx.beginPath();
  ctx.arc(128, 98, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('404', 128, 99);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
