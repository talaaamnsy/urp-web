// Client-side Receipt Image Compression & Auto-Scan Helper (Zero Client Secrets)
import { normalizeParsedReceipt } from '../core/receiptParser.js';
import { toISODate } from '../core/dateCycle.js';

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('READ_BLOB_FAILED'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('LOAD_IMAGE_FAILED'));
    img.src = src;
  });
}

/**
 * Resize large iPhone Retina screenshots / photos down to ~100-220KB JPEG
 * so upload + Gemini extraction completes in ~1-2 seconds on mobile data.
 */
export async function compressImageForReceiptScan(inputDataUrlOrFile, { maxEdge = 1280, quality = 0.82 } = {}) {
  const dataUrl = typeof inputDataUrlOrFile === 'string'
    ? inputDataUrlOrFile
    : await blobToDataUrl(inputDataUrlOrFile);

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    return { mimeType: m?.[1] || 'image/jpeg', base64: m?.[2] || dataUrl };
  }

  const img = await loadImageElement(dataUrl);
  const w = img.naturalWidth || img.width || 800;
  const h = img.naturalHeight || img.height || 800;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    return { mimeType: m?.[1] || 'image/jpeg', base64: m?.[2] || '' };
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const outUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = outUrl.replace(/^data:image\/jpeg;base64,/, '');
  return { mimeType: 'image/jpeg', base64 };
}

function currentHHMM(now = new Date()) {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export async function scanReceiptViaApi(domain, source, { fetchImpl = globalThis.fetch, now = new Date(), timeoutMs = 15000 } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline', message: 'Mode offline — SS terlampir, isi nominal secara manual.' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, reason: 'unavailable', message: 'Layanan scan tidak tersedia, silakan isi manual.' };
  }

  let payloadImg;
  try {
    payloadImg = await compressImageForReceiptScan(source);
  } catch {
    return { ok: false, reason: 'read_error', message: 'Gambar tidak bisa dibaca untuk scan otomatis.' };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  const fallbackDate = toISODate(now);
  const fallbackTime = currentHHMM(now);

  try {
    const res = await fetchImpl('/api/receipt/parse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: JSON.stringify({
        imageBase64: payloadImg.base64,
        mimeType: payloadImg.mimeType,
        currency: domain?.settings?.currency || 'IDR',
        todayISO: fallbackDate,
        categories: (domain?.categories || []).map((c) => ({ id: c.id, name: c.name, type: c.type })),
        accounts: (domain?.accounts || []).map((a) => ({ id: a.id, name: a.name }))
      }),
      signal: controller?.signal
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) {
      if (res.status === 503 || json?.error === 'GEMINI_KEY_MISSING') {
        return {
          ok: false,
          reason: 'missing_key',
          message: 'GEMINI_API_KEY belum dipasang di server — SS terlampir, silakan isi manual.'
        };
      }
      if (res.status === 404) {
        return {
          ok: false,
          reason: 'static_host',
          message: 'Scan AI butuh backend aktif (404 di host statis) — SS terlampir, silakan isi atau paste teks struk.'
        };
      }
      if (res.status === 429 || json?.error === 'GEMINI_RATE_LIMIT') {
        return {
          ok: false,
          reason: 'rate_limit',
          message: 'Kuota scan sementara penuh. Coba lagi sebentar atau isi manual.'
        };
      }
      return {
        ok: false,
        reason: 'api_error',
        message: 'Struk belum terbaca otomatis. Silakan isi atau coba scan ulang.'
      };
    }

    const extracted = normalizeParsedReceipt(json.parsed || {}, domain, { fallbackDate, fallbackTime });
    return { ok: true, model: json.model || 'gemini-flash', extracted };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { ok: false, reason: 'timeout', message: 'Koneksi lambat — silakan coba lagi atau isi manual.' };
    }
    return { ok: false, reason: 'network_error', message: 'Gagal terhubung ke server scan. Isi nominal secara manual.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
