/** Turns picked files (.zip packs, JSON, images) into import sources with images embedded as data URLs. */
type Raw = Record<string, unknown>;
export interface PackSource { name: string; text: string }
export interface PackResult { sources: PackSource[]; problems: string[]; images: number }

const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/i;
const REF_KEYS = ['imageUrls', 'images', 'imageUrl', 'image_url', 'image'];
const MAX_SIDE = 1200;

const isObject = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1);

function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.replace(/\\/g, '/').split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/').toLowerCase();
}

function hash(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Minimal ZIP reader (stored and deflate entries), so no extra dependency is needed. */
async function unzip(file: Blob): Promise<Array<{ path: string; blob: Blob }>> {
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);
  let end = buf.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a readable .zip file.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) throw new Error('ZIP64 packs are too large. Split the pack.');

  const entries: Array<{ path: string; blob: Blob }> = [];
  for (let i = 0; i < count; i++) {
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(buf, at + 46, nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);

    if (path.endsWith('/') || path.startsWith('__MACOSX/') || baseName(path).startsWith('.')) continue;
    if (!IMAGE.test(path) && !/\.json$/i.test(path)) continue;
    if (flags & 1) throw new Error('Password-protected zips are not supported.');

    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = new Blob([new Uint8Array(buf, start, size)]);
    if (method === 0) entries.push({ path, blob: data });
    else if (method === 8) {
      const stream = data.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      entries.push({ path, blob: await new Response(stream).blob() });
    } else throw new Error(`Unsupported zip compression for ${path}.`);
  }
  return entries;
}

/** Large photos are shrunk so modules stay small on the device. */
async function toDataUrl(blob: Blob, path: string): Promise<string> {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const type = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  if (ext !== 'svg' && ext !== 'gif' && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      if (scale < 1 || blob.size > 300_000) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.85);
      }
    } catch {
      // Fall back to the original bytes
    }
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}

export async function readPack(files: File[]): Promise<PackResult> {
  const problems: string[] = [];
  const jsons: Array<{ path: string; blob: Blob }> = [];
  const images = new Map<string, Blob>();
  const cache = new Map<string, Promise<string>>();

  for (const file of files) {
    try {
      const isZip = /\.zip$/i.test(file.name);
      const entries = isZip ? await unzip(file) : [{ path: file.name, blob: file as Blob }];
      // Each zip gets its own folder so two packs can reuse file names
      const root = isZip ? `${file.name}/` : '';
      for (const e of entries) {
        const path = root + e.path;
        if (IMAGE.test(path)) images.set(normalize(path), e.blob);
        else jsons.push({ path, blob: e.blob });
      }
    } catch (err) {
      problems.push(`${file.name}: ${(err as Error).message}`);
    }
  }

  const used = new Set<string>();
  const sources: PackSource[] = [];

  for (const json of jsons) {
    const name = baseName(json.path).replace(/\.json$/i, '');
    const raw = await json.blob.text();
    let data: unknown;
    try {
      data = JSON.parse(raw.replace(/^\uFEFF/, ''));
    } catch {
      sources.push({ name, text: raw }); // the importer reports the JSON error
      continue;
    }
    const dir = json.path.slice(0, json.path.lastIndexOf('/') + 1);
    const prefix = normalize(dir);
    const nearby = [...images.keys()].filter((k) => !prefix || k.startsWith(`${prefix}/`));

    const find = (ref: string): string | undefined => {
      const exact = normalize(dir + ref);
      if (images.has(exact)) return exact;
      const matches = nearby.filter((k) => baseName(k) === baseName(normalize(ref)));
      return matches.length === 1 ? matches[0] : undefined;
    };
    const embed = (key: string) => {
      used.add(key);
      if (!cache.has(key)) cache.set(key, toDataUrl(images.get(key)!, key));
      return cache.get(key)!;
    };

    const lists: unknown[] = Array.isArray(data)
      ? data.flatMap((d) => (isObject(d) && Array.isArray(d.questions) ? d.questions : [d]))
      : isObject(data)
        ? (Array.isArray(data.modules) ? data.modules : [data]).flatMap((m) =>
            isObject(m) && Array.isArray(m.questions) ? m.questions : [],
          )
        : [];

    for (const item of lists) {
      if (!isObject(item)) continue;
      const key = REF_KEYS.find((k) => item[k]);
      let refs = key ? [item[key]].flat().filter((r): r is string => typeof r === 'string') : [];
      // No reference given: match files named after the question id (q1.png, q1_2.png)
      if (!refs.length && item.id !== undefined) {
        const id = String(item.id).toLowerCase();
        refs = nearby
          .filter((k) => {
            const stem = baseName(k).replace(IMAGE, '');
            return stem === id || (stem.startsWith(`${id}_`) && /^\d+$/.test(stem.slice(id.length + 1)));
          })
          .sort();
      }
      if (!refs.length) continue;

      let fromPack = false;
      const urls: string[] = [];
      for (const ref of refs) {
        if (/^(https?:|data:|\/assets\/|\.\/assets\/)/i.test(ref)) {
          urls.push(ref);
          continue;
        }
        const found = images.has(ref) ? ref : find(ref);
        if (found) {
          urls.push(await embed(found));
          fromPack = true;
        } else {
          problems.push(`${name}: image "${ref}" was not found in the pack.`);
          urls.push(ref);
        }
      }
      // Keeps "Identify this" questions with different pictures from overwriting each other
      if (item.id === undefined && fromPack) {
        item.id = hash(`${item.question ?? item.stem}|${refs.join('|')}`);
      }
      REF_KEYS.forEach((k) => delete item[k]);
      item.imageUrls = urls;
    }
    sources.push({ name, text: JSON.stringify(data) });
  }

  if (!jsons.length && files.length) problems.push('No JSON file found. Add one along with the images.');
  return { sources, problems, images: used.size };
}
