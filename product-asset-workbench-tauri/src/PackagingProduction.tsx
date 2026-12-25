import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import { Box, FileImage, FolderOpen, LoaderCircle, Search } from "lucide-react";
import type { FinalizedProduct, ProductPreview } from "./types";
import {
  buildCartonLayout, buildPodLabel, isPodLabel, packagingProofJob, selectPackagingTemplates, type PackagingCatalog, type PackagingTemplate, type ProofKind,
} from "./packaging/proof-plan.mjs";
import { generatePackagingProof, savePackagingProof, type SavedPackagingProof } from "./packaging/proof-client";
import "./packaging-production.css";

const CATALOG_PATH = "plm-workbench.packaging-catalog-path";
const OUTPUT_PATH = "plm-workbench.packaging-proof-output";
const FRONT_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const labels = { carton: "纸盒", label: "标签" };
const filename = (path: string) => path.split(/[\\/]/).at(-1) ?? path;
const normalise = (value: string) => value.trim().toLowerCase();

function describeTemplate(template: PackagingTemplate) {
  return `${template.canvasCm.join(" × ")} cm · ${template.dpi} ppi · ${filename(template.reference)}`;
}

export default function PackagingProduction({
  active, products, rows, refresh, design, assetRoot, mappings,
}: {
  active: boolean;
  products: FinalizedProduct[];
  rows: ProductPreview[];
  refresh: () => void;
  design: { requestId: string; product: FinalizedProduct } | null;
  assetRoot: string;
  mappings: Record<string, string>;
}) {
  const [catalog, setCatalog] = useState<PackagingCatalog | null>();
  const [catalogPath, setCatalogPath] = useState(() => localStorage.getItem(CATALOG_PATH) || "");
  const [outputFolder, setOutputFolder] = useState(() => localStorage.getItem(OUTPUT_PATH) || "");
  const [query, setQuery] = useState("");
  const [sku, setSku] = useState("");
  const [kind, setKind] = useState<ProofKind>("carton");
  const [designProduct, setDesignProduct] = useState<FinalizedProduct | null>(null);
  const [designFolder, setDesignFolder] = useState("");
  const [front, setFront] = useState<File | null>(null);
  const [side, setSide] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [layoutNotes, setLayoutNotes] = useState<string[]>([]);
  const [output, setOutput] = useState<(SavedPackagingProof & { url: string; elapsedMs: number }) | null>(null);
  const frontInput = useRef<HTMLInputElement>(null);
  const frontField = useRef<HTMLDivElement>(null);
  const sideInput = useRef<HTMLInputElement>(null);
  const openedDesign = useRef<FinalizedProduct | null>(null);

  useEffect(() => {
    if (!design || busy || openedDesign.current === design.product) return;
    openedDesign.current = design.product;
    setDesignProduct(design.product);
    if (sku !== design.product.sku) resetArtwork();
    setSku(design.product.sku);
    setQuery(design.product.sku);
  }, [design, busy, sku]);

  useEffect(() => {
    setDesignFolder("");
    if (!designProduct || (!assetRoot && !mappings[designProduct.sku])) return;
    let ignore = false;
    invoke<ProductPreview[]>("preview_products", { root: assetRoot, products: [designProduct], manualMappings: mappings })
      .then(result => { if (!ignore) setDesignFolder(result[0]?.folder || ""); })
      .catch(console.error);
    return () => { ignore = true; };
  }, [assetRoot, designProduct, mappings]);

  useEffect(() => {
    if (!active) return;
    let ignore = false;
    invoke<PackagingCatalog | null>("load_packaging_catalog", { path: catalogPath || null })
      .then(value => { if (!ignore) setCatalog(value); })
      .catch(error => {
        if (ignore) return;
        setCatalog(null);
        setError(String(error));
      });
    return () => { ignore = true; };
  }, [active, catalogPath]);

  useEffect(() => () => {
    if (output) URL.revokeObjectURL(output.url);
  }, [output]);

  useEffect(() => {
    if (!active || busy) return;

    function pasteFront(event: ClipboardEvent) {
      const field = frontField.current;
      const clipboard = event.clipboardData;
      if (!clipboard || !field?.matches(":hover, :focus-within")) return;

      const image = Array.from(clipboard.files).find(file => FRONT_IMAGE_TYPES.includes(file.type))
        ?? Array.from(clipboard.items).find(item => item.kind === "file" && FRONT_IMAGE_TYPES.includes(item.type))?.getAsFile();
      if (!image) return;

      event.preventDefault();
      const extension = image.type === "image/jpeg" ? "jpg" : image.type.split("/")[1];
      setFront(new File([image], `剪贴板图片.${extension}`, { type: image.type }));
      setError("");
    }

    document.addEventListener("paste", pasteFront);
    return () => document.removeEventListener("paste", pasteFront);
  }, [active, busy]);

  const packagingProducts = useMemo(() => designProduct
    ? [designProduct, ...products.filter(item => item.sku !== designProduct.sku)] : products, [designProduct, products]);
  const results = useMemo(() => {
    if (sku || !normalise(query)) return [];
    const words = normalise(query).split(/\s+/);
    return packagingProducts.filter(product => {
      const identity = normalise([product.sku, product.brand, product.name, product.englishName].join(" "));
      return words.every(word => identity.includes(word));
    }).slice(0, 8);
  }, [packagingProducts, query, sku]);

  const product = packagingProducts.find(product => product.sku === sku) ?? packagingProducts.find(product => normalise(product.sku) === normalise(query));
  const templates = useMemo(() => {
    if (!catalog || !product) return [];
    const matches = selectPackagingTemplates(catalog, product, kind);
    return kind === "carton" ? matches.filter(template => template.sku === product.sku) : matches;
  }, [catalog, product, kind]);
  const cartonLayout = kind === "carton" && product ? buildCartonLayout(product) : null;
  const podLayout = kind === "label" && product && (reference === "pod" || (!reference && isPodLabel(product))) ? buildPodLabel(product) : null;
  const chosen = templates.find(template => template.reference === reference)
    ?? (kind === "carton" ? cartonLayout : podLayout ?? (templates.length === 1 ? templates[0] : null));
  const fromDesign = Boolean(product && product === designProduct);
  const productFolder = (fromDesign ? designFolder : "") || (product && rows.find(row => row.product.sku === product.sku)?.folder);

  function resetArtwork() {
    if (sideInput.current) sideInput.current.value = "";
    setFront(null);
    setSide(null);
    setReference("");
    setOutput(null);
    setError("");
    setLayoutNotes([]);
  }

  async function chooseOutput() {
    const value = await open({ directory: true, multiple: false, defaultPath: outputFolder || productFolder || undefined, title: "选择包装校样保存位置" });
    if (typeof value !== "string") return null;
    localStorage.setItem(OUTPUT_PATH, value);
    setOutputFolder(value);
    return value;
  }

  async function chooseCatalog() {
    const value = await open({
      title: "选择包装模板索引",
      defaultPath: catalogPath || undefined,
      filters: [{ name: "包装模板索引", extensions: ["json"] }],
      multiple: false,
    });
    if (typeof value !== "string") return;
    setError("");
    try {
      const loaded = await invoke<PackagingCatalog | null>("load_packaging_catalog", { path: value });
      if (!loaded) throw new Error("找不到所选模板索引。");
      setCatalog(loaded);
      setReference("");
      setCatalogPath(value);
      localStorage.setItem(CATALOG_PATH, value);
    } catch (error) {
      setError(String(error));
    }
  }

  async function generate() {
    if (!product || !chosen || !front || busy) return;
    setBusy(true);
    setError("");
    setOutput(null);
    setLayoutNotes([]);
    try {
      const job = packagingProofJob(chosen, product, front, side);
      setLayoutNotes([
        ...job.reservedFields,
        ...(job.layoutSource === "generic" ? ["此索引没有旧稿文字层位置记录，本次使用基础版式。"] : []),
        ...(job.omittedFields.length
          ? [`旧稿没有对应位置，待复核：${job.omittedFields.map(key => product.copywriting?.sections.find(section => section.key === key)?.label || key).join("、")}`]
          : []),
      ]);
      let folder = outputFolder || productFolder;
      if (!folder) {
        folder = await chooseOutput();
        if (!folder) return;
      }
      const generated = await generatePackagingProof(job);
      const saved = await savePackagingProof(job, product.sku, folder, generated);
      const url = URL.createObjectURL(new Blob([generated.png], { type: "image/png" }));
      setOutput({ ...saved, url, elapsedMs: generated.elapsedMs });
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="work-panel packaging-production" hidden={!active}>
      <div className="panel-heading">
        <div>
          <h2>包装生成</h2>
          <p>按当前 SKU 的尺寸和文案生成分层 CMYK 校样。</p>
        </div>
        <div className="packaging-controls">
          <button className="secondary" disabled={busy} onClick={chooseCatalog}><FolderOpen size={16} />{catalog ? "更换模板索引" : "导入模板索引"}</button>
          {!products.length && <button className="secondary" onClick={refresh}>刷新定稿数据</button>}
        </div>
      </div>
      <div className="packaging-production-grid">
        <div className="packaging-form">
          <label className="packaging-field">
            <span>SKU</span>
            <div className="search">
              <Search size={16} />
              <input
                aria-label="搜索 SKU"
                placeholder="输入 SKU 或产品名"
                value={query}
                disabled={busy}
                onChange={event => { setQuery(event.target.value); setSku(""); resetArtwork(); }}
              />
            </div>
          </label>
          {!!results.length && !product && (
            <div className="packaging-product-results" aria-label="匹配产品">
              {results.map(result => (
                <button type="button" key={result.sku} onClick={() => { setSku(result.sku); setQuery(result.sku); resetArtwork(); }}>
                  <strong>{result.sku}</strong><span>{result.name || result.englishName}</span>
                </button>
              ))}
            </div>
          )}
          {product && <div className="packaging-product-name">{[product.brand, product.name || product.englishName].filter(Boolean).join(" · ")}</div>}
          {fromDesign && <p className="packaging-hint">来自 PLM 设计任务</p>}
          <fieldset className="packaging-kind" disabled={busy}>
            <legend>文件类型</legend>
            {(["carton", "label"] as const).map(value => (
              <label key={value}><input type="radio" name="packaging-kind" checked={value === kind} onChange={() => { setKind(value); resetArtwork(); }} />{labels[value]}</label>
            ))}
          </fieldset>
          {product && (kind === "label" || templates.length > 0) && (
            <label className="packaging-field">
              <span>{kind === "carton" ? "排版方式" : "选择旧稿结构"}</span>
              <select value={reference} disabled={busy} onChange={event => setReference(event.target.value)}>
                <option value="">{kind === "carton" ? "按尺寸自动排版" : isPodLabel(product) ? "自动匹配 POD 圆弧标签" : "自动匹配标签"}</option>
                {kind === "label" && <option value="pod">POD 圆弧标签（20.5 × 2.6 cm）</option>}
                {templates.map(template => <option key={template.reference} value={template.reference}>{describeTemplate(template)}</option>)}
              </select>
            </label>
          )}
          {chosen && <p className="packaging-reference" title={chosen.reference || undefined}>
            <Box size={16} />{chosen.podMarks ? "POD 圆弧标签 · 20.5 × 2.6 cm · 自动生成 SKU 条码和批号框"
              : chosen.generated ? `按尺寸自动排版 · ${chosen.sizeCm?.join(" × ")} cm · 常规四面纸盒` : describeTemplate(chosen)}
          </p>}
          {(chosen?.generated || chosen?.podMarks) && !product?.copywriting?.sections?.some(section => section.text?.trim()) && (
            <p className="packaging-hint">当前 SKU 暂无可用文案，可先生成正面与结构校样。
              {fromDesign ? "文案补齐后可从设计任务再次打开包装生成。" : <button type="button" disabled={busy} onClick={refresh}>刷新定稿数据</button>}
            </p>
          )}
          {product && kind === "carton" && !chosen && <p className="packaging-hint">请核对 PLM 中纸盒的长、宽、高是否完整，以及尺寸单位是否正确。</p>}
          {product && kind === "label" && catalog && !chosen && !templates.length && <p className="packaging-hint">找不到尺寸和结构已核对的标签旧稿。</p>}
          {kind === "label" && catalog === null && !chosen && <p className="packaging-hint">导入包装模板索引后即可匹配标签旧稿。</p>}
          <div className="packaging-field">
            <span>正面设计图 <small>必选</small></span>
            <div className="packaging-front-paste" ref={frontField}>
              <input ref={frontInput} type="file" hidden accept={FRONT_IMAGE_TYPES.join(",")} disabled={busy} onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) {
                  setFront(file);
                  setError("");
                }
              }} />
              <button className="secondary" type="button" disabled={busy} aria-label="选择正面设计图" aria-describedby="packaging-front-paste-hint" onClick={() => frontInput.current?.click()}>选择文件</button>
              <div className="packaging-front-details">
                {front && <span title={front.name} aria-live="polite">{front.name}</span>}
                <span id="packaging-front-paste-hint">悬停后按 Ctrl+V 粘贴图片</span>
              </div>
            </div>
          </div>
          {chosen?.side && (
            <div className="packaging-side">
              <label className="packaging-field">
                <span>侧面设计图 <small>可选</small></span>
                <input ref={sideInput} type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => setSide(event.target.files?.[0] ?? null)} />
              </label>
              {side && <button type="button" disabled={busy} onClick={() => { if (sideInput.current) sideInput.current.value = ""; setSide(null); }}>移除</button>}
            </div>
          )}
          <div className="packaging-output-location">
            <span title={outputFolder || productFolder || undefined}>{outputFolder || productFolder || "生成时选择保存位置"}</span>
            <button type="button" disabled={busy} onClick={() => void chooseOutput().catch(error => setError(String(error)))}>更换目录</button>
            {outputFolder && productFolder && <button type="button" disabled={busy} onClick={() => { localStorage.removeItem(OUTPUT_PATH); setOutputFolder(""); }}>用产品目录</button>}
          </div>
          <button className="primary packaging-generate" type="button" disabled={busy || !product || !chosen || !front} onClick={generate}>
            {busy ? <LoaderCircle className="spin" size={17} /> : <FileImage size={17} />}
            {busy ? "正在本地生成…" : "生成 PSD 校样"}
          </button>
          {error && <p className="packaging-error" role="alert">{error}</p>}
          {!!layoutNotes.length && <ul className="packaging-hint">{layoutNotes.map(note => <li key={note}>{note}</li>)}</ul>}
        </div>
        <div className="packaging-output" aria-live="polite">
          {output ? <>
            <img src={output.url} alt={`${labels[kind]}校样预览`} />
            <div className="packaging-output-actions">
              <span>校样已保存 · {(output.elapsedMs / 1000).toFixed(1)} 秒</span>
              <div className="packaging-controls">
                <button className="secondary" onClick={() => void openPath(output.dimensions).catch(error => setError(String(error)))}><FileImage size={16} />尺寸 JPG</button>
                <button className="secondary" onClick={() => void openPath(output.folder).catch(error => setError(String(error)))}><FolderOpen size={16} />打开文件夹</button>
              </div>
            </div>
          </> : <div className="empty-state"><FileImage size={28} /><strong>校样预览</strong><span>生成后可查看版面并打开 PSD。</span></div>}
        </div>
      </div>
    </section>
  );
}
