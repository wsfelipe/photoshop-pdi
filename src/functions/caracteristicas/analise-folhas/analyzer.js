import { componentsFromMask, drawMaskOverlay, fillMaskHoles, makeAnalysis, toCanvas } from '../analysisUtils';
import { fechamento } from '../../morfologia/fechamento/fechamento';

function isRustColor(red, green, blue, edge = false) {
  // Neutral and nearly neutral shadows have little chroma; do not count them
  // as disease even when lighting makes red slightly stronger than green.
  const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);
  const redGreenDifference = red - green;
  const greenBlueDifference = green - blue;

  const yellowOrOrange = saturation >= (edge ? 88 : 36)
    && red > 65
    && redGreenDifference >= (edge ? 38 : 14)
    && greenBlueDifference >= (edge ? 20 : 8);
  const brown = red > 35
    && saturation >= (edge ? 32 : 20)
    && redGreenDifference >= (edge ? 22 : 14)
    && red - blue >= (edge ? 35 : 22);
  return yellowOrOrange || brown;
}

function makeLeafCoreMask(mask, width, height, edgeBandWidth) {
  const depth = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  let head = 0;
  let tail = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      if (!mask[pixel]) continue;

      const isBoundary = x === 0 || x === width - 1 || y === 0 || y === height - 1
        || !mask[pixel - 1] || !mask[pixel + 1]
        || !mask[pixel - width] || !mask[pixel + width];
      if (isBoundary) {
        depth[pixel] = 1;
        queue[tail] = pixel;
        tail += 1;
      }
    }
  }

  while (head < tail) {
    const pixel = queue[head];
    head += 1;
    if (depth[pixel] >= edgeBandWidth) continue;

    const neighbors = [pixel - 1, pixel + 1, pixel - width, pixel + width];
    for (const neighbor of neighbors) {
      if (mask[neighbor] && !depth[neighbor]) {
        depth[neighbor] = depth[pixel] + 1;
        queue[tail] = neighbor;
        tail += 1;
      }
    }
  }

  const core = new Uint8Array(mask.length);
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    core[pixel] = mask[pixel] && depth[pixel] >= edgeBandWidth ? 1 : 0;
  }
  return core;
}

export function analyzeLeaf(image) {
  const sourceCanvas = toCanvas(image);
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const sourceData = sourceCanvas.getContext('2d').getImageData(0, 0, width, height);
  const leafCanvas = document.createElement('canvas');
  leafCanvas.width = width;
  leafCanvas.height = height;
  const leafContext = leafCanvas.getContext('2d');
  const leafData = leafContext.createImageData(width, height);
  const originalLeafMask = new Uint8Array(width * height);

  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4;
    const red = sourceData.data[offset];
    const green = sourceData.data[offset + 1];
    const blue = sourceData.data[offset + 2];
    const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);
    const isLeaf = sourceData.data[offset + 3] > 16
      && Math.max(red, green, blue) > 45
      && saturation >= 36;
    originalLeafMask[pixel] = isLeaf ? 1 : 0;
    const value = isLeaf ? 255 : 0;
    leafData.data[offset] = value;
    leafData.data[offset + 1] = value;
    leafData.data[offset + 2] = value;
    leafData.data[offset + 3] = 255;
  }

  leafContext.putImageData(leafData, 0, 0);
  const closedCanvas = fechamento(leafCanvas, 3, 8);
  const closedData = closedCanvas.getContext('2d').getImageData(0, 0, width, height);
  const leafMask = new Uint8Array(width * height);

  for (let pixel = 0; pixel < leafMask.length; pixel += 1) {
    leafMask[pixel] = closedData.data[pixel * 4] > 128 ? 1 : 0;
  }

  const filledMask = fillMaskHoles(leafMask, width, height);
  const leafComponents = componentsFromMask(filledMask, width, height, 1);

  if (!leafComponents.length) {
    throw new Error('Não foi possível segmentar a folha. Use uma imagem com contraste entre a folha e o fundo.');
  }

  const leaf = leafComponents.reduce((largest, current) => (
    current.area > largest.area ? current : largest
  ));
  const rustCandidates = new Uint8Array(width * height);
  const strongRustCandidates = new Uint8Array(width * height);
  const edgeBandWidth = Math.min(14, Math.max(5, Math.round(Math.min(width, height) * 0.012)));
  const leafCoreMask = makeLeafCoreMask(originalLeafMask, width, height, edgeBandWidth);

  for (const pixel of leaf.pixels) {
    const offset = pixel * 4;

    if (isRustColor(
      sourceData.data[offset],
      sourceData.data[offset + 1],
      sourceData.data[offset + 2],
    )) {
      rustCandidates[pixel] = 1;
    }
    if (isRustColor(
      sourceData.data[offset],
      sourceData.data[offset + 1],
      sourceData.data[offset + 2],
      true,
    )) {
      strongRustCandidates[pixel] = 1;
    }
  }

  const rustMask = new Uint8Array(width * height);
  for (const pixel of leaf.pixels) {
    if (!rustCandidates[pixel]) continue;
    // Apply the stricter shadow filter across a narrow band, since the soft
    // cast shadow can extend several pixels inside the color segmentation.
    if (leafCoreMask[pixel] || strongRustCandidates[pixel]) rustMask[pixel] = 1;
  }

  let rustArea = 0;

  for (const affected of rustMask) {
    rustArea += affected;
  }

  const percentage = (rustArea / leaf.area) * 100;
  const classification = percentage <= 4
    ? 'Saudável'
    : percentage <= 30
      ? 'Merece observação'
      : 'Doente';
  const imageCanvas = drawMaskOverlay(sourceCanvas, width, height, rustMask);

  return makeAnalysis(
    `Área da folha: ${leaf.area} px². Área afetada estimada: ${rustArea} px² (${percentage.toFixed(2)}%). Classificação: ${classification}.`,
    ['Área da folha', 'Área com ferrugem', 'Superfície afetada', 'Classificação'],
    [[
      `${leaf.area} px²`,
      `${rustArea} px²`,
      `${percentage.toFixed(2)}%`,
      classification,
    ]],
    imageCanvas,
  );
}

