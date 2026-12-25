import * as psd from "ag-psd";
import { renderProof } from "./render-proof.mjs";
import type { PackagingJob } from "./proof-plan.mjs";
import type { ProofBlockResult } from "./render-proof.mjs";

export type ProofWorkerResponse = { ok: true; psd: ArrayBuffer; png: ArrayBuffer; jpg: ArrayBuffer; blocks: ProofBlockResult[]; elapsedMs: number }
  | { ok: false; error: string };
export interface ProofWorkerRequest { job: PackagingJob<Blob>; barcodeImage?: ImageBitmap }

interface WorkerHost {
  onmessage: ((event: MessageEvent<ProofWorkerRequest>) => void) | null;
  postMessage(response: ProofWorkerResponse, transfer?: Transferable[]): void;
}

const worker = self as unknown as WorkerHost;
worker.onmessage = async ({ data: { job, barcodeImage } }) => {
  const start = performance.now();
  const decoded: ImageBitmap[] = [];
  try {
    const [width, height] = job.canvasPx;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width * height > 60_000_000) {
      throw new Error("当前本地校样支持最大 6000 万像素的画布。");
    }
    const proof = await renderProof(job, {
      createCanvas: (x, y) => new OffscreenCanvas(x, y),
      loadImage: async file => {
        const bitmap = await createImageBitmap(file);
        decoded.push(bitmap);
        return bitmap;
      },
    }, psd, barcodeImage);
    const [png, jpg] = await Promise.all([
      proof.preview.convertToBlob({ type: "image/png" }).then(blob => blob.arrayBuffer()),
      proof.dimensions.convertToBlob({ type: "image/jpeg", quality: 0.95 }).then(blob => blob.arrayBuffer()),
    ]);
    worker.postMessage({
      ok: true, psd: proof.buffer, png, jpg, blocks: proof.blocks, elapsedMs: Math.round(performance.now() - start),
    }, [proof.buffer, png, jpg]);
  } catch (error) {
    worker.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
  } finally {
    barcodeImage?.close();
    for (const bitmap of decoded) bitmap.close();
  }
};
