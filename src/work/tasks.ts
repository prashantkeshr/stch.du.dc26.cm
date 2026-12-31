// The slow pixel work, as plain functions that can run in the page or in a worker.
import { develop, type Develop } from '../model/develop';
import { exposureFuse, focusStack, panorama } from '../model/merge';
import { inpaint, type Pixels } from '../model/retouch';
import { traceOutlines } from '../model/trace';

export const TASKS = {
  develop: (data: Uint8ClampedArray, w: number, h: number, settings: Develop) => { develop(data, w, h, settings); return data; },
  inpaint: (img: Pixels, mask: Uint8Array) => { inpaint(img, mask); return img.data; },
  trace: traceOutlines,
  panorama,
  focus: focusStack,
  hdr: exposureFuse,
};
export type Task = keyof typeof TASKS;
