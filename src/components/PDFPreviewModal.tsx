import React, {useEffect, useRef, useState} from 'react';
import {Download, Loader2, Share2, X} from 'lucide-react';
import {jsPDF} from 'jspdf';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {shareOrSavePDF} from '../utils/pdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface PDFPreviewData {
  doc: jsPDF;
  filename: string;
  title: string;
}

interface PDFPreviewModalProps {
  preview: PDFPreviewData | null;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const PDFPreviewModal: React.FC<PDFPreviewModalProps> = ({
  preview,
  onClose,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pageCount, setPageCount] = useState(0);

  useEffect(() => {
    if (!preview) {
      setLoading(false);
      setError('');
      setPageCount(0);
      return;
    }

    let cancelled = false;
    let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;

    const renderPages = async () => {
      const container = containerRef.current;
      if (!container) return;

      setLoading(true);
      setError('');
      setPageCount(0);
      container.innerHTML = '';

      try {
        const buffer = preview.doc.output('arraybuffer');
        const data = new Uint8Array(buffer);
        loadingTask = pdfjsLib.getDocument({data});
        const pdf = await loadingTask.promise;

        if (cancelled) return;
        setPageCount(pdf.numPages);

        const maxCssWidth = Math.max(280, Math.min(container.clientWidth || 720, 820));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNum);
          if (cancelled) return;

          const baseViewport = page.getViewport({scale: 1});
          const fitScale = maxCssWidth / baseViewport.width;
          const viewport = page.getViewport({scale: fitScale * dpr});

          const wrapper = document.createElement('div');
          wrapper.className = 'mx-auto w-full max-w-[820px] overflow-hidden rounded-xl border border-[var(--border)] bg-white shadow-sm';

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = '100%';
          canvas.style.height = 'auto';
          canvas.style.display = 'block';

          wrapper.appendChild(canvas);
          container.appendChild(wrapper);

          await page.render({canvas, viewport}).promise;
        }
      } catch {
        if (!cancelled) {
          setError('Não foi possível renderizar a prévia aqui. Use Baixar PDF ou Compartilhar abaixo.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void renderPages();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy().catch(() => {});
      }
    };
  }, [preview]);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview, onClose]);

  if (!preview) return null;

  const handleDownload = () => {
    preview.doc.save(preview.filename);
    onNotify?.('PDF baixado.');
  };

  const handleShare = async () => {
    const res = await shareOrSavePDF(preview.doc, preview.filename, preview.title);
    if (res === 'shared') onNotify?.('PDF compartilhado.');
    else if (res === 'downloaded') onNotify?.('PDF baixado.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="card pop relative z-10 flex h-[92dvh] w-full flex-col rounded-b-none sm:h-[90dvh] sm:max-w-4xl sm:rounded-[20px]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="pdf-preview-title" className="truncate text-base font-bold leading-snug">
              {preview.title}
            </h2>
            <p className="truncate text-xs text-[var(--muted)]">
              {preview.filename}
              {pageCount > 0 ? ` · ${pageCount} ${pageCount === 1 ? 'página' : 'páginas'}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar prévia do PDF"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--surface-2)] p-3 sm:p-5">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Carregando prévia...</span>
            </div>
          )}
          {error && (
            <p className="mx-auto max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center text-sm text-[var(--muted)]">
              {error}
            </p>
          )}
          <div ref={containerRef} className="space-y-4" />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5 pb-[calc(14px+env(safe-area-inset-bottom))] sm:pb-3.5">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="btn btn-soft" onClick={() => void handleShare()}>
            <Share2 className="h-4 w-4" />
            Compartilhar
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownload}>
            <Download className="h-4 w-4" />
            Baixar PDF
          </button>
        </div>
      </div>
    </div>
  );
};
