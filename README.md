# Photoshop PDI
## Universidade Feevale - 2º Semestre 2026

Aplicativo web para processamento digital de imagens, construído com React. O projeto permite carregar uma imagem, aplicar transformações, filtros, operações morfológicas e análises de características, visualizar o resultado e exportar a imagem processada.

---

## Funcionalidades já implementadas

As funções abaixo já estão presentes no projeto e acessíveis pela interface:

### Transformações geométricas
- `transladar` - desloca a imagem em X e Y
- `rotacionar` - gira a imagem em torno do centro
- `espelhar` - espelha horizontal ou verticalmente
- `aumentar` - amplia a imagem por escala
- `diminuir` - reduz a imagem por escala

### Filtros
- `grayscale` - converte imagem para tons de cinza
- `passaBaixa` - aplica suavização por média local
- `passaAlta` - realça bordas e detalhes
- `threshold` - binariza a imagem por limiar

### Morfologia matemática
- `dilatacao` - expande regiões claras usando um elemento estruturante
- `erosao` - reduz regiões claras usando um elemento estruturante
- `abertura` - aplica erosão seguida de dilatação
- `fechamento` - aplica dilatação seguida de erosão
- `holt` - afina regiões claras pelo método implementado no projeto

### Extração de características
- Inspeção de porcas - conta componentes e mede área/perímetros de furos
- Reconhecimento de dígitos - estima um algarismo de 0 a 9 e sua paridade por comparação de padrões
- Controle de comprimidos - mede área, perímetro e circularidade, sinalizando formas irregulares
- Contagem de círculos e quadrados - classifica formas por descritores geométricos
- Análise de ferrugem em folhas - estima área afetada e aplica os limites de classificação do desafio

### Arquivos principais
- `src/functions/transformacoes/transladar/transladar.js`
- `src/functions/transformacoes/rotacionar/rotacionar.js`
- `src/functions/transformacoes/espelhar/espelhar.js`
- `src/functions/transformacoes/aumentar/aumentar.js`
- `src/functions/transformacoes/diminuir/diminuir.js`
- `src/functions/filtros/grayscale/grayscale.js`
- `src/functions/filtros/passabaixa/passaBaixa.js`
- `src/functions/filtros/passaalta/passaAlta.js`
- `src/functions/filtros/threshold/threshold.js`
- `src/functions/morfologia/dilatacao/dilatacao.js`
- `src/functions/morfologia/erosao/erosao.js`
- `src/functions/morfologia/abertura/abertura.js`
- `src/functions/morfologia/fechamento/fechamento.js`
- `src/functions/morfologia/afinamento/holt.js`
- `src/functions/morfologia/elementoEstruturante.js`
- `src/functions/caracteristicas/analysisUtils.js`
- `src/functions/caracteristicas/analyzers.js`
- `src/functions/caracteristicas/CaracteristicasMenu.jsx`

---

## Estrutura do projeto

```bash
photoshop-pdi/
├── public/
├── src/
│   ├── components/
│   ├── functions/
│   │   ├── filtros/
│   │   │   ├── grayscale/
│   │   │   ├── passaalta/
│   │   │   ├── passabaixa/
│   │   │   └── threshold/
│   │   ├── caracteristicas/
│   │   │   ├── analysisUtils.js
│   │   │   ├── analyzers.js
│   │   │   └── CaracteristicasMenu.jsx
│   │   ├── morfologia/
│   │   │   ├── abertura/
│   │   │   ├── afinamento/
│   │   │   ├── dilatacao/
│   │   │   ├── erosao/
│   │   │   └── fechamento/
│   │   ├── transformacoes/
│   │   │   ├── aumentar/
│   │   │   ├── diminuir/
│   │   │   ├── espelhar/
│   │   │   ├── rotacionar/
│   │   │   └── transladar/
│   │   └── utils/
│   │       └── convolution.js
│   ├── menus/
│   ├── styles/
│   ├── App.jsx
│   └── main.jsx
├── index.html
├── package.json
├── vite.config.js
├── eslint.config.js
├── README.md
└── .gitignore
```

---

## Como executar

1. Clone o repositório
2. Instale as dependências:

```bash
npm install
```

3. Inicie o projeto:

```bash
npm run dev
```

4. Acesse a aplicação no navegador em:

```bash
http://localhost:5173
```

---

## Documentação das funções

### 1. Transladar

**Arquivo:** `src/functions/transformacoes/transladar/transladar.js`

**Descrição:**
Desloca a imagem em um deslocamento específico nos eixos X e Y.

**Assinatura:**
```javascript
export function transladar(image, deltaX, deltaY)
```

**Parâmetros:**
- `image`: `HTMLCanvasElement`, `ImageData` ou `HTMLImageElement`
- `deltaX`: deslocamento horizontal
- `deltaY`: deslocamento vertical

**Retorno:**
- `Canvas` com a imagem deslocada

---

### 2. Rotacionar

**Arquivo:** `src/functions/transformacoes/rotacionar/rotacionar.js`

**Descrição:**
Gira a imagem em um ângulo informado, preservando a proporção da imagem e ajustando o tamanho do canvas de saída.

**Assinatura:**
```javascript
export function rotacionar(image, angle = 0)
```

**Parâmetros:**
- `image`: entrada da imagem
- `angle`: ângulo em graus

**Retorno:**
- `Canvas` rotacionado

---

### 3. Espelhar

**Arquivo:** `src/functions/transformacoes/espelhar/espelhar.js`

**Descrição:**
Espelha a imagem em sentido horizontal ou vertical.

**Assinatura:**
```javascript
export function espelhar(image, direction = 'horizontal')
```

**Parâmetros:**
- `image`: imagem de entrada
- `direction`: `'horizontal'` ou `'vertical'`

**Retorno:**
- `Canvas` espelhado

---

### 4. Aumentar

**Arquivo:** `src/functions/transformacoes/aumentar/aumentar.js`

**Descrição:**
Amplia a imagem por uma escala percentual, preservando qualidade via interpolação do canvas.

**Assinatura:**
```javascript
export function aumentar(image, scale = 100)
```

**Parâmetros:**
- `image`: imagem de entrada
- `scale`: porcentagem de ampliação, ex.: `200` para 2x

**Retorno:**
- `Canvas` ampliado

---

### 5. Diminuir

**Arquivo:** `src/functions/transformacoes/diminuir/diminuir.js`

**Descrição:**
Reduz a imagem para uma escala percentual, ajustando largura e altura do resultado.

**Assinatura:**
```javascript
export function diminuir(image, scale = 100)
```

**Parâmetros:**
- `image`: imagem de entrada
- `scale`: porcentagem de redução, ex.: `50` para metade do tamanho

**Retorno:**
- `Canvas` reduzido

---

### 6. Grayscale

**Arquivo:** `src/functions/filtros/grayscale/grayscale.js`

**Descrição:**
Converte a imagem para tons de cinza utilizando a fórmula luminância.

**Assinatura:**
```javascript
export function grayscale(image)
```

**Parâmetros:**
- `image`: imagem de entrada

**Retorno:**
- `Canvas` em escala de cinza

---

### 7. Passa Baixa

**Arquivo:** `src/functions/filtros/passabaixa/passaBaixa.js`

**Descrição:**
Aplica suavização por média local usando um kernel 3x3 para reduzir ruído e detalhes de alta frequência.

**Assinatura:**
```javascript
export function passaBaixa(image)
```

**Parâmetros:**
- `image`: imagem de entrada

**Retorno:**
- `Canvas` com efeito de blur suave

---

### 8. Passa Alta

**Arquivo:** `src/functions/filtros/passaalta/passaAlta.js`

**Descrição:**
Realça bordas e detalhes através de um kernel de alta passagem.

**Assinatura:**
```javascript
export function passaAlta(image)
```

**Parâmetros:**
- `image`: imagem de entrada

**Retorno:**
- `Canvas` com realce de bordas

---

### 9. Threshold

**Arquivo:** `src/functions/filtros/threshold/threshold.js`

**Descrição:**
Binariza a imagem usando um valor de limiar, convertendo pixels acima do limite para branco e abaixo para preto.

**Assinatura:**
```javascript
export function threshold(image, value = 128)
```

**Parâmetros:**
- `image`: imagem de entrada
- `value`: valor de limiar, de `0` a `255`

**Retorno:**
- `Canvas` binarizado

---

### 10. Dilatação

**Arquivo:** `src/functions/morfologia/dilatacao/dilatacao.js`

**Descrição:** expande as regiões claras da imagem binária. O elemento estruturante padrão é 3×3 com conectividade 8.

**Assinatura:**
```javascript
export function dilatacao(image, tamanho = 3, conexoes = 8)
```

**Parâmetros:** `image` (Canvas, ImageData ou HTMLImageElement), `tamanho` (dimensão do elemento estruturante) e `conexoes` (4 ou 8).

**Retorno:** `Canvas` com a imagem dilatada.

---

### 11. Erosão

**Arquivo:** `src/functions/morfologia/erosao/erosao.js`

**Descrição:** reduz as regiões claras da imagem binária usando um elemento estruturante 3×3 com conectividade 8 por padrão.

**Assinatura:**
```javascript
export function erosao(image, tamanho = 3, conexoes = 8)
```

**Parâmetros:** `image` (Canvas, ImageData ou HTMLImageElement), `tamanho` (dimensão do elemento estruturante) e `conexoes` (4 ou 8).

**Retorno:** `Canvas` com a imagem erodida.

---

### 12. Abertura

**Arquivo:** `src/functions/morfologia/abertura/abertura.js`

**Descrição:** aplica erosão seguida de dilatação, usando o mesmo elemento estruturante nas duas operações.

**Assinatura:**
```javascript
export function abertura(image, tamanho = 3, conexoes = 8)
```

**Parâmetros:** `image` (Canvas, ImageData ou HTMLImageElement), `tamanho` (dimensão do elemento estruturante) e `conexoes` (4 ou 8).

**Retorno:** `Canvas` com o resultado da abertura.

---

### 13. Fechamento

**Arquivo:** `src/functions/morfologia/fechamento/fechamento.js`

**Descrição:** aplica dilatação seguida de erosão, usando o mesmo elemento estruturante nas duas operações.

**Assinatura:**
```javascript
export function fechamento(image, tamanho = 3, conexoes = 8)
```

**Parâmetros:** `image` (Canvas, ImageData ou HTMLImageElement), `tamanho` (dimensão do elemento estruturante) e `conexoes` (4 ou 8).

**Retorno:** `Canvas` com o resultado do fechamento.

---

### 14. Afinamento (Holt)

**Arquivo:** `src/functions/morfologia/afinamento/holt.js`

**Descrição:** binariza a entrada com limiar médio de intensidade 128 e remove pixels de regiões claras iterativamente conforme o algoritmo implementado.

**Assinatura:**
```javascript
export function holt(image)
```

**Parâmetros:** `image` (Canvas, ImageData ou HTMLImageElement).

**Retorno:** `Canvas` binário com o resultado do afinamento.

---

### Elementos estruturantes

**Arquivo:** `src/functions/morfologia/elementoEstruturante.js`

`criarElemento(tamanho = 3, conexoes = 8)` cria uma matriz para uso nas operações morfológicas. O módulo também exporta `ELEMENTOS`, com elementos predefinidos 3×3 e 5×5 para conectividades 4 e 8.

---

## Observações

- A interface integra transformações geométricas, filtros, operações morfológicas e os cinco menus de extração de características.
- O sistema foi pensado em módulos para facilitar a expansão de novos filtros e transformações.
- A exportação da imagem processada é feita diretamente pelo navegador após a edição.

---

## Autor

Felipe Wiebke Schons

---

**Curso:** Processamento Digital de Imagens
**Instituição:** Universidade Feevale
**Semestre:** 2º semestre de 2026
**Versão:** 1.3.0