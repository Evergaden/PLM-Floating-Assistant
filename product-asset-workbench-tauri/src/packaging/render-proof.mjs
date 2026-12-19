import { renderDimensionPreview } from './dimension-preview.mjs';

function sourceLines(text) {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

function wrapLine(text, width, context) {
  const lines = [];
  // Keep a decimal or chemical number together, and wrap long lists after separators.
  const tokens = text.match(/\s+|(?:\d[.,]\d|[^\s,;|、，；])+[,;|、，；]?|[,;|、，；]/gu) || [];
  let current = '';
  for (const token of tokens) {
    const next = current + token;
    if (context.measureText(next.trim()).width <= width) {
      current = next.trimStart();
    } else if (context.measureText(token.trim()).width <= width) {
      if (current.trim()) lines.push(current.trimEnd());
      current = token.trimStart();
    } else {
      return null;
    }
  }
  lines.push(current.trimEnd());
  return lines;
}

export function fitCopy(block, context, dpi) {
  const [left, top, right, bottom] = block.boundsPx;
  const paragraphs = sourceLines(block.text);
  const width = right - left;
  const height = bottom - top;
  for (let tenths = Math.round(block.startPt * 10); tenths >= Math.round(block.minimumPt * 10); tenths--) {
    const points = tenths / 10;
    const size = points * dpi / 72;
    const leading = size * 1.18;
    context.font = `${size}px Arial`;
    const lines = [];
    let fits = true;
    for (const paragraph of paragraphs) {
      const wrapped = wrapLine(paragraph, width * 0.97, context);
      if (!wrapped) {
        fits = false;
        break;
      }
      lines.push(...wrapped);
    }
    if (fits && (lines.length + 1) * leading <= height) {
      return { points, size, leading, lines, width, height, left, top, text: paragraphs.join('\n') };
    }
  }
  throw new Error(`Cannot fit ${block.name} within its panel at the allowed proof sizes`);
}

function textLayer(createCanvas, block, layout) {
  const { left, top, width, height, size, leading, lines } = layout;
  const raster = createCanvas(width, Math.ceil((lines.length + 1) * leading));
  const context = raster.getContext('2d');
  context.fillStyle = '#000';
  context.font = `${size}px Arial`;
  let baseline = Math.ceil(context.measureText('Mg').actualBoundingBoxAscent || size);
  for (const line of lines) {
    context.fillText(line, 0, baseline);
    baseline += leading;
  }
  return {
    raster,
    layer: {
      name: block.name, left, top,
      imageData: context.getImageData(0, 0, raster.width, raster.height),
      text: {
        text: layout.text, shapeType: 'box', boxBounds: [0, 0, width, height],
        transform: [1, 0, 0, 1, left, top],
        style: {
          font: { name: 'ArialMT' }, fontSize: size,
          fillColor: { c: 0, m: 0, y: 0, k: 255 },
          autoLeading: false, leading,
        },
        paragraphStyle: { justification: 'left' },
      },
    },
  };
}

async function artworkLayer(canvas, file, frame, name) {
  const image = await canvas.loadImage(file);
  const [left, top, right, bottom] = frame;
  const ratio = Math.min((right - left) / image.width, (bottom - top) / image.height);
  const width = Math.round(image.width * ratio);
  const height = Math.round(image.height * ratio);
  if (!width || !height) throw new Error(`Invalid image size for ${name}`);
  const raster = canvas.createCanvas(width, height);
  const context = raster.getContext('2d');
  context.drawImage(image, 0, 0, width, height);
  return {
    raster,
    layer: {
      name, left: Math.round((left + right - width) / 2), top: Math.round((top + bottom - height) / 2),
      imageData: context.getImageData(0, 0, width, height),
    },
  };
}

export async function renderProof(job, canvas, psd) {
  const [width, height] = job.canvasPx;
  const createCanvas = (width, height) => canvas.createCanvas(width, height);
  const ruler = createCanvas(1, 1).getContext('2d');
  const seen = [];
  if (job.embedIccProfile) {
    throw new Error('This reference has an embedded print profile. The proof renderer has not verified its color conversion.');
  }
  const artwork = [await artworkLayer(canvas, job.front, job.frontBoundsPx, 'Front artwork')];
  if (job.side) artwork.push(await artworkLayer(canvas, job.side, job.sideBoundsPx, 'Optional side artwork'));
  const copy = job.blocks.map(block => {
    const layout = fitCopy(block, ruler, job.dpi);
    seen.push({ block: block.name, sizePt: layout.points, previewLines: layout.lines.length });
    return textLayer(createCanvas, block, layout);
  });
  const composite = createCanvas(width, height);
  const context = composite.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  for (const { raster, layer } of [...artwork, ...copy]) context.drawImage(raster, layer.left, layer.top);
  const resolutionInfo = {
    horizontalResolution: job.dpi, horizontalResolutionUnit: 'PPI', widthUnit: 'Centimeters',
    verticalResolution: job.dpi, verticalResolutionUnit: 'PPI', heightUnit: 'Centimeters',
  };
  const guides = job.guides.map(guide => ({ location: guide.px, direction: guide.axis === 'x' ? 'vertical' : 'horizontal' }));
  const document = {
    width, height, bitsPerChannel: 8, colorMode: 4,
    imageResources: { resolutionInfo, gridAndGuidesInformation: { guides } },
    imageData: context.getImageData(0, 0, width, height),
    children: [
      ...artwork.map(item => item.layer),
      { name: 'PLM editable copy', children: copy.map(item => item.layer) },
    ],
  };
  psd.initializeCanvas(createCanvas);
  const buffer = psd.writePsd(document, { invalidateTextLayers: false, compress: true, noBackground: true });
  const preview = createCanvas(Math.max(1, Math.round(width / 4)), Math.max(1, Math.round(height / 4)));
  preview.getContext('2d').drawImage(composite, 0, 0, preview.width, preview.height);
  const dimensions = renderDimensionPreview(job, composite, createCanvas);
  return { buffer, preview, dimensions, blocks: seen };
}
