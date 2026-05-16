const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const printerSelect = $('printer');
const previewImage = $('previewImage');
const previewFrame = $('previewFrame');

const TEST_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 375" width="680" height="375">
  <rect x="28" y="28" width="624" height="319" rx="36" fill="none" stroke="#000" stroke-width="6"/>
  <circle cx="340" cy="175" r="86" fill="none" stroke="#000" stroke-width="8"/>
  <circle cx="310" cy="152" r="10" fill="none" stroke="#000" stroke-width="7"/>
  <circle cx="370" cy="152" r="10" fill="none" stroke="#000" stroke-width="7"/>
  <path d="M296 198 Q340 236 384 198" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round"/>
  <path d="M250 130 C205 86 170 92 148 130" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round"/>
  <path d="M430 130 C475 86 510 92 532 130" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round"/>
  <path d="M258 264 C220 304 178 306 138 274" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round"/>
  <path d="M422 264 C460 304 502 306 542 274" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round"/>
</svg>`;

function log(value) {
  statusEl.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function df() {
  if (!window.dymo?.label?.framework) throw new Error('SDK DYMO non chargé');
  return window.dymo.label.framework;
}

function initDymo() {
  $('svgPreview').innerHTML = TEST_SVG;
  df().trace = 1;
  df().init(() => log('SDK initialisé. Clique “Vérifier service + imprimantes”.'));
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

  log({ env, printers });
  if (!env.isWebServicePresent) throw new Error('DYMO Web Service absent');
  if (!printerSelect.value) throw new Error('Aucune LabelWriter trouvée');
}

function selectedPrinterName() {
  if (!printerSelect.value) checkEnvironmentAndPrinters();
  return printerSelect.value;
}

async function buildLabel() {
  const pngBase64 = await svgToPngBase64(TEST_SVG, 680, 375);
  const label = df().openLabelXml(LABEL_XML.replace('__PNG_BASE64__', pngBase64));
  return label;
}

async function preview() {
  const label = await buildLabel();
  const renderParams = df().createLabelRenderParamsXml({ pngUseDisplayResolution: false });
  const pngBase64 = label.render(renderParams, selectedPrinterName());
  previewImage.src = await rotatePngBase64(pngBase64, 90);
  previewFrame.hidden = false;
  log('Preview DYMO générée.');
}

async function print() {
  const label = await buildLabel();
  const printParams = df().createLabelWriterPrintParamsXml({
    copies: 1,
    printQuality: df().LabelWriterPrintQuality.Auto,
    jobTitle: 'Test SVG DYMO',
  });
  label.print(selectedPrinterName(), printParams);
  log(`SVG test envoyé à ${selectedPrinterName()}`);
}

async function rotatePngBase64(base64, degrees) {
  const img = new Image();
  img.decoding = 'async';
  img.src = `data:image/png;base64,${base64}`;
  await img.decode();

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

async function svgToPngBase64(svg, width, height) {
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png').split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function run(fn) {
  try { await fn(); }
  catch (error) { log(error.message || String(error)); }
}

$('check').addEventListener('click', () => run(checkEnvironmentAndPrinters));
$('preview').addEventListener('click', () => run(preview));
$('print').addEventListener('click', () => run(print));
window.addEventListener('load', () => run(initDymo));

const LABEL_XML = `<?xml version="1.0" encoding="utf-8"?>
<DieCutLabel Version="8.0" Units="twips">
  <PaperOrientation>Portrait</PaperOrientation>
  <Id>Small30334</Id>
  <PaperName>30334 2-1/4 in x 1-1/4 in</PaperName>
  <DrawCommands>
    <RoundRectangle X="0" Y="0" Width="1814" Height="3175" Rx="180" Ry="180" />
  </DrawCommands>
  <ObjectInfo>
    <ImageObject>
      <Name>COLORING</Name>
      <ForeColor Alpha="255" Red="0" Green="0" Blue="0" />
      <BackColor Alpha="0" Red="255" Green="255" Blue="255" />
      <LinkedObjectName></LinkedObjectName>
      <Rotation>Rotation90</Rotation>
      <IsMirrored>False</IsMirrored>
      <IsVariable>False</IsVariable>
      <Image>__PNG_BASE64__</Image>
      <ScaleMode>Uniform</ScaleMode>
      <BorderWidth>0</BorderWidth>
      <BorderColor Alpha="255" Red="0" Green="0" Blue="0" />
      <HorizontalAlignment>Center</HorizontalAlignment>
      <VerticalAlignment>Middle</VerticalAlignment>
    </ImageObject>
    <Bounds X="130" Y="170" Width="1554" Height="2835" />
  </ObjectInfo>
</DieCutLabel>`;
