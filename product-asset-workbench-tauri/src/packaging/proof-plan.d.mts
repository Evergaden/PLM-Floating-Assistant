import type { FinalizedProduct } from "../types";

type Frame = [number, number, number, number];
export type ProofKind = "carton" | "label";
export interface ProofGuide { axis: "x" | "y"; px: number }
export interface PackagingTemplate {
  kind: ProofKind;
  generated?: boolean;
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
  copySlots?: {
    fields: { key: string; arrangement?: "above" | "inline"; gap?: boolean; sameLine?: boolean; inlineSpace?: boolean }[];
    part?: "title" | "body";
    boundsCm: Frame;
    type: { fontFamily: string; pointSize: number; lineRatio: number; alignment: "left" | "center" | "right" };
  }[];
}
export interface PackagingCatalog { schemaVersion: 1; templates: PackagingTemplate[] }
export interface ProofBlock {
  name: string;
  text: string;
  boundsPx: Frame;
  startPt: number;
  minimumPt: number;
  runs?: { text: string; bold?: boolean }[];
  lineRatio?: number;
  alignment?: "left" | "center" | "right";
}
export interface PackagingJob<T> {
  kind: ProofKind;
  name: string;
  front: T;
  side: T | null;
  sourceReference: string | null;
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
  autoCopy: { frames: { name: string; boundsPx: Frame }[]; sections: { key: string; group: string; runs: NonNullable<ProofBlock["runs"]> }[] } | null;
  layoutSource: "archived" | "generic" | "dimensions";
  omittedFields: string[];
  reservedFields: string[];
}
export function requiresMultilingualCarton(product: FinalizedProduct): boolean;
export function buildCartonLayout(product: FinalizedProduct): PackagingTemplate | null;
export function selectPackagingTemplates(catalog: PackagingCatalog, product: FinalizedProduct, kind: ProofKind): PackagingTemplate[];
export function packagingProofJob<T>(template: PackagingTemplate, product: FinalizedProduct, front: T, side: T | null): PackagingJob<T>;
