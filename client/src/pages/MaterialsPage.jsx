import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Download,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Presentation,
  RefreshCw,
  X,
} from 'lucide-react';
import { api } from '../services/api.js';

export default function MaterialsPage() {
  const [searchParams] = useSearchParams();
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(searchParams.get('folder') || '');
  const [previewFile, setPreviewFile] = useState(null);
  const [previewText, setPreviewText] = useState('');
  const [loading, setLoading] = useState(true);

  const loadMaterials = async () => {
    setLoading(true);
    try {
      const data = await api.getMaterials();
      setFolders(data.folders || []);
      if (!selectedFolderId && data.folders?.length) {
        setSelectedFolderId(data.folders[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  const activeFolder = folders.find((f) => f.id === selectedFolderId) || folders[0];

  const handlePreview = async (file) => {
    setPreviewFile(file);
    setPreviewText('');
    if (file.ext === 'json' || file.ext === 'html') {
      try {
        const res = await fetch(file.url);
        const txt = await res.text();
        setPreviewText(txt);
      } catch {
        setPreviewText('Không thể tải nội dung xem trước.');
      }
    }
  };

  const getExtIcon = (ext) => {
    if (ext === 'pdf') return <FileText className="h-5 w-5 text-[#DC2626]" />;
    if (ext === 'docx') return <FileText className="h-5 w-5 text-[#185ABD]" />;
    if (ext === 'xlsx') return <FileSpreadsheet className="h-5 w-5 text-[#107C41]" />;
    if (ext === 'pptx') return <Presentation className="h-5 w-5 text-[#C43E1C]" />;
    return <FileCode className="h-5 w-5 text-slate-600" />;
  };

  const formatBytes = (b) => {
    if (!b) return '0 B';
    if (b < 1024) return `${b} B`;
    return `${(b / 1024).toFixed(1)} KB`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Kho Học liệu &amp; File mẫu (8 Thư mục đồng bộ Google Drive)
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Tự động quét từ thư mục <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">materials/</code> — hỗ trợ đọc PDF nhúng trực tiếp và tải file mẫu .docx, .xlsx, .pptx
          </p>
        </div>
        <button
          onClick={loadMaterials}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Quét lại thư mục
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 8 Folder list */}
        <aside className="space-y-2 lg:col-span-4">
          {folders.map((folder) => {
            const active = activeFolder?.id === folder.id;
            return (
              <button
                key={folder.id}
                onClick={() => setSelectedFolderId(folder.id)}
                className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[#185ABD] bg-white shadow-md ring-2 ring-[#185ABD]/15'
                    : 'border-slate-200 bg-white/80 hover:bg-white'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate font-mono text-[11px] font-bold text-slate-400">{folder.name}</div>
                  <div className="truncate font-display text-sm font-bold text-slate-900">{folder.title}</div>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                  {folder.files?.length || 0} tệp
                </span>
              </button>
            );
          })}
        </aside>

        {/* Active Folder Files */}
        <main className="lg:col-span-8">
          {activeFolder && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="border-b border-slate-100 pb-4">
                <div className="font-mono text-xs font-bold text-[#185ABD]">{activeFolder.name}</div>
                <h2 className="mt-1 font-display text-xl font-bold text-slate-900">{activeFolder.title}</h2>
                <p className="mt-1 text-xs text-slate-600">{activeFolder.description}</p>
              </div>

              <div className="mt-4 space-y-3">
                {!activeFolder.files?.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                    <FolderOpen className="mx-auto h-10 w-10 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-500">
                      Chưa có tệp nào trong thư mục này.
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Giáo viên có thể tải lên tài liệu ở Góc Giáo viên hoặc chép file từ Google Drive vào{' '}
                      <code>materials/{activeFolder.id}/</code>.
                    </p>
                  </div>
                ) : (
                  activeFolder.files.map((file) => (
                    <div
                      key={file.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:bg-white"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-sm">
                          {getExtIcon(file.ext)}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{file.fileName}</div>
                          <div className="text-[11px] text-slate-500">
                            Định dạng .{file.ext.toUpperCase()} • {formatBytes(file.sizeBytes)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {['pdf', 'json', 'html'].includes(file.ext) && (
                          <button
                            onClick={() => handlePreview(file)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#185ABD] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#103E85]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Đọc trực tiếp
                          </button>
                        )}
                        <a
                          href={file.url}
                          download={file.fileName}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Tải về
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Embedded PDF / File Preview Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">{previewFile.fileName}</h3>
                <p className="text-xs text-slate-500">Trình đọc tài liệu nhúng OfficeEdu VN</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewFile.url}
                  download={previewFile.fileName}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
                >
                  <Download className="h-3.5 w-3.5" /> Tải về
                </a>
                <button
                  onClick={() => setPreviewFile(null)}
                  className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {previewFile.ext === 'pdf' ? (
                <iframe
                  title={previewFile.fileName}
                  src={previewFile.url}
                  className="h-full w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : previewFile.ext === 'html' ? (
                <iframe
                  title={previewFile.fileName}
                  srcDoc={previewText}
                  className="h-full w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <pre className="whitespace-pre-wrap rounded-2xl bg-slate-900 p-5 font-mono text-xs text-emerald-300">
                  {previewText}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
