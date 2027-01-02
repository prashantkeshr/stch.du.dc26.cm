// A GIF or a video brought in as animation frames: one page for each picture.
import { sampleTimes } from '../model/animation';
import { createObj, createPage } from '../model/factory';
import { storeImage } from '../storage/assets';
import { useEditor } from '../store/editor';
import * as cmd from '../store/commands';

const MAX_FRAMES = 60;
const MAX_FILE = 200 * 1024 * 1024;
const SIDE = 1280;

type Take = (source: CanvasImageSource, width: number, height: number) => Promise<void>;

async function gifFrames(file: File, take: Take): Promise<number> {
  if (!('ImageDecoder' in window)) throw new Error('This browser cannot take a GIF apart. Try Chrome, Edge or Firefox.');
  const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: 'image/gif' });
  try {
    await decoder.tracks.ready;
    await decoder.completed;
    const total = decoder.tracks.selectedTrack!.frameCount;
    for (let i = 0; i < Math.min(total, MAX_FRAMES); i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      try { await take(image, image.displayWidth, image.displayHeight); } finally { image.close(); }
    }
    return total;
  } finally { decoder.close(); }
}

async function videoFrames(file: File, take: Take): Promise<number> {
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  const wait = (event: string) => new Promise<void>((resolve, reject) => {
    video.addEventListener(event, () => resolve(), { once: true });
    video.addEventListener('error', () => reject(new Error('This browser cannot play that video.')), { once: true });
  });
  try {
    video.muted = true;
    video.preload = 'auto';
    video.src = url;
    await wait('loadeddata');
    // A recording made in a browser does not say how long it is until it has been sought to the end.
    if (!Number.isFinite(video.duration)) { video.currentTime = 1e9; await wait('seeked'); }
    const times = sampleTimes(video.duration, 8, MAX_FRAMES);
    for (const t of times) {
      if (Math.abs(video.currentTime - t) > 0.001) { video.currentTime = t; await wait('seeked'); }
      await take(video, video.videoWidth, video.videoHeight);
    }
    return times.length;
  } finally { video.removeAttribute('src'); URL.revokeObjectURL(url); }
}

/** Adds the frames as pages after the ones already there, and goes to the first. Returns how many came in, and how many there were. */
export async function importFrames(file: File): Promise<{ imported: number; total: number }> {
  if (file.size > MAX_FILE) throw new Error('That file is larger than 200 MB.');
  const pages: ReturnType<typeof createPage>[] = [];
  const assets: Awaited<ReturnType<typeof storeImage>>[] = [];
  const canvas = document.createElement('canvas');
  const take: Take = async (source, width, height) => {
    const k = Math.min(1, SIDE / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('A frame could not be saved.'))), 'image/png'));
    const name = `Frame ${pages.length + 1}`;
    const meta = await storeImage(blob, name);
    assets.push(meta);
    pages.push(cmd.addObj(createPage(name), createObj('image', { name, x: -Math.round(canvas.width / 2), y: -Math.round(canvas.height / 2), width: canvas.width, height: canvas.height, assetId: meta.id })) as ReturnType<typeof createPage>);
  };
  const total = await (file.type === 'image/gif' || /\.gif$/i.test(file.name) ? gifFrames : videoFrames)(file, take);
  if (!pages.length) throw new Error('No pictures were found in that file.');
  useEditor.getState().commitDoc((d) => ({ ...d, assets: { ...d.assets, ...Object.fromEntries(assets.map((a) => [a.id, a])) }, pages: [...d.pages, ...pages], activePageId: pages[0].id }));
  useEditor.getState().select([]);
  return { imported: pages.length, total };
}
