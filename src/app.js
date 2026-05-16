const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const printerSelect = $('printer');
const previewImage = $('previewImage');
const previewFrame = $('previewFrame');
const svgPreview = $('svgPreview');
const historyGallery = $('historyGallery');

const HISTORY_KEY = 'dymo-coloring-history-v2';
const LANDSCAPE_W = 680;
const LANDSCAPE_H = 375;
const PRINT_CANVAS_W = LANDSCAPE_H;
const PRINT_CANVAS_H = LANDSCAPE_W;
const PRINT_SAFE_MARGIN = 18;
let currentImageBase64 = '';
let currentDrawingId = '';
let history = loadHistory();

function log(value) {
  statusEl.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function df() {
  if (!window.dymo?.label?.framework) throw new Error('SDK DYMO non chargé');
  return window.dymo.label.framework;
}

function initDymo() {
  df().trace = 1;
  df().init(() => log('SDK initialisé. Vérifie DYMO puis génère un dessin.'));
}

function checkEnvironmentAndPrinters() {
  const framework = df();
  const env = framework.checkEnvironment();
  const printers = Array.from(framework.getPrinters());

  printerSelect.innerHTML = '';
  printers
    .filter((printer) => printer.printerType === 'LabelWriterPrinter')
    .forEach((printer) => {
      const option = document.createElement('option');
      option.value = printer.name;
      option.textContent = `${printer.name} (${printer.modelName || 'LabelWriter'})`;
      printerSelect.appendChild(option);
    });

  if (!env.isWebServicePresent) throw new Error('DYMO Web Service absent. Ouvre https://127.0.0.1:41951/DYMO/DLS/Printing/Check');
  if (!printerSelect.value) throw new Error('Aucune LabelWriter trouvée');
  log({ env, printers });
}

function selectedPrinterName() {
  if (!printerSelect.value) checkEnvironmentAndPrinters();
  return printerSelect.value;
}

async function generateImage() {
  log('Génération image...');
  const res = await fetch('/api/generate-image', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      prompt: $('aiPrompt').value,
      theme: $('theme').value,
      complexity: $('complexity').value,
      labelWidthMm: 57,
      labelHeightMm: 32,
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Erreur génération');

  const drawing = {
    id: crypto.randomUUID(),
    imageBase64: body.imageBase64,
    prompt: $('aiPrompt').value,
    theme: $('theme').value,
    complexity: $('complexity').value,
    createdAt: new Date().toISOString(),
  };
  history = [drawing, ...history].slice(0, 40);
  saveHistory();
  selectDrawing(drawing.id);
  renderHistory();
  log('Image générée et sauvegardée dans l’historique.');
}

async function buildColoringLabel(variant = PRINT_VARIANT) {
  if (!currentImageBase64) throw new Error('Génère un dessin avant impression');

  const landscapePng = await prepareImageForLabel(currentImageBase64, LANDSCAPE_W, LANDSCAPE_H);
  return df().openLabelXml(buildLabelXml(variant, landscapePng));
}

async function previewColoring() {
  const label = await buildColoringLabel();
  const renderParams = df().createLabelRenderParamsXml({ pngUseDisplayResolution: false });
  const pngBase64 = label.render(renderParams, selectedPrinterName());

  previewImage.src = `data:image/png;base64,${pngBase64}`;
  previewFrame.hidden = false;
  log('Preview générée.');
}

async function printColoring() {
  const label = await buildColoringLabel();
  const printParams = df().createLabelWriterPrintParamsXml({
    copies: 1,
    printQuality: df().LabelWriterPrintQuality.Auto,
    jobTitle: 'Coloriage IA DYMO',
  });
  label.print(selectedPrinterName(), printParams);
  log(`Envoyé à ${selectedPrinterName()}`);
}

async function prepareImageForLabel(base64, width, height) {
  const img = await loadPng(base64);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);

  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
  thresholdCanvas(ctx, width, height);
  return canvas.toDataURL('image/png').split(',')[1];
}

function thresholdCanvas(ctx, width, height) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
    const value = avg < 205 ? 0 : 255;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); }
  catch { return []; }
}

function saveHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function selectDrawing(id) {
  const drawing = history.find((item) => item.id === id);
  if (!drawing) return;
  currentDrawingId = drawing.id;
  currentImageBase64 = drawing.imageBase64;
  $('aiPrompt').value = drawing.prompt || $('aiPrompt').value;
  $('theme').value = drawing.theme || $('theme').value;
  $('complexity').value = drawing.complexity || $('complexity').value;
  svgPreview.innerHTML = `<img class="generated-art" src="data:image/png;base64,${currentImageBase64}" alt="Dessin généré" />`;
  previewFrame.hidden = true;
  renderHistory();
}

function renderHistory() {
  if (!history.length) {
    historyGallery.innerHTML = '<div class="empty">Aucun dessin sauvegardé pour le moment ♡</div>';
    return;
  }

  historyGallery.innerHTML = history.map((drawing) => `
    <button class="thumb ${drawing.id === currentDrawingId ? 'active' : ''}" data-id="${escapeHtml(drawing.id)}" title="${escapeHtml(drawing.prompt)}">
      <div class="thumb-art"><img src="data:image/png;base64,${drawing.imageBase64}" alt="" /></div>
      <div class="thumb-meta">${escapeHtml(drawing.prompt || drawing.theme)}</div>
    </button>
  `).join('');

  historyGallery.querySelectorAll('.thumb').forEach((button) => {
    button.addEventListener('click', () => selectDrawing(button.dataset.id));
  });
}

function clearHistory() {
  if (!confirm('Vider tout l’historique des dessins ?')) return;
  history = [];
  currentImageBase64 = '';
  currentDrawingId = '';
  saveHistory();
  renderHistory();
  svgPreview.innerHTML = '<div class="empty">Historique vidé. Génère un nouveau dessin ✿</div>';
  previewFrame.hidden = true;
  log('Historique vidé.');
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
}

async function centerOnPortraitCanvas(base64) {
  const img = await loadPng(base64);
  const canvas = document.createElement('canvas');
  canvas.width = PRINT_CANVAS_W;
  canvas.height = PRINT_CANVAS_H;

  const sourceCanvas = imageToCanvas(img);
  const crop = findInkBounds(sourceCanvas) || { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight };

  const availableW = PRINT_CANVAS_W - PRINT_SAFE_MARGIN * 2;
  const availableH = PRINT_CANVAS_H - PRINT_SAFE_MARGIN * 2;
  const scale = Math.min(availableW / crop.width, availableH / crop.height);
  const width = crop.width * scale;
  const height = crop.height * scale;
  const x = (PRINT_CANVAS_W - width) / 2;
  const y = (PRINT_CANVAS_H - height) / 2;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sourceCanvas, crop.x, crop.y, crop.width, crop.height, x, y, width, height);
  return canvas.toDataURL('image/png').split(',')[1];
}

function imageToCanvas(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  return canvas;
}

function findInkBounds(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3];
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (alpha > 16 && (r < 245 || g < 245 || b < 245)) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  const pad = 8;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

async function loadPng(base64) {
  const img = new Image();
  img.decoding = 'async';
  img.src = `data:image/png;base64,${base64}`;
  await img.decode();
  return img;
}

async function rotatePngDataUrl(base64, degrees) {
  const img = await loadPng(base64);

  const canvas = document.createElement('canvas');
  const quarterTurn = Math.abs(degrees) % 180 === 90;
  canvas.width = quarterTurn ? img.naturalHeight : img.naturalWidth;
  canvas.height = quarterTurn ? img.naturalWidth : img.naturalHeight;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return canvas.toDataURL('image/png');
}

async function run(fn) {
  try { await fn(); }
  catch (error) { log(error.message || String(error)); }
}

$('check').addEventListener('click', () => run(checkEnvironmentAndPrinters));
$('generateImage').addEventListener('click', () => run(generateImage));
$('previewColoring').addEventListener('click', () => run(previewColoring));
$('printColoring').addEventListener('click', () => run(printColoring));
$('clearHistory').addEventListener('click', clearHistory);
window.addEventListener('load', () => {
  renderHistory();
  if (history[0]) selectDrawing(history[0].id);
  run(initDymo);
});

const PRINT_VARIANT = 'landscape-r0';

function buildLabelXml(variant, pngBase64) {
  const landscape = variant.startsWith('landscape');
  const rotation = variant.includes('r90') ? 'Rotation90' : variant.includes('r270') ? 'Rotation270' : 'Rotation0';
  const bounds = landscape
    ? '<Bounds X="170" Y="130" Width="2835" Height="1554" />'
    : '<Bounds X="130" Y="170" Width="1554" Height="2835" />';
  const draw = landscape
    ? '<RoundRectangle X="0" Y="0" Width="3175" Height="1814" Rx="180" Ry="180" />'
    : '<RoundRectangle X="0" Y="0" Width="1814" Height="3175" Rx="180" Ry="180" />';

  return `<?xml version="1.0" encoding="utf-8"?>
<DieCutLabel Version="8.0" Units="twips">
  <PaperOrientation>Portrait</PaperOrientation>
  <Id>Small30334</Id>
  <PaperName>30334 2-1/4 in x 1-1/4 in</PaperName>
  <DrawCommands>${draw}</DrawCommands>
  <ObjectInfo>
    <ImageObject>
      <Name>COLORING</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>${rotation}</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>False</IsVariable>
      <Image>${pngBase64}</Image>
      <ScaleMode>Uniform</ScaleMode>
      <BorderWidth>0</BorderWidth>
      <BorderColor Alpha="255" Red="0" Green="0" Blue="0" />
      <HorizontalAlignment>Center</HorizontalAlignment>
      <VerticalAlignment>Middle</VerticalAlignment>
    </ImageObject>
    ${bounds}
  </ObjectInfo>
</DieCutLabel>`;
}
