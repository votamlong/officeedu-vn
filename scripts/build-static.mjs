import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { DRIVE_FOLDERS } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLIENT_DIR = path.join(ROOT, 'client');
const MATERIALS_DIR = path.join(ROOT, 'materials');
const ALLOWED_EXT = new Set(['.pdf', '.docx', '.xlsx', '.pptx', '.html', '.json']);

function run(cmd, cwd = ROOT, extraEnv = {}) {
  console.log(`> ${cmd}`);
  execSync(cmd, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

// 1. Ensure dependencies for root & client are installed (no server/node:sqlite needed for static build)
if (!fs.existsSync(path.join(ROOT, 'node_modules'))) {
  run('npm install');
}
if (!fs.existsSync(path.join(CLIENT_DIR, 'node_modules'))) {
  run('npm install', CLIENT_DIR);
}

// 2. Scan materials/ into client/public/materials-manifest.json (pure Node, works on Node 18/20/22+)
const manifest = DRIVE_FOLDERS.map((folder) => {
  const dirPath = path.join(MATERIALS_DIR, folder.id);
  const files = [];
  if (fs.existsSync(dirPath)) {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!ALLOWED_EXT.has(ext)) continue;
      const stat = fs.statSync(path.join(dirPath, entry.name));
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
  }
  return { ...folder, files };
});

fs.mkdirSync(path.join(CLIENT_DIR, 'public'), { recursive: true });
fs.writeFileSync(
  path.join(CLIENT_DIR, 'public', 'materials-manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);

// 2b. Bundle portable Windows Local Agent (no Node.js required on student PCs)
const agentDir = path.join(ROOT, 'scripts', 'portable-agent');
const hudSrc = path.join(ROOT, 'server', 'src', 'examHud.ps1');
if (fs.existsSync(agentDir) && fs.existsSync(hudSrc)) {
  const zip = new JSZip();
  zip.file('Chay-OfficeEdu-Agent.bat', fs.readFileSync(path.join(agentDir, 'Chay-OfficeEdu-Agent.bat')));
  zip.file('OfficeEdu-Agent.ps1', fs.readFileSync(path.join(agentDir, 'OfficeEdu-Agent.ps1')));
  zip.file('examHud.ps1', fs.readFileSync(hudSrc));
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync(path.join(CLIENT_DIR, 'public', 'OfficeEdu-Local-Agent.zip'), zipBuf);
}

// 3. Build static Vite bundle with VITE_STATIC_MODE=true
run('npm run build', CLIENT_DIR, { VITE_STATIC_MODE: 'true' });

// 4. Copy materials/ into client/dist/materials/
const distMaterials = path.join(CLIENT_DIR, 'dist', 'materials');
fs.mkdirSync(distMaterials, { recursive: true });
if (fs.existsSync(MATERIALS_DIR)) {
  fs.cpSync(MATERIALS_DIR, distMaterials, { recursive: true });
}

console.log('Static build for Cloudflare Workers / GitHub Pages completed!');
