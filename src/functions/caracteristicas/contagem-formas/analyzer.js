import { annotateComponents, componentsFromMask, estimateConvexPerimeter, holesInComponent, makeAnalysis, toCanvas } from '../analysisUtils';

export function analyzeShapes(image) {
  const sourceCanvas = toCanvas(image);
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const sourceData = sourceCanvas.getContext('2d').getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);

  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    const offset = pixel * 4;
    const red = sourceData.data[offset];
    const green = sourceData.data[offset + 1];
    const blue = sourceData.data[offset + 2];
    const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);

    if (sourceData.data[offset + 3] > 16 && saturation >= 45) {
      mask[pixel] = 1;
    }
  }

  const components = componentsFromMask(mask, width, height, width * height * 0.001, 4);
  const minimumArea = width * height * 0.001;
  const measuredShapes = [];

  const classifyShape = (component, area = component.area, pixels = component.pixels) => {
    const perimeter = estimateConvexPerimeter(component, width);
    const circularity = perimeter
      ? Math.min(1, (4 * Math.PI * area) / (perimeter * perimeter))
      : 0;
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumYY = 0;
    let sumXY = 0;

    for (const pixel of pixels) {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumYY += y * y;
      sumXY += x * y;
    }

    const count = pixels.length;
    const varianceX = sumXX / count - (sumX / count) ** 2;
    const varianceY = sumYY / count - (sumY / count) ** 2;
    const covariance = sumXY / count - (sumX / count) * (sumY / count);
    const discriminant = Math.sqrt(
      (varianceX - varianceY) ** 2 + 4 * covariance ** 2,
    );
    const majorVariance = (varianceX + varianceY + discriminant) / 2;
    const minorVariance = (varianceX + varianceY - discriminant) / 2;
    const orientedAspectRatio = Math.sqrt(
      majorVariance / Math.max(minorVariance, Number.EPSILON),
    );

    if (orientedAspectRatio > 1.25) {
      return null;
    }

    if (circularity >= 0.86) {
      return { component, type: 'Círculo', perimeter, area, pixels };
    }

    if (circularity >= 0.66 && circularity < 0.86) {
      return { component, type: 'Quadrado', perimeter, area, pixels };
    }

    return null;
  };

  const addShape = (component, area = component.area, pixels = component.pixels) => {
    const shape = classifyShape(component, area, pixels);
    if (!shape) {
      return;
    }

    measuredShapes.push(shape);
  };

  const addHoleShape = (hole, parent) => {
    const shape = classifyShape(hole);
    if (!shape) {
      return;
    }

    const duplicateComponent = components.some((component) => {
      if (component === parent || classifyShape(component)?.type !== shape.type) {
        return false;
      }

      const intersectionWidth = Math.max(
        0,
        Math.min(component.maxX, hole.maxX)
          - Math.max(component.minX, hole.minX) + 1,
      );
      const intersectionHeight = Math.max(
        0,
        Math.min(component.maxY, hole.maxY)
          - Math.max(component.minY, hole.minY) + 1,
      );
      const intersection = intersectionWidth * intersectionHeight;
      const smallerBox = Math.min(
        component.width * component.height,
        hole.width * hole.height,
      );
      const boxSizeRatio = smallerBox / Math.max(
        component.width * component.height,
        hole.width * hole.height,
      );

      return smallerBox > 0 && intersection / smallerBox >= 0.85 && boxSizeRatio >= 0.65;
    });

    if (!duplicateComponent) {
      measuredShapes.push(shape);
    }
  };

  for (const component of components) {
    const holes = holesInComponent(mask, width, component)
      .filter((hole) => hole.area >= minimumArea);
    const filledPixels = component.pixels.concat(...holes.map((hole) => hole.pixels));
    addShape(component, filledPixels.length, filledPixels);

    for (const hole of holes) {
      addHoleShape(hole, component);
    }
  }

  // The saturated-color mask omits black outlines. Recover a large enclosing
  // square from its dark border so it can be counted and annotated as a shape.
  let minDarkX = width;
  let minDarkY = height;
  let maxDarkX = -1;
  let maxDarkY = -1;
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4;
    if (Math.max(
      sourceData.data[offset],
      sourceData.data[offset + 1],
      sourceData.data[offset + 2],
    ) >= 70) continue;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    minDarkX = Math.min(minDarkX, x);
    minDarkY = Math.min(minDarkY, y);
    maxDarkX = Math.max(maxDarkX, x);
    maxDarkY = Math.max(maxDarkY, y);
  }

  if (maxDarkX >= minDarkX && maxDarkY >= minDarkY) {
    const frameWidth = maxDarkX - minDarkX + 1;
    const frameHeight = maxDarkY - minDarkY + 1;
    const frameAspectRatio = Math.max(frameWidth, frameHeight) / Math.min(frameWidth, frameHeight);
    if (frameAspectRatio <= 1.15
      && frameWidth >= width * 0.55
      && frameHeight >= height * 0.55) {
      const borderThickness = Math.max(2, Math.round(Math.min(frameWidth, frameHeight) * 0.012));
      const framePixels = [];
      for (let pixel = 0; pixel < width * height; pixel += 1) {
        const offset = pixel * 4;
        if (Math.max(
          sourceData.data[offset],
          sourceData.data[offset + 1],
          sourceData.data[offset + 2],
        ) >= 70) continue;
        const x = pixel % width;
        const y = Math.floor(pixel / width);
        const onFrame = x - minDarkX < borderThickness
          || maxDarkX - x < borderThickness
          || y - minDarkY < borderThickness
          || maxDarkY - y < borderThickness;
        if (onFrame) framePixels.push(pixel);
      }

      if (framePixels.length) {
        const frame = {
          id: components.length + 1,
          pixels: framePixels,
          area: frameWidth * frameHeight,
          minX: minDarkX,
          minY: minDarkY,
          maxX: maxDarkX,
          maxY: maxDarkY,
          width: frameWidth,
          height: frameHeight,
          centerX: (minDarkX + maxDarkX) / 2,
          centerY: (minDarkY + maxDarkY) / 2,
          aspectRatio: frameAspectRatio,
          isEnclosingFrame: true,
        };
        const duplicateFrame = measuredShapes.some(({ component }) => (
          Math.abs(component.minX - minDarkX) < borderThickness
          && Math.abs(component.minY - minDarkY) < borderThickness
          && Math.abs(component.maxX - maxDarkX) < borderThickness
          && Math.abs(component.maxY - maxDarkY) < borderThickness
        ));
        if (!duplicateFrame) addShape(frame, frame.area, framePixels);
      }
    }
  }

  const rows = measuredShapes.map(({ type, perimeter, area }, index) => [
    `Forma ${index + 1}`,
    type,
    `${area} px²`,
    `${Math.round(perimeter)} px`,
  ]);
  const circleCount = measuredShapes.filter((shape) => shape.type === 'Círculo').length;
  const squareCount = measuredShapes.filter((shape) => shape.type === 'Quadrado').length;
  const annotatedComponents = measuredShapes.map((shape, index) => {
    const component = shape.component;
    if (component.isEnclosingFrame) return { ...component, id: index + 1 };

    const pixels = shape.pixels ?? component.pixels;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (const pixel of pixels) {
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }

    return {
      ...component,
      pixels,
      id: index + 1,
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    };
  });
  return makeAnalysis(
    `Círculos: ${circleCount}. Quadrados: ${squareCount}. A classificação usa o contorno convexo e a proporção orientada; formas não circulares nem quadradas são omitidas.`,
    ['Objeto', 'Forma', 'Área', 'Perímetro'],
    rows,
    annotateComponents(
      sourceCanvas,
      annotatedComponents,
      (component) => `O${component.id}`,
      { avoidLabelOverlaps: true, boxPadding: 5 },
    ),
  );
}

