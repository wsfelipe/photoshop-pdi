import { annotateComponents, componentsFromMask, makeAnalysis, prepareThresholdMask } from '../analysisUtils';

function fitMask(mask, width, height, bounds, targetWidth = 24, targetHeight = 32) {
  const fitted = new Uint8Array(targetWidth * targetHeight);
  const sourceWidth = bounds.maxX - bounds.minX + 1;
  const sourceHeight = bounds.maxY - bounds.minY + 1;
  const scale = Math.min((targetWidth - 4) / sourceWidth, (targetHeight - 4) / sourceHeight);
  const drawnWidth = Math.max(1, Math.round(sourceWidth * scale));
  const drawnHeight = Math.max(1, Math.round(sourceHeight * scale));
  const offsetX = Math.floor((targetWidth - drawnWidth) / 2);
  const offsetY = Math.floor((targetHeight - drawnHeight) / 2);

  for (let y = 0; y < drawnHeight; y += 1) {
    for (let x = 0; x < drawnWidth; x += 1) {
      const sourceX = bounds.minX + Math.min(sourceWidth - 1, Math.floor(x / scale));
      const sourceY = bounds.minY + Math.min(sourceHeight - 1, Math.floor(y / scale));
      const sourcePixel = sourceY * width + sourceX;

      if (mask[sourcePixel]) {
        fitted[(offsetY + y) * targetWidth + offsetX + x] = 1;
      }
    }
  }

  return fitted;
}

function renderDigitTemplate(digit, fontFamily) {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.font = `72px ${fontFamily}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(digit), 48, 48);

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const mask = new Uint8Array(canvas.width * canvas.height);
  let minX = canvas.width;
  let minY = canvas.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const pixel = y * canvas.width + x;
      if (imageData.data[pixel * 4] > 64) {
        mask[pixel] = 1;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`Não foi possível gerar o padrão para o dígito ${digit}.`);
  }

  return fitMask(mask, canvas.width, canvas.height, { minX, minY, maxX, maxY });
}

function diceSimilarity(left, right) {
  let intersection = 0;
  let leftArea = 0;
  let rightArea = 0;

  for (let index = 0; index < left.length; index += 1) {
    leftArea += left[index];
    rightArea += right[index];
    if (left[index] && right[index]) intersection += 1;
  }

  return leftArea + rightArea ? (2 * intersection) / (leftArea + rightArea) : 0;
}

export function analyzeDigit(image) {
  const { sourceCanvas, width, height, mask } = prepareThresholdMask(image);
  const components = componentsFromMask(mask, width, height, width * height * 0.0001);
  const candidates = components
    .filter((component) => (
      component.height >= height * 0.06
      && component.width >= width * 0.008
      && component.fillRatio >= 0.08
      && component.aspectRatio <= 6
    ))
    .sort((left, right) => left.minY - right.minY || left.minX - right.minX);

  if (!candidates.length) {
    throw new Error('Nenhum algarismo foi encontrado na imagem.');
  }

  const rowsOfDigits = [];

  for (const candidate of candidates) {
    let row = rowsOfDigits.find((current) => (
      Math.abs(candidate.minY - current.averageTop) < height * 0.16
    ));

    if (!row) {
      row = { averageTop: candidate.minY, items: [] };
      rowsOfDigits.push(row);
    }

    row.items.push(candidate);
    row.averageTop = row.items.reduce((sum, item) => sum + item.minY, 0) / row.items.length;
  }

  const orderedCandidates = rowsOfDigits
    .sort((left, right) => left.averageTop - right.averageTop)
    .flatMap((row) => row.items.sort((left, right) => left.minX - right.minX));
  const fonts = ['Arial', 'sans-serif', 'serif', 'monospace', 'Georgia'];
  const matches = orderedCandidates.map((component, index) => {
    const normalizedDigit = fitMask(mask, width, height, component);
    let bestMatch = { digit: null, score: -1 };

    for (let digit = 0; digit <= 9; digit += 1) {
      for (const font of fonts) {
        const score = diceSimilarity(normalizedDigit, renderDigitTemplate(digit, font));
        if (score > bestMatch.score) {
          bestMatch = { digit, score };
        }
      }
    }

    return {
      component,
      digit: bestMatch.digit,
      parity: bestMatch.digit % 2 === 0 ? 'Par' : 'Ímpar',
      score: bestMatch.score,
      id: index + 1,
    };
  });
  const rows = matches.map((match) => [
    `Algarismo ${match.id}`,
    String(match.digit),
    match.parity,
    `${(match.score * 100).toFixed(1)}%`,
  ]);
  const lowConfidence = matches.some((match) => match.score < 0.5);
  const summary = matches.length === 1
    ? `Dígito estimado: ${matches[0].digit} (${matches[0].parity}). Similaridade com o padrão: ${(matches[0].score * 100).toFixed(1)}%.`
    : `${matches.length} algarismos estimados na imagem, em ordem de leitura.`;

  return makeAnalysis(
    `${summary}${lowConfidence ? ' Algumas correspondências têm baixa similaridade; confira a imagem anotada.' : ''}`,
    ['Objeto', 'Dígito', 'Paridade', 'Similaridade'],
    rows,
    annotateComponents(
      sourceCanvas,
      matches.map((match) => match.component),
      (component) => matches.find((match) => match.component === component).digit.toString(),
    ),
  );
}

