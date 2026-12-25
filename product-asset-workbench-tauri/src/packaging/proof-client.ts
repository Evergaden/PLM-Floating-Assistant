import { invoke } from "@tauri-apps/api/core";
import type { PackagingJob } from "./proof-plan.mjs";
import type { ProofWorkerRequest, ProofWorkerResponse } from "./proof.worker";
import { buildSkuBarcodeSvg } from "./sku-barcode-svg.mjs";

export interface SavedPackagingProof { folder: string; psd: string; preview: string; dimensions: string }
type GeneratedProof = Extract<ProofWorkerResponse, { ok: true }>;

async function rasterizePodBarcode({ sku, barcodeFrame }: NonNullable<PackagingJob<Blob>["podMarks"]>) {
  const [left, top, right, bottom] = barcodeFrame;
  const size = { width: right - left, height: bottom - top };
  const url = URL.createObjectURL(new Blob([buildSkuBarcodeSvg(sku, size)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法绘制 POD 标签条码");
    context.drawImage(image, 0, 0);
    return await createImageBitmap(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function generatePackagingProof(job: PackagingJob<Blob>): Promise<GeneratedProof> {
  const worker = new Worker(new URL("./proof.worker.ts", import.meta.url), { type: "module" });
  let barcodeImage: ImageBitmap | undefined;
  try {
    if (job.podMarks) barcodeImage = await rasterizePodBarcode(job.podMarks);
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<ProofWorkerResponse>) => {
        if (data.ok) resolve(data);
        else reject(new Error(data.error));
      };
      worker.onerror = error => reject(new Error(error.message || "包装生成进程异常退出。"));
      worker.onmessageerror = () => reject(new Error("无法读取包装生成结果。"));
      const request: ProofWorkerRequest = { job, barcodeImage };
      worker.postMessage(request, barcodeImage ? [barcodeImage] : []);
    });
  } finally {
    barcodeImage?.close();
    worker.terminate();
  }
}

export async function savePackagingProof(
  job: PackagingJob<Blob>, sku: string, folder: string, proof: GeneratedProof,
): Promise<SavedPackagingProof> {
  const header = new TextEncoder().encode(JSON.stringify({
    sku, kind: job.kind, folder, psdBytes: proof.psd.byteLength, pngBytes: proof.png.byteLength,
    report: {
      status: "proof", sourceReference: job.sourceReference, canvasPx: job.canvasPx, dpi: job.dpi, physicalSizeCm: job.physicalSizeCm,
      blocks: proof.blocks, elapsedMs: proof.elapsedMs,
      layoutSource: job.layoutSource, omittedFields: job.omittedFields, reservedFields: job.reservedFields,
      ...(job.podMarks && { barcode: { format: "Code 128-B", value: job.podMarks.sku }, batchFrame: "empty" }),
      pending: ["刀版与出血", "印刷色", job.podMarks ? "正式印刷前核对条码与批号区域" : "图标和条码暂留空", "完整文案与印刷确认"],
    },
  }));
  const body = new Uint8Array(4 + header.length + proof.psd.byteLength + proof.png.byteLength + proof.jpg.byteLength);
  new DataView(body.buffer).setUint32(0, header.length, true);
  body.set(header, 4);
  body.set(new Uint8Array(proof.psd), 4 + header.length);
  body.set(new Uint8Array(proof.png), 4 + header.length + proof.psd.byteLength);
  body.set(new Uint8Array(proof.jpg), 4 + header.length + proof.psd.byteLength + proof.png.byteLength);
  return invoke<SavedPackagingProof>("save_packaging_proof", body);
}
