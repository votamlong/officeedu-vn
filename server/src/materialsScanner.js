import fs from 'node:fs';
import path from 'node:path';
import { DRIVE_FOLDERS } from '../../shared/constants.js';
import { MATERIALS_DIR } from './db.js';

export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.xlsx', '.pptx', '.html', '.json']);

export function ensureDriveFolders() {
  for (const folder of DRIVE_FOLDERS) {
    const dirPath = path.join(MATERIALS_DIR, folder.id);
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function scanMaterials() {
  ensureDriveFolders();
  const result = [];

  for (const folder of DRIVE_FOLDERS) {
    const dirPath = path.join(MATERIALS_DIR, folder.id);
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) continue;

      const fullPath = path.join(dirPath, entry.name);
      const stat = fs.statSync(fullPath);

      files.push({
        id: `${folder.id}/${entry.name}`,
        folderId: folder.id,
        fileName: entry.name,
        ext: ext.replace('.', ''),
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
        url: `/materials/${encodeURIComponent(folder.id)}/${encodeURIComponent(entry.name)}`,
      });
    }

    files.sort((a, b) => a.fileName.localeCompare(b.fileName, 'vi'));
    result.push({
      ...folder,
      files,
    });
  }

  return result;
}
