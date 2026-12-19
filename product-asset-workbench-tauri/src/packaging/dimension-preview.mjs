const SIDE = 3000;
const cm = value => `${Number(value.toFixed(2))}cm`;

function dimensionLine(context, horizontal, start, end, line, label) {
  context.save();
  context.strokeStyle = "#cf2025";
  context.fillStyle = "#cf2025";
  context.lineWidth = 3;
  context.font = '54px Arial, "Microsoft YaHei", sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  const tick = 25;
  const middle = (start + end) / 2;
  context.beginPath();
  if (horizontal) {
    context.moveTo(start, line);
    context.lineTo(end, line);
    for (const endpoint of [start, end]) {
      context.moveTo(endpoint, line - tick);
      context.lineTo(endpoint, line + tick);
    }
    context.stroke();
    context.fillText(label, middle, line + 64);
  } else {
    context.moveTo(line, start);
    context.lineTo(line, end);
    for (const endpoint of [start, end]) {
      context.moveTo(line - tick, endpoint);
      context.lineTo(line + tick, endpoint);
    }
    context.stroke();
    context.translate(line - 68, middle);
    context.rotate(-Math.PI / 2);
    context.fillText(label, 0, 0);
  }
  context.restore();
}

export function renderDimensionPreview(job, artwork, createCanvas) {
  const preview = createCanvas(SIDE, SIDE);
  const context = preview.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, SIDE, SIDE);
  const [sx, sy, right, bottom] = job.bodyBoundsPx;
  const sourceWidth = right - sx;
  const sourceHeight = bottom - sy;
  const scale = Math.min(2160 / sourceWidth, 1980 / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  const x = (SIDE - width) / 2;
  const y = (SIDE - height) / 2 + 160;
  context.imageSmoothingQuality = "high";
  context.drawImage(artwork, sx, sy, sourceWidth, sourceHeight, x, y, width, height);
  const [first, second, third] = job.physicalSizeCm;
  const title = job.kind === "carton" ? "纸盒" : job.labelShape === "curved" ? "标签（圆弧）" : "标签";
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.fillStyle = "#141418";
  context.font = 'bold 88px "Microsoft YaHei", sans-serif';
  context.fillText(title, 500, 215);
  context.font = '68px "Microsoft YaHei", sans-serif';
  context.fillText(job.kind === "carton" ? `规格尺寸：长${first}×宽${second}×高${third} cm` : `规格尺寸：宽${first}×高${second} cm`, 500, 320);
  if (job.kind === "carton") {
    for (const [frame, value] of [[job.frontBoundsPx, first], [job.sideBoundsPx, second]]) {
      dimensionLine(context, true, x + (frame[0] - sx) * scale, x + (frame[2] - sx) * scale, y + height + 50, cm(value));
    }
    dimensionLine(context, false, y, y + height, x - 50, cm(third));
  } else {
    dimensionLine(context, true, x, x + width, y + height + 50, cm(first));
    dimensionLine(context, false, y, y + height, x - 50, cm(second));
  }
  return preview;
}
