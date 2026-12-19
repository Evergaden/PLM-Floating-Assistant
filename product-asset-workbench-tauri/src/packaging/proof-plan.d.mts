import type { FinalizedProduct } from "../types";

type Frame = [number, number, number, number];
export type ProofKind = "carton" | "label";
export interface ProofGuide { axis: "x" | "y"; px: number }
export interface PackagingTemplate {
  kind: ProofKind;
  sku: string | null;
  materials: string[];
  reference: string;
  canvasCm: [number, number];
  canvasPx: [number, number];
  dpi: number;
  guides: ProofGuide[];
  sizeCm: number[] | null;
  front: Frame;
  side?: Frame;
  back?: Frame;
  copySide?: Frame;
  labelCopy?: Frame;
  labelFields?: string[];
  labelShape?: string;
  labelRepresentatives?: { key: string; boundsCm: Frame }[];
}
export interface PackagingCatalog { schemaVersion: 1; templates: PackagingTemplate[] }
export interface ProofBlock {
  name: string;
  text: string;
  boundsPx: Frame;
  startPt: number;
  minimumPt: number;
}
export interface PackagingJob<T> {
  kind: ProofKind;
  name: string;
  front: T;
  side: T | null;
  sourceReference: string;
  referenceName: string;
  canvasPx: [number, number];
  dpi: number;
  guides: ProofGuide[];
  physicalSizeCm: number[];
  labelShape: string | null;
  frontBoundsPx: Frame;
  sideBoundsPx: Frame | null;
  bodyBoundsPx: Frame;
  blocks: ProofBlock[];
}
export function selectPackagingTemplates(catalog: PackagingCatalog, product: FinalizedProduct, kind: ProofKind): PackagingTemplate[];
export function packagingProofJob<T>(template: PackagingTemplate, product: FinalizedProduct, front: T, side: T | null): PackagingJob<T>;
