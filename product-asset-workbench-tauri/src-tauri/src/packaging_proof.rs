use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{
    AppHandle, Manager,
    ipc::{InvokeBody, Request},
};
use uuid::Uuid;

const CATALOG_FILE: &str = "packaging-template-catalog.json";
const CATALOG_WITH_STYLES: &str = "packaging-template-catalog-layout.json";
const CATALOG_LIMIT: u64 = 8 * 1024 * 1024;
const PAYLOAD_LIMIT: usize = 128 * 1024 * 1024;

#[tauri::command]
pub fn load_packaging_catalog(
    app: AppHandle,
    path: Option<String>,
) -> Result<Option<Value>, String> {
    let catalog_path = match path {
        Some(path) => PathBuf::from(path),
        None => {
            let directory = app
                .path()
                .app_data_dir()
                .map_err(|error| error.to_string())?;
            let styled = directory.join(CATALOG_WITH_STYLES);
            if styled.is_file() {
                styled
            } else {
                directory.join(CATALOG_FILE)
            }
        }
    };
    let file = match fs::File::open(&catalog_path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("无法读取包装模板目录：{error}")),
    };
    let mut data = Vec::new();
    file.take(CATALOG_LIMIT + 1)
        .read_to_end(&mut data)
        .map_err(|error| error.to_string())?;
    if data.len() as u64 > CATALOG_LIMIT {
        return Err("包装模板目录超过 8 MB。请选择模板索引文件。".into());
    }
    let catalog: Value =
        serde_json::from_slice(&data).map_err(|_| "模板索引不是有效的 JSON 文件。".to_string())?;
    if catalog["schemaVersion"].as_u64() != Some(1) || !catalog["templates"].is_array() {
        return Err("请选择与工作台兼容的包装模板索引。".into());
    }
    Ok(Some(catalog))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProofMetadata {
    sku: String,
    kind: String,
    folder: String,
    psd_bytes: usize,
    png_bytes: usize,
    report: Value,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedProof {
    folder: PathBuf,
    psd: PathBuf,
    preview: PathBuf,
    dimensions: PathBuf,
}

#[tauri::command]
pub fn save_packaging_proof(request: Request<'_>) -> Result<SavedProof, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("未收到包装校样文件。".into());
    };
    if body.len() > PAYLOAD_LIMIT {
        return Err("校样超过本次导出的 128 MB 上限。".into());
    }
    let prefix = body.get(..4).ok_or("校样文件头不完整。")?;
    let metadata_bytes = u32::from_le_bytes(prefix.try_into().expect("four byte prefix")) as usize;
    if metadata_bytes > 64 * 1024 {
        return Err("校样信息超过允许大小。".into());
    }
    let metadata_end = 4 + metadata_bytes;
    let metadata: ProofMetadata =
        serde_json::from_slice(body.get(4..metadata_end).ok_or("校样信息不完整。")?)
            .map_err(|_| "校样信息格式有误。")?;
    if !metadata.sku.starts_with("SKU")
        || metadata.sku.len() > 20
        || metadata.sku.len() <= 3
        || !metadata.sku[3..].bytes().all(|byte| byte.is_ascii_digit())
    {
        return Err("校样的 SKU 编码有误。".into());
    }
    if !matches!(metadata.kind.as_str(), "carton" | "label") {
        return Err("不支持此校样类型。".into());
    }
    let psd_end = metadata_end
        .checked_add(metadata.psd_bytes)
        .ok_or("PSD 文件长度有误。")?;
    let psd = body.get(metadata_end..psd_end).ok_or("PSD 文件不完整。")?;
    let png_end = psd_end
        .checked_add(metadata.png_bytes)
        .ok_or("PNG 文件长度有误。")?;
    let png = body.get(psd_end..png_end).ok_or("缺少预览图片。")?;
    let jpg = body.get(png_end..).ok_or("缺少尺寸标注图。")?;
    if !psd.starts_with(b"8BPS")
        || !png.starts_with(b"\x89PNG\r\n\x1a\n")
        || !jpg.starts_with(b"\xff\xd8\xff")
    {
        return Err("没有收到有效的 PSD、预览图和尺寸标注图。".into());
    }
    save_files(&metadata, psd, png, jpg)
}

fn save_files(
    metadata: &ProofMetadata,
    psd: &[u8],
    png: &[u8],
    jpg: &[u8],
) -> Result<SavedProof, String> {
    let output = Path::new(&metadata.folder)
        .canonicalize()
        .map_err(|error| format!("无法打开导出目录：{error}"))?;
    if !output.is_dir() {
        return Err("请选择有效的导出目录。".into());
    }
    let root = output.join("包装校样");
    fs::create_dir_all(&root).map_err(|error| format!("无法创建包装校样目录：{error}"))?;
    let root = root.canonicalize().map_err(|error| error.to_string())?;
    if root.parent() != Some(output.as_path()) {
        return Err("包装校样目录应位于所选导出目录下。".into());
    }
    let id = Uuid::new_v4();
    let base = format!("{}-{}", metadata.sku, metadata.kind);
    let directory = root.join(format!("{base}-{id}"));
    let temporary = root.join(format!(".{id}.partial"));
    fs::create_dir(&temporary).map_err(|error| format!("无法创建本次校样目录：{error}"))?;
    let psd_name = format!("{base}-校样.psd");
    let png_name = format!("{base}-预览.png");
    let jpg_name = format!("{base}-尺寸.jpg");
    let report_name = "校样记录.json";
    let result = (|| {
        fs::write(temporary.join(&psd_name), psd)?;
        fs::write(temporary.join(&png_name), png)?;
        fs::write(temporary.join(&jpg_name), jpg)?;
        let report = serde_json::to_vec_pretty(&metadata.report).map_err(std::io::Error::other)?;
        fs::write(temporary.join(report_name), report)?;
        fs::rename(&temporary, &directory)
    })();
    if let Err(error) = result {
        for name in [
            psd_name.as_str(),
            png_name.as_str(),
            jpg_name.as_str(),
            report_name,
        ] {
            let _ = fs::remove_file(temporary.join(name));
        }
        let _ = fs::remove_dir(&temporary);
        return Err(format!("无法写入包装校样：{error}"));
    }
    Ok(SavedProof {
        psd: directory.join(psd_name),
        preview: directory.join(png_name),
        dimensions: directory.join(jpg_name),
        folder: directory,
    })
}
