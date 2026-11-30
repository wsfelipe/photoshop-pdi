import { abertura } from '../morfologia/abertura/abertura';
import { fechamento } from '../morfologia/fechamento/fechamento';
import { grayscale } from '../filtros/grayscale/grayscale';
import { threshold } from '../filtros/threshold/threshold';

export const makeAnalysis = (summary, columns, rows, imageCanvas) => ({
  summary,
  columns,
  rows,
  imageCanvas,
});

export function toCanvas(image) {
  if (image instanceof HTMLCanvasElement) {
    return image;
  }

  const canvas = document.createElement('canvas');

  if (image instanceof ImageData) {
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas;
  }

  if (image instanceof HTMLImageElement) {
    canvas.width = image.naturalWidth || image.width;
    canvas.height = image.naturalHeight || image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas;
  }

  throw new Error('Tipo de imagem inválido. Use Canvas, ImageData ou HTMLImageElement.');
}

function findOtsuThreshold(imageData) {
  const histogram = new Uint32Array(256);
  const totalPixels = imageData.width * imageData.height;
  let pixelCount = 0;
  let totalIntensity = 0;

  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    const offset = pixel * 4;
    if (imageData.data[offset + 3] <= 16) {
      continue;
    }

    const intensity = imageData.data[offset];
    histogram[intensity] += 1;
    totalIntensity += intensity;
    pixelCount += 1;
  }

  let backgroundWeight = 0;
  let backgroundIntensity = 0;
  let bestVariance = -1;
  let bestThreshold = 128;

  for (let value = 0; value < histogram.length; value += 1) {
    backgroundWeight += histogram[value];
    backgroundIntensity += value * histogram[value];

    const foregroundWeight = pixelCount - backgroundWeight;
    if (!backgroundWeight || !foregroundWeight) {
      continue;
    }

    const backgroundMean = backgroundIntensity / backgroundWeight;
    const foregroundMean = (totalIntensity - backgroundIntensity) / foregroundWeight;
    const variance = backgroundWeight * foregroundWeight
      * (backgroundMean - foregroundMean) ** 2;

    if (variance > bestVariance) {
      bestVariance = variance;
      bestThreshold = value;
    }
  }

  const percentileTarget = pixelCount * 0.75;
  let percentileCount = 0;
  let upperQuartile = bestThreshold;

  for (let value = 0; value < histogram.length; value += 1) {
    percentileCount += histogram[value];
    if (percentileCount >= percentileTarget) {
      upperQuartile = value;
      break;
    }
  }

  return Math.round(bestThreshold + (upperQuartile - bestThreshold) * 0.2);
}

function borderForegroundRatio(mask, width, height) {
  let foreground = 0;
  let total = 0;

  for (let x = 0; x < width; x += 1) {
    foreground += mask[x] + mask[(height - 1) * width + x];
    total += 2;
  }
  for (let y = 1; y < height - 1; y += 1) {
    foreground += mask[y * width] + mask[y * width + width - 1];
    total += 2;
  }

  return total ? foreground / total : 0;
}

export function prepareThresholdMask(image, { close = false } = {}) {
  const sourceCanvas = toCanvas(image);
  const grayCanvas = grayscale(sourceCanvas);
  const grayData = grayCanvas.getContext('2d').getImageData(
    0,
    0,
    grayCanvas.width,
    grayCanvas.height,
  );
  const thresholdValue = findOtsuThreshold(grayData);
  const darkCanvas = threshold(grayCanvas, thresholdValue);
  const darkData = darkCanvas.getContext('2d').getImageData(
    0,
    0,
    darkCanvas.width,
    darkCanvas.height,
  );
  const darkMask = new Uint8Array(darkCanvas.width * darkCanvas.height);

  for (let pixel = 0; pixel < darkMask.length; pixel += 1) {
    darkMask[pixel] = darkData.data[pixel * 4] === 0 ? 1 : 0;
  }

  const darkBorderRatio = borderForegroundRatio(darkMask, darkCanvas.width, darkCanvas.height);
  const useDarkForeground = darkBorderRatio < 0.5;
  let binaryCanvas = darkCanvas;

  if (useDarkForeground) {
    const context = binaryCanvas.getContext('2d');
    const imageData = context.getImageData(0, 0, binaryCanvas.width, binaryCanvas.height);

    for (let offset = 0; offset < imageData.data.length; offset += 4) {
      const value = imageData.data[offset] === 0 ? 255 : 0;
      imageData.data[offset] = value;
      imageData.data[offset + 1] = value;
      imageData.data[offset + 2] = value;
    }

    context.putImageData(imageData, 0, 0);
  }

  if (close) {
    binaryCanvas = fechamento(binaryCanvas, 3, 8);
    binaryCanvas = abertura(binaryCanvas, 3, 8);
  }

  const imageData = binaryCanvas
    .getContext('2d')
    .getImageData(0, 0, binaryCanvas.width, binaryCanvas.height);
  const mask = new Uint8Array(binaryCanvas.width * binaryCanvas.height);

  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    const offset = pixel * 4;
    mask[pixel] = imageData.data[offset + 3] > 16 && imageData.data[offset] > 128 ? 1 : 0;
  }

  return {
    sourceCanvas,
    width: binaryCanvas.width,
    height: binaryCanvas.height,
    mask,
    thresholdValue,
    useDarkForeground,
  };
}

export function componentsFromMask(mask, width, height, minimumArea = 1, connectivity = 8) {
  const visited = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  const components = [];
  const neighbors8 = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0],              [1, 0],
    [-1, 1],  [0, 1],     [1, 1],
  ];
  const neighbors4 = [[0, -1], [-1, 0], [1, 0], [0, 1]];
  const neighbors = connectivity === 4 ? neighbors4 : neighbors8;

  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || visited[start]) {
      continue;
    }

    let head = 0;
    let tail = 0;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    let sumX = 0;
    let sumY = 0;
    let perimeter = 0;
    const pixels = [];

    queue[tail] = start;
    tail += 1;
    visited[start] = 1;

    while (head < tail) {
      const pixel = queue[head];
      head += 1;
      pixels.push(pixel);

      const x = pixel % width;
      const y = Math.floor(pixel / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      sumX += x;
      sumY += y;

      if (x === 0 || !mask[pixel - 1]) perimeter += 1;
      if (x === width - 1 || !mask[pixel + 1]) perimeter += 1;
      if (y === 0 || !mask[pixel - width]) perimeter += 1;
      if (y === height - 1 || !mask[pixel + width]) perimeter += 1;

      for (const [dx, dy] of neighbors) {
        const nextX = x + dx;
        const nextY = y + dy;

        if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) {
          continue;
        }

        const next = nextY * width + nextX;

        if (mask[next] && !visited[next]) {
          visited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
    }

    if (pixels.length < minimumArea) {
      continue;
    }

    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;

    components.push({
      id: components.length + 1,
      pixels,
      area: pixels.length,
      perimeter,
      minX,
      minY,
      maxX,
      maxY,
      width: boxWidth,
      height: boxHeight,
      centerX: sumX / pixels.length,
      centerY: sumY / pixels.length,
      aspectRatio: Math.max(boxWidth, boxHeight) / Math.max(1, Math.min(boxWidth, boxHeight)),
      fillRatio: pixels.length / (boxWidth * boxHeight),
      circularity: perimeter ? (4 * Math.PI * pixels.length) / (perimeter * perimeter) : 0,
    });
  }

  return components;
}

export function estimateConvexPerimeter(component, width) {
  const rowMin = new Int32Array(component.height).fill(component.width);
  const rowMax = new Int32Array(component.height).fill(-1);
  const columnMin = new Int32Array(component.width).fill(component.height);
  const columnMax = new Int32Array(component.width).fill(-1);

  for (const pixel of component.pixels) {
    const x = pixel % width - component.minX;
    const y = Math.floor(pixel / width) - component.minY;
    rowMin[y] = Math.min(rowMin[y], x);
    rowMax[y] = Math.max(rowMax[y], x);
    columnMin[x] = Math.min(columnMin[x], y);
    columnMax[x] = Math.max(columnMax[x], y);
  }

  const pointIds = new Set();
  const points = [];
  const addPoint = (x, y) => {
    const id = y * component.width + x;
    if (!pointIds.has(id)) {
      pointIds.add(id);
      points.push({ x, y });
    }
  };

  for (let y = 0; y < component.height; y += 1) {
    if (rowMax[y] >= 0) {
      addPoint(rowMin[y], y);
      addPoint(rowMax[y], y);
    }
  }
  for (let x = 0; x < component.width; x += 1) {
    if (columnMax[x] >= 0) {
      addPoint(x, columnMin[x]);
      addPoint(x, columnMax[x]);
    }
  }

  points.sort((left, right) => left.x - right.x || left.y - right.y);
  const cross = (origin, left, right) => (
    (left.x - origin.x) * (right.y - origin.y)
    - (left.y - origin.y) * (right.x - origin.x)
  );
  const lower = [];
  const upper = [];

  for (const point of points) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }

  for (let index = points.length - 1; index >= 0; index -= 1) {
    const point = points[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }

  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  let perimeter = 0;

  for (let index = 0; index < hull.length; index += 1) {
    const current = hull[index];
    const next = hull[(index + 1) % hull.length];
    perimeter += Math.hypot(next.x - current.x, next.y - current.y);
  }

  return perimeter;
}

export function holesInComponent(mask, width, component) {
  const boxWidth = component.width;
  const boxHeight = component.height;
  const solid = new Uint8Array(boxWidth * boxHeight);
  const outside = new Uint8Array(solid.length);
  const queue = new Int32Array(solid.length);

  for (const pixel of component.pixels) {
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    solid[(y - component.minY) * boxWidth + x - component.minX] = 1;
  }

  let head = 0;
  let tail = 0;

  const addOutside = (local) => {
    if (!solid[local] && !outside[local]) {
      outside[local] = 1;
      queue[tail] = local;
      tail += 1;
    }
  };

  for (let x = 0; x < boxWidth; x += 1) {
    addOutside(x);
    addOutside((boxHeight - 1) * boxWidth + x);
  }
  for (let y = 0; y < boxHeight; y += 1) {
    addOutside(y * boxWidth);
    addOutside(y * boxWidth + boxWidth - 1);
  }

  while (head < tail) {
    const local = queue[head];
    head += 1;
    const x = local % boxWidth;
    const y = Math.floor(local / boxWidth);
    const adjacent = [
      x > 0 ? local - 1 : -1,
      x < boxWidth - 1 ? local + 1 : -1,
      y > 0 ? local - boxWidth : -1,
      y < boxHeight - 1 ? local + boxWidth : -1,
    ];

    for (const next of adjacent) {
      if (next >= 0 && !solid[next] && !outside[next]) {
        outside[next] = 1;
        queue[tail] = next;
        tail += 1;
      }
    }
  }

  const holes = [];
  const holeVisited = new Uint8Array(solid.length);

  for (let start = 0; start < solid.length; start += 1) {
    if (solid[start] || outside[start] || holeVisited[start]) {
      continue;
    }

    head = 0;
    tail = 0;
    let perimeter = 0;
    let minX = boxWidth;
    let minY = boxHeight;
    let maxX = -1;
    let maxY = -1;
    queue[tail] = start;
    tail += 1;
    holeVisited[start] = 1;
    const pixels = [];

    while (head < tail) {
      const local = queue[head];
      head += 1;
      const x = local % boxWidth;
      const y = Math.floor(local / boxWidth);
      const globalX = x + component.minX;
      const globalY = y + component.minY;
      pixels.push(globalY * width + globalX);
      minX = Math.min(minX, globalX);
      minY = Math.min(minY, globalY);
      maxX = Math.max(maxX, globalX);
      maxY = Math.max(maxY, globalY);
      const adjacent = [
        x > 0 ? local - 1 : -1,
        x < boxWidth - 1 ? local + 1 : -1,
        y > 0 ? local - boxWidth : -1,
        y < boxHeight - 1 ? local + boxWidth : -1,
      ];

      for (const next of adjacent) {
        if (next < 0 || solid[next]) {
          perimeter += 1;
        } else if (!outside[next] && !holeVisited[next]) {
          holeVisited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
    }

    holes.push({
      area: tail,
      perimeter,
      pixels,
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    });
  }

  return holes.sort((left, right) => right.area - left.area);
}

export function annotateComponents(
  source,
  components,
  labelFor = (component) => `${component.id}`,
  {
    showContours = false,
    strokeStyleFor = () => '#00e5ff',
    avoidLabelOverlaps = false,
    orientedBoxes = false,
    boxPadding = 0,
  } = {},
) {
  const canvas = toCanvas(source);
  const output = document.createElement('canvas');
  output.width = canvas.width;
  output.height = canvas.height;
  const context = output.getContext('2d');
  context.drawImage(canvas, 0, 0);
  context.lineWidth = Math.max(1, Math.round(Math.min(canvas.width, canvas.height) / 300));
  context.strokeStyle = '#00e5ff';
  context.fillStyle = '#ffea00';
  const fontSize = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) / 35));
  context.font = `bold ${fontSize}px sans-serif`;

  if (showContours) {
    const overlay = context.getImageData(0, 0, canvas.width, canvas.height);
    for (const component of components) {
      const pixels = new Set(component.pixels);
      for (const pixel of component.pixels) {
        const x = pixel % canvas.width;
        const y = Math.floor(pixel / canvas.width);
        const isBoundary = x === 0 || !pixels.has(pixel - 1)
          || x === canvas.width - 1 || !pixels.has(pixel + 1)
          || y === 0 || !pixels.has(pixel - canvas.width)
          || y === canvas.height - 1 || !pixels.has(pixel + canvas.width);

        if (isBoundary) {
          const offset = pixel * 4;
          overlay.data[offset] = 255;
          overlay.data[offset + 1] = 0;
          overlay.data[offset + 2] = 0;
          overlay.data[offset + 3] = 255;
        }
      }
    }

    context.putImageData(overlay, 0, 0);
  }

  const placedLabels = [];
  for (const component of components) {
    context.strokeStyle = strokeStyleFor(component);
    if (showContours || component.isEnclosingFrame) {
      const pixels = new Set(component.pixels ?? []);
      context.fillStyle = strokeStyleFor(component);
      for (const pixel of pixels) {
        const x = pixel % canvas.width;
        const y = Math.floor(pixel / canvas.width);
        const isBoundary = x === 0 || !pixels.has(pixel - 1)
          || x === canvas.width - 1 || !pixels.has(pixel + 1)
          || y === 0 || !pixels.has(pixel - canvas.width)
          || y === canvas.height - 1 || !pixels.has(pixel + canvas.width);
        if (isBoundary) context.fillRect(x, y, 1, 1);
      }
    } else {
      if (orientedBoxes && component.pixels?.length) {
        let meanX = 0;
        let meanY = 0;
        for (const pixel of component.pixels) {
          meanX += pixel % canvas.width + 0.5;
          meanY += Math.floor(pixel / canvas.width) + 0.5;
        }
        meanX /= component.pixels.length;
        meanY /= component.pixels.length;

        let varianceX = 0;
        let varianceY = 0;
        let covariance = 0;
        for (const pixel of component.pixels) {
          const dx = pixel % canvas.width + 0.5 - meanX;
          const dy = Math.floor(pixel / canvas.width) + 0.5 - meanY;
          varianceX += dx * dx;
          varianceY += dy * dy;
          covariance += dx * dy;
        }
        varianceX /= component.pixels.length;
        varianceY /= component.pixels.length;
        covariance /= component.pixels.length;
        const angle = 0.5 * Math.atan2(2 * covariance, varianceX - varianceY);
        const axisX = { x: Math.cos(angle), y: Math.sin(angle) };
        const axisY = { x: -axisX.y, y: axisX.x };
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (const pixel of component.pixels) {
          const x = pixel % canvas.width + 0.5 - meanX;
          const y = Math.floor(pixel / canvas.width) + 0.5 - meanY;
          const projectedX = x * axisX.x + y * axisX.y;
          const projectedY = x * axisY.x + y * axisY.y;
          minX = Math.min(minX, projectedX);
          maxX = Math.max(maxX, projectedX);
          minY = Math.min(minY, projectedY);
          maxY = Math.max(maxY, projectedY);
        }

        minX -= boxPadding;
        maxX += boxPadding;
        minY -= boxPadding;
        maxY += boxPadding;
        const corners = [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
          [minX, maxY],
        ].map(([x, y]) => ({
          x: meanX + x * axisX.x + y * axisY.x,
          y: meanY + x * axisX.y + y * axisY.y,
        }));

        context.beginPath();
        context.moveTo(corners[0].x, corners[0].y);
        for (let index = 1; index < corners.length; index += 1) {
          context.lineTo(corners[index].x, corners[index].y);
        }
        context.closePath();
        context.stroke();
      } else {
        context.strokeRect(
          component.minX - boxPadding,
          component.minY - boxPadding,
          component.width + boxPadding * 2,
          component.height + boxPadding * 2,
        );
      }
    }
    const label = String(labelFor(component));
    const labelWidth = context.measureText(label).width;
    const candidates = avoidLabelOverlaps
      ? [
        { x: component.maxX - labelWidth, baseline: component.minY - 4 },
        { x: component.minX, baseline: component.minY - 4 },
        { x: component.maxX - labelWidth, baseline: component.minY + fontSize + 4 },
        { x: component.minX, baseline: component.minY + fontSize + 4 },
        { x: component.maxX - labelWidth, baseline: component.maxY + fontSize },
        { x: component.minX, baseline: component.maxY + fontSize },
      ]
      : [{ x: component.minX, baseline: Math.max(14, component.minY - 4) }];
    let labelPosition = candidates[0];

    for (const candidate of candidates) {
      const x = Math.max(0, Math.min(canvas.width - labelWidth, candidate.x));
      const baseline = Math.max(fontSize, Math.min(canvas.height - 2, candidate.baseline));
      const bounds = {
        left: x,
        top: baseline - fontSize - 2,
        right: x + labelWidth,
        bottom: baseline + 2,
      };
      const overlaps = placedLabels.some((placed) => (
        bounds.left < placed.right
        && bounds.right > placed.left
        && bounds.top < placed.bottom
        && bounds.bottom > placed.top
      ));
      labelPosition = { x, baseline, bounds };
      if (!overlaps) {
        break;
      }
    }

    placedLabels.push(labelPosition.bounds);
    context.lineWidth = Math.max(2, fontSize / 6);
    context.strokeStyle = '#001018';
    context.strokeText(label, labelPosition.x, labelPosition.baseline);
    context.fillStyle = '#ffea00';
    context.fillText(label, labelPosition.x, labelPosition.baseline);
    context.lineWidth = Math.max(1, Math.round(Math.min(canvas.width, canvas.height) / 300));
  }

  return output;
}

export function fillMaskHoles(mask, width, height) {
  const outside = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  let head = 0;
  let tail = 0;

  const add = (pixel) => {
    if (!mask[pixel] && !outside[pixel]) {
      outside[pixel] = 1;
      queue[tail] = pixel;
      tail += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    add(x);
    add((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    add(y * width);
    add(y * width + width - 1);
  }

  while (head < tail) {
    const pixel = queue[head];
    head += 1;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (x > 0) add(pixel - 1);
    if (x < width - 1) add(pixel + 1);
    if (y > 0) add(pixel - width);
    if (y < height - 1) add(pixel + width);
  }

  const filled = new Uint8Array(mask.length);

  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    filled[pixel] = mask[pixel] || !outside[pixel] ? 1 : 0;
  }

  return filled;
}

export function drawMaskOverlay(
  source,
  width,
  height,
  highlightMask,
  color = [255, 64, 32],
  opacity = 0.65,
) {
  const canvas = toCanvas(source);
  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const context = output.getContext('2d');
  context.drawImage(canvas, 0, 0);

  if (highlightMask) {
    const overlay = context.getImageData(0, 0, width, height);

    for (let pixel = 0; pixel < highlightMask.length; pixel += 1) {
      if (highlightMask[pixel]) {
        const offset = pixel * 4;
        overlay.data[offset] = Math.round(overlay.data[offset] * (1 - opacity) + color[0] * opacity);
        overlay.data[offset + 1] = Math.round(overlay.data[offset + 1] * (1 - opacity) + color[1] * opacity);
        overlay.data[offset + 2] = Math.round(overlay.data[offset + 2] * (1 - opacity) + color[2] * opacity);
      }
    }

    context.putImageData(overlay, 0, 0);
  }

  return output;
}
