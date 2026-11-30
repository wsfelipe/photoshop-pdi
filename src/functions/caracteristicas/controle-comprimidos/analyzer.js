import { annotateComponents, componentsFromMask, estimateConvexPerimeter, makeAnalysis, prepareThresholdMask } from '../analysisUtils';

function estimateScoreLine(component, sourceData, width) {
  const intensities = component.pixels.map((pixel) => {
    const offset = pixel * 4;
    return sourceData.data[offset] * 0.299
      + sourceData.data[offset + 1] * 0.587
      + sourceData.data[offset + 2] * 0.114;
  }).sort((left, right) => left - right);
  const median = intensities[Math.floor(intensities.length / 2)] ?? 0;
  const centerX = component.minX + component.width / 2;
  const centerY = component.minY + component.height / 2;
  const candidates = component.pixels.filter((pixel) => {
    const x = pixel % width + 0.5;
    const y = Math.floor(pixel / width) + 0.5;
    const normalizedX = (x - centerX) / Math.max(1, component.width / 2);
    const offset = pixel * 4;
    const intensity = sourceData.data[offset] * 0.299
      + sourceData.data[offset + 1] * 0.587
      + sourceData.data[offset + 2] * 0.114;
    return Math.abs(y - centerY) < component.height * 0.25
      && Math.abs(normalizedX) < 0.92
      && Math.abs(intensity - median) >= 18;
  });
  if (candidates.length < 20) return null;

  const meanX = candidates.reduce((sum, pixel) => sum + (pixel % width + 0.5), 0) / candidates.length;
  const meanY = candidates.reduce((sum, pixel) => sum + (Math.floor(pixel / width) + 0.5), 0) / candidates.length;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const pixel of candidates) {
    const dx = pixel % width + 0.5 - meanX;
    const dy = Math.floor(pixel / width) + 0.5 - meanY;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  xx /= candidates.length;
  yy /= candidates.length;
  xy /= candidates.length;
  const spread = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy);
  const majorVariance = (xx + yy + spread) / 2;
  const minorVariance = Math.max(0.01, (xx + yy - spread) / 2);
  const elongation = Math.sqrt(majorVariance / minorVariance);
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);

  // A score is a long, near-horizontal line around the center, even when tilted.
  if (elongation < 3 || Math.abs(Math.cos(angle)) < 0.7) return null;
  return {
    centerX: meanX,
    centerY: meanY,
    directionX: Math.cos(angle),
    directionY: Math.sin(angle),
    halfWidth: Math.max(5, component.height * 0.07),
  };
}

function isStraightScoreRegion(region, component, scoreLine, width) {
  if (region.length < 4) return false;
  const meanX = region.reduce((sum, pixel) => sum + (pixel % width + 0.5), 0) / region.length;
  const meanY = region.reduce((sum, pixel) => sum + (Math.floor(pixel / width) + 0.5), 0) / region.length;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (const pixel of region) {
    const dx = pixel % width + 0.5 - meanX;
    const dy = Math.floor(pixel / width) + 0.5 - meanY;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  xx /= region.length;
  yy /= region.length;
  xy /= region.length;
  const spread = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy);
  const majorVariance = (xx + yy + spread) / 2;
  const minorVariance = Math.max(0.01, (xx + yy - spread) / 2);
  const elongation = Math.sqrt(majorVariance / minorVariance);
  if (elongation < 3) return false;

  const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
  const directionX = Math.cos(angle);
  const directionY = Math.sin(angle);
  const expected = scoreLine ?? {
    centerX: component.minX + component.width / 2,
    centerY: component.minY + component.height / 2,
    directionX: 1,
    directionY: 0,
  };
  const alignment = Math.abs(directionX * expected.directionX + directionY * expected.directionY);
  const distance = Math.abs((meanX - expected.centerX) * expected.directionY
    - (meanY - expected.centerY) * expected.directionX);

  return alignment >= 0.87 && distance <= component.height * 0.14;
}

function findSurfaceDefectPixels(component, sourceData, width, height) {
  const radiusX = Math.max(1, component.width / 2);
  const radiusY = Math.max(1, component.height / 2);
  const centerX = component.minX + radiusX;
  const centerY = component.minY + radiusY;
  const scoreLine = estimateScoreLine(component, sourceData, width);
  const upperFacePixels = component.pixels.filter((pixel) => {
    const x = pixel % width + 0.5;
    const y = Math.floor(pixel / width) + 0.5;
    const normalizedRadius = Math.hypot((x - centerX) / radiusX, (y - centerY) / radiusY);
    const lineDistance = scoreLine
      ? Math.abs((x - scoreLine.centerX) * scoreLine.directionY
        - (y - scoreLine.centerY) * scoreLine.directionX)
      : Math.abs(y - centerY);

    // Ignore the outer rim and an oriented exclusion band around the score.
    return normalizedRadius < 0.84
      && y < centerY - component.height * 0.04
      && lineDistance > (scoreLine?.halfWidth ?? component.height * 0.12);
  });
  if (!upperFacePixels.length) return [];

  const intensities = upperFacePixels.map((pixel) => {
    const offset = pixel * 4;
    return Math.round(
      sourceData.data[offset] * 0.299
      + sourceData.data[offset + 1] * 0.587
      + sourceData.data[offset + 2] * 0.114,
    );
  }).sort((left, right) => left - right);
  const median = intensities[Math.floor(intensities.length / 2)] ?? 0;
  const intensityDeviationThreshold = 22;
  const tabletPixels = new Set(upperFacePixels);
  const unusualPixels = new Set();

  for (const pixel of upperFacePixels) {
    const offset = pixel * 4;
    const intensity = sourceData.data[offset] * 0.299
      + sourceData.data[offset + 1] * 0.587
      + sourceData.data[offset + 2] * 0.114;
    if (Math.abs(intensity - median) >= intensityDeviationThreshold) unusualPixels.add(pixel);
  }

  const visited = new Set();
  const defectPixels = [];
  const minimumDefectArea = Math.max(4, Math.round(component.area * 0.0002));
  const maximumDefectArea = Math.max(minimumDefectArea, Math.round(component.area * 0.03));

  for (const start of unusualPixels) {
    if (visited.has(start)) continue;
    const queue = [start];
    const region = [];
    visited.add(start);

    for (let head = 0; head < queue.length; head += 1) {
      const pixel = queue[head];
      region.push(pixel);
      const x = pixel % width;
      const y = Math.floor(pixel / width);

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nextX = x + dx;
          const nextY = y + dy;
          if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
          const next = nextY * width + nextX;
          if (tabletPixels.has(next) && unusualPixels.has(next) && !visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        }
      }
    }

    // The score line and outer rim were excluded from upperFacePixels above,
    // but its edge highlights can leak into the candidate mask. Ignore
    // straight, elongated regions aligned with the expected score line.
    if (region.length < minimumDefectArea || region.length > maximumDefectArea) continue;
    if (isStraightScoreRegion(region, component, scoreLine, width)) continue;
    defectPixels.push(...region);
  }

  return defectPixels;
}

export function analyzeTablets(image) {
  const { sourceCanvas, width, height, mask } = prepareThresholdMask(image, { close: true });
  // Tablet score lines are narrow. A larger vertical fill can bridge a real
  // chip or crack at the edge and make a broken tablet look intact.
  const maximumGrooveWidth = Math.max(2, Math.round(Math.min(width, height) * 0.008));

  for (let x = 0; x < width; x += 1) {
    let previousForeground = -1;

    for (let y = 0; y < height; y += 1) {
      const pixel = y * width + x;
      if (!mask[pixel]) {
        continue;
      }

      const gap = y - previousForeground - 1;
      if (previousForeground >= 0 && gap > 0 && gap <= maximumGrooveWidth) {
        for (let fillY = previousForeground + 1; fillY < y; fillY += 1) {
          mask[fillY * width + x] = 1;
        }
      }

      previousForeground = y;
    }
  }

  const components = componentsFromMask(mask, width, height, width * height * 0.001);
  const sourceData = sourceCanvas.getContext('2d').getImageData(0, 0, width, height);
  const sortedAreas = components.map((component) => component.area).sort((left, right) => left - right);
  const irregularComponents = new Set();
  const middle = Math.floor(sortedAreas.length / 2);
  const typicalArea = sortedAreas.length
    ? sortedAreas.length % 2
      ? sortedAreas[middle]
      : (sortedAreas[middle - 1] + sortedAreas[middle]) / 2
    : 0;
  const rows = components.map((component) => {
    const perimeter = estimateConvexPerimeter(component, width);
    // Measure how far detected boundary pixels fall inside the ideal ellipse
    // described by the component bounds. This preserves the visible chip that
    // a convex-hull perimeter would smooth over.
    const componentPixels = new Set(component.pixels);
    const radiusX = Math.max(1, component.width / 2);
    const radiusY = Math.max(1, component.height / 2);
    const centerX = component.minX + radiusX;
    const centerY = component.minY + radiusY;
    let boundaryDeviation = 0;
    let boundaryCount = 0;

    for (const pixel of component.pixels) {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      const boundary = x === 0 || !componentPixels.has(pixel - 1)
        || x === width - 1 || !componentPixels.has(pixel + 1)
        || y === 0 || !componentPixels.has(pixel - width)
        || y === height - 1 || !componentPixels.has(pixel + width);

      if (boundary) {
        const normalizedRadius = Math.hypot(
          (x + 0.5 - centerX) / radiusX,
          (y + 0.5 - centerY) / radiusY,
        );
        boundaryDeviation += Math.abs(normalizedRadius - 1);
        boundaryCount += 1;
      }
    }

    const meanBoundaryDeviation = boundaryCount ? boundaryDeviation / boundaryCount : 1;
    const score = Math.max(0, 1 - Math.max(0, meanBoundaryDeviation - 0.025) * 4);
    const circularity = Math.round(score * 1000) / 1000;
    const relativeArea = typicalArea ? component.area / typicalArea : 1;
    const defectPixels = findSurfaceDefectPixels(component, sourceData, width, height);
    const hasSurfaceDefect = defectPixels.length > 0;
    const condition = circularity >= 1
      && component.aspectRatio <= 1.1
      && relativeArea >= 0.75
      && relativeArea <= 1.25
      && !hasSurfaceDefect
      ? 'Regular'
      : 'Irregular';
    if (condition === 'Irregular') irregularComponents.add(component);

    return [
      `Comprimido ${component.id}`,
      `${component.area} px²`,
      `${Math.round(perimeter)} px`,
      circularity.toFixed(3),
      condition,
    ];
  });

  return makeAnalysis(
    `${components.length} comprimido(s) identificado(s). A forma, a área e a superfície são comparadas com o padrão da maioria; contornos, tamanhos ou proporções fora do padrão e cavidades internas são marcados como irregulares.`,
    ['Objeto', 'Área', 'Perímetro', 'Circularidade', 'Avaliação'],
    rows,
    annotateComponents(
      sourceCanvas,
      components,
      (component) => `C${component.id}`,
      { strokeStyleFor: (component) => (irregularComponents.has(component) ? '#ff0000' : '#00e5ff') },
    ),
  );
}

