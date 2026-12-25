import type { PackagingJob } from "./proof-plan.mjs";
import type * as PSD from "ag-psd";

interface WebCanvas {
  createCanvas(width: number, height: number): OffscreenCanvas;
  loadImage(file: Blob): Promise<ImageBitmap>;
}
export interface ProofBlockResult { block: string; sizePt: number; previewLines: number }
export function renderProof(job: PackagingJob<Blob>, canvas: WebCanvas, psd: typeof PSD, barcodeImage?: ImageBitmap): Promise<{
  buffer: ArrayBuffer;
  preview: OffscreenCanvas;
  dimensions: OffscreenCanvas;
  blocks: ProofBlockResult[];
}>;
