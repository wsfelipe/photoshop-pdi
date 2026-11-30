import { annotateComponents, componentsFromMask, estimateConvexPerimeter, holesInComponent, makeAnalysis, prepareThresholdMask } from '../analysisUtils';

export function analyzeNuts(image) {
  const { sourceCanvas, width, height, mask } = prepareThresholdMask(image);
  const components = componentsFromMask(mask, width, height, width * height * 0.001);
  const measurements = components.map((component) => {
    const hole = holesInComponent(mask, width, component)[0];

    return {
      component,
      hole,
      row: [
        `Porca ${component.id}`,
        hole ? `${hole.area} px²` : 'Não identificado',
        `${Math.round(estimateConvexPerimeter(component, width))} px`,
        hole ? `${hole.perimeter} px` : 'Não identificado',
      ],
    };
  });

  const imageCanvas = annotateComponents(
    sourceCanvas,
    components,
    (component) => `P${component.id}`,
  );

  return makeAnalysis(
    `${components.length} porca(s) identificada(s). A maior região fechada dentro de cada componente foi considerada o furo.`,
    ['Objeto', 'Área do furo', 'Perímetro externo', 'Perímetro interno'],
    measurements.map(({ row }) => row),
    imageCanvas,
  );
}

