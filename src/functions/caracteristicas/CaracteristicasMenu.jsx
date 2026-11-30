import { useEffect, useState } from 'react';
import nutsMenu from './inspecao-porcas/menu';
import digitsMenu from './reconhecimento-digitos/menu';
import tabletsMenu from './controle-comprimidos/menu';
import shapesMenu from './contagem-formas/menu';
import leavesMenu from './analise-folhas/menu';

const modes = {
  porcas: nutsMenu,
  digitos: digitsMenu,
  comprimidos: tabletsMenu,
  formas: shapesMenu,
  folhas: leavesMenu,
};

const styles = {
  container: {
    padding: '18px',
    backgroundColor: '#1e1e1e',
    color: '#fff',
    fontFamily: 'Segoe UI, sans-serif',
    boxSizing: 'border-box',
  },
  description: {
    color: '#c9d1d9',
    fontSize: '12px',
    lineHeight: 1.5,
    margin: '0 0 16px',
  },
  buttons: {
    display: 'flex',
    gap: '8px',
    marginTop: '16px',
  },
  button: {
    flex: 1,
    padding: '9px 12px',
    color: '#fff',
    backgroundColor: '#1f6feb',
    border: 'none',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '12px',
  },
  secondaryButton: {
    backgroundColor: '#444',
  },
  disabledButton: {
    cursor: 'not-allowed',
    opacity: 0.55,
  },
  status: {
    color: '#ffb4a2',
    fontSize: '12px',
    lineHeight: 1.45,
    marginTop: '12px',
  },
  summary: {
    color: '#e6edf3',
    fontSize: '12px',
    lineHeight: 1.5,
    marginTop: '16px',
  },
  tableWrap: {
    maxHeight: '220px',
    overflow: 'auto',
    marginTop: '10px',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '11px',
  },
  cell: {
    borderBottom: '1px solid #444',
    padding: '6px',
    textAlign: 'left',
    verticalAlign: 'top',
  },
};

export default function CaracteristicasMenu({
  mode,
  initialImageSrc,
  onPreview,
}) {
  const [inputImage, setInputImage] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [status, setStatus] = useState('');
  const currentMode = modes[mode];

  useEffect(() => {
    if (!initialImageSrc) {
      return undefined;
    }

    const image = new Image();
    image.onload = () => {
      setInputImage(image);
      setAnalysis(null);
      setStatus('');
    };
    image.onerror = () => {
      setInputImage(null);
      setStatus('Não foi possível carregar a imagem para análise.');
    };
    image.src = initialImageSrc;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [initialImageSrc]);

  const handleAnalyze = () => {
    if (!inputImage) {
      setStatus('Selecione uma imagem antes de iniciar a análise.');
      return;
    }

    try {
      const result = currentMode.analyze(inputImage);
      setAnalysis(result);
      setStatus('');
      onPreview?.(result.imageCanvas);
    } catch (error) {
      console.error(`Erro na análise "${currentMode.title}":`, error);
      setAnalysis(null);
      setStatus(error instanceof Error ? error.message : 'A análise não pôde ser concluída.');
    }
  };

  const handleReset = () => {
    setAnalysis(null);
    setStatus('');
    if (initialImageSrc) {
      onPreview?.(initialImageSrc);
    }
  };

  if (!currentMode) {
    return <div style={styles.container}>Desafio não reconhecido.</div>;
  }

  return (
    <div style={styles.container}>
      <p style={styles.description}>{currentMode.description}</p>

      <div style={styles.buttons}>
        <button
          type="button"
          style={{ ...styles.button, ...(!inputImage ? styles.disabledButton : {}) }}
          disabled={!inputImage}
          onClick={handleAnalyze}
        >
          Analisar
        </button>
        <button
          type="button"
          style={{ ...styles.button, ...styles.secondaryButton }}
          onClick={handleReset}
        >
          Resetar
        </button>
      </div>

      {analysis && (
        <>
          <p style={styles.summary}>{analysis.summary}</p>
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  {analysis.columns.map((column) => (
                    <th key={column} scope="col" style={styles.cell}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {analysis.rows.length ? analysis.rows.map((row, rowIndex) => (
                  <tr key={`${row[0]}-${rowIndex}`}>
                    {row.map((value, cellIndex) => (
                      <td key={`${cellIndex}-${value}`} style={styles.cell}>{value}</td>
                    ))}
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={analysis.columns.length} style={styles.cell}>
                      Nenhum objeto acima da área mínima configurada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {status && <div role="status" style={styles.status}>{status}</div>}
    </div>
  );
}
