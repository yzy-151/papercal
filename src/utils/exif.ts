import { formatDateKey } from './date';

export interface DetectedImageDate {
  date: string; // YYYY-MM-DD
  source: 'exif' | 'filename' | 'mtime';
}

/**
 * Pure TypeScript EXIF DateTimeOriginal / DateTime parser for JPEG files.
 * Zero external dependencies.
 */
function parseExifDateFromBuffer(buffer: ArrayBuffer): string | null {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
    return null; // Not a JPEG
  }

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    const marker = view.getUint16(offset, false);
    offset += 2;
    if (marker === 0xffe1) {
      // APP1 segment (EXIF)
      const length = view.getUint16(offset, false);
      if (offset + 8 > view.byteLength) return null;
      // Check "Exif\0\0"
      if (
        view.getUint32(offset + 2, false) === 0x45786966 &&
        view.getUint16(offset + 6, false) === 0x0000
      ) {
        const tiffStart = offset + 8;
        const found = scanTiffForDate(view, tiffStart, Math.min(view.byteLength, offset + length));
        if (found) return found;
      }
      offset += length;
    } else if ((marker & 0xff00) !== 0xff00) {
      break;
    } else {
      const len = view.getUint16(offset, false);
      offset += len;
    }
  }
  return null;
}

function readAscii(view: DataView, start: number, count: number): string {
  let out = '';
  for (let i = 0; i < count && start + i < view.byteLength; i++) {
    const code = view.getUint8(start + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function normalizeExifDateString(str: string): string | null {
  // Format: "2026:12:01 14:30:22"
  const m = str.match(/^(\d{4})[:\-/](\d{2})[:\-/](\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function scanTiffForDate(view: DataView, tiffStart: number, limit: number): string | null {
  if (tiffStart + 8 > limit) return null;
  const endian = view.getUint16(tiffStart, false);
  const little = endian === 0x4949; // "II"
  if (!little && endian !== 0x4d4d) return null;

  const firstIfdOffset = view.getUint32(tiffStart + 4, little);
  let fallbackDate: string | null = null;
  let exifIfdOffset: number | null = null;

  const readIfd = (ifdAbsOffset: number) => {
    if (ifdAbsOffset + 2 > limit) return;
    const entries = view.getUint16(ifdAbsOffset, little);
    for (let i = 0; i < entries; i++) {
      const entryOffset = ifdAbsOffset + 2 + i * 12;
      if (entryOffset + 12 > limit) break;
      const tag = view.getUint16(entryOffset, little);
      const count = view.getUint32(entryOffset + 4, little);
      const valOffset = view.getUint32(entryOffset + 8, little);

      if (tag === 0x8769) {
        // ExifIFDPointer
        exifIfdOffset = tiffStart + valOffset;
      } else if (tag === 0x9003 || tag === 0x9004 || tag === 0x0132) {
        const strStart = count > 4 ? tiffStart + valOffset : entryOffset + 8;
        const raw = readAscii(view, strStart, Math.min(count, 24));
        const normalized = normalizeExifDateString(raw);
        if (normalized) {
          if (tag === 0x9003) {
            fallbackDate = normalized; // Highest priority: DateTimeOriginal
            return;
          }
          if (!fallbackDate) fallbackDate = normalized;
        }
      }
    }
  };

  readIfd(tiffStart + firstIfdOffset);
  if (exifIfdOffset) {
    readIfd(exifIfdOffset);
  }
  return fallbackDate;
}

/**
 * Extracts YYYY-MM-DD from common camera/phone/WeChat filenames:
 * e.g., IMG_20261201_143022.jpg, Screenshot_2026-12-01.png, wx_camera_1700000000000, 2026年12月1日.jpg
 */
function parseDateFromFilename(filename: string): string | null {
  // Pattern 1: YYYY-MM-DD / YYYY_MM_DD / YYYY.MM.DD / YYYY年MM月DD日
  const m1 = filename.match(/(20\d{2}|19\d{2})[-_.年](\d{1,2})[-_.月](\d{1,2})/);
  if (m1) {
    const mo = Number(m1[2]);
    const d = Number(m1[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${m1[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  // Pattern 2: Compact 8 digits YYYYMMDD (like IMG_20261201_102030 or 微信图片_20261201102030)
  const m2 = filename.match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
  if (m2) {
    return `${m2[1]}-${m2[2]}-${m2[3]}`;
  }
  return null;
}

export async function detectImageDate(file: File): Promise<DetectedImageDate> {
  // 1. Try EXIF header (only need first 128KB for JPEG EXIF)
  try {
    const slice = file.slice(0, 131072);
    const buffer = await slice.arrayBuffer();
    const exifDate = parseExifDateFromBuffer(buffer);
    if (exifDate) {
      return { date: exifDate, source: 'exif' };
    }
  } catch {
    // Ignore EXIF read error
  }

  // 2. Try filename date pattern
  const nameDate = parseDateFromFilename(file.name);
  if (nameDate) {
    return { date: nameDate, source: 'filename' };
  }

  // 3. Fallback to file lastModified date
  const mtimeDate = formatDateKey(new Date(file.lastModified || Date.now()));
  return { date: mtimeDate, source: 'mtime' };
}

/**
 * Compresses image to max 1080px dimension JPEG/WebP DataURL so local JSON storage remains fast.
 */
export function compressImageToDataUrl(file: File, maxDim = 1080, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('解析图片失败'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
