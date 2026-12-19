import { renderDimensionPreview } from './dimension-preview.mjs';

const font = (size, bold) => `${bold ? 'bold ' : ''}${size}px Arial`;

function richLines(runs, maxWidth, context, size) {
  const lines = [];
  let fragments = [];
  let width = 0;
  let space = null;
  function endLine() {
    lines.push({ fragments, width });
    fragments = [];
    width = 0;
    space = null;
  }
  function add(text, bold) {
    context.font = font(size, bold);
    const w = context.measureText(text).width;
    fragments.push({ text, bold, width: w });
    width += w;
  }
  for (const run of runs) {
    const tokens = run.text.match(/\r\n?|\n|[^\S\r\n]+|(?:\d[.,]\d|[^\s,;|、，；])+[,;|、，；]?|[,;|、，；]/gu) || [];
    for (const token of tokens) {
      if (/[\r\n]/.test(token)) { endLine(); continue; }
      if (!token.trim()) { space = fragments.length ? { text: token, bold: !!run.bold } : null; continue; }
      const bold = !!run.bold;
      context.font = font(size, bold);
      const tokenWidth = context.measureText(token).width;
      if (tokenWidth > maxWidth) return null;
      let spaceWidth = 0;
      if (space) {
        context.font = font(size, space.bold);
        spaceWidth = context.measureText(space.text).width;
      }
      if (fragments.length && width + tokenWidth + spaceWidth > maxWidth) endLine();
      if (space) add(space.text, space.bold);
      space = null;
      add(token, bold);
    }
  }
  endLine();
  return lines;
}

export function fitCopy(block, context, dpi) {
  const [left, top, right, bottom] = block.boundsPx;
  const runs = block.runs || [{ text: block.text }];
  const width = right - left;
  const height = bottom - top;
  for (let sizeStep = 0; sizeStep <= Math.ceil((block.startPt - block.minimumPt) / 0.1); sizeStep++) {
    const points = Math.round(Math.max(block.minimumPt, block.startPt - sizeStep * 0.1) * 100) / 100;
    const size = points * dpi / 72;
    const leading = size * (block.lineRatio ?? 1.18);
    const lines = richLines(runs, width * 0.98, context, size);
    if (lines && size * 0.98 + (lines.length - 1) * leading <= height) {
      return { points, size, leading, lines, width, height, left, top, text: block.text, runs };
    }
  }
  throw new Error(`「${block.name}」超出旧稿文案区域，已停止生成以免重叠或裁掉文字。`);
}

function textLayer(createCanvas, block, layout) {
  const { left, top, width, height, size, leading, lines } = layout;
  const raster = createCanvas(width, Math.min(height, Math.ceil(size + (lines.length - 1) * leading)));
  const context = raster.getContext('2d');
  context.fillStyle = '#000';
  context.font = font(size, true);
  let baseline = Math.ceil(context.measureText('Mg').actualBoundingBoxAscent || size * 0.8);
  const alignment = block.alignment || 'left';
  for (const line of lines) {
    let x = alignment === 'center' ? (width - line.width) / 2 : alignment === 'right' ? width - line.width : 0;
    for (const fragment of line.fragments) {
      context.font = font(size, fragment.bold);
      context.fillText(fragment.text, x, baseline);
      x += fragment.width;
    }
    baseline += leading;
  }
  const styleRuns = [];
  for (const run of layout.runs) {
    if (!run.text) continue;
    const name = run.bold ? 'Arial-BoldMT' : 'ArialMT';
    if (styleRuns.at(-1)?.style.font.name === name) styleRuns.at(-1).length += run.text.length;
    else styleRuns.push({ length: run.text.length, style: { font: { name } } });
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
        styleRuns,
        paragraphStyle: { justification: alignment },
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
