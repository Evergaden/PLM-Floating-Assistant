import { invoke } from "@tauri-apps/api/core";
import type { PackagingJob } from "./proof-plan.mjs";
import type { ProofWorkerResponse } from "./proof.worker";

export interface SavedPackagingProof { folder: string; psd: string; preview: string; dimensions: string }
type GeneratedProof = Extract<ProofWorkerResponse, { ok: true }>;

export async function generatePackagingProof(job: PackagingJob<Blob>): Promise<GeneratedProof> {
  const worker = new Worker(new URL("./proof.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<ProofWorkerResponse>) => {
        if (data.ok) resolve(data);
        else reject(new Error(data.error));
      };
      worker.onerror = error => reject(new Error(error.message || "包装生成进程异常退出。"));
      worker.onmessageerror = () => reject(new Error("无法读取包装生成结果。"));
      worker.postMessage(job);
    });
  } finally {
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
