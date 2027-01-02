import libraryUrl from '../../node_modules/libheif-js/libheif/libheif.js?url';

export const HEIC_FILE = /\.(heic|heif)$/i;

/** A HEIC photo turned into a JPEG. The reader is downloaded the first time one is opened. */
export async function heicPicture(file: File): Promise<Blob> {
  if (file.size > 50 * 1024 * 1024) throw new Error('This file is too large to open here.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const worker = new Worker('./heic-worker.js');
  try {
    const out = await new Promise<{ data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number; error?: string }>((done, fail) => {
      worker.onmessage = (e) => done(e.data);
      worker.onerror = () => fail(new Error('The HEIC reader could not be downloaded. Check the connection and try again.'));
      worker.postMessage({ library: new URL(libraryUrl, location.href).href, bytes }, [bytes.buffer]);
    });
    if (out.error) throw new Error(out.error === 'large' ? 'This photo is too large to open here.' : `${file.name} could not be read as a HEIC photo.`);
    const canvas = Object.assign(document.createElement('canvas'), { width: out.width, height: out.height });
    canvas.getContext('2d')!.putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
    return await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('The picture could not be saved.'))), 'image/jpeg', 0.92));
  } finally {
    worker.terminate();
  }
}
