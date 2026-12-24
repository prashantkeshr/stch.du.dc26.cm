// On big boards seen from far away, fine detail costs time without being visible.
// `zoom` is only given by the editor canvas; exports always draw everything.
import type { Obj } from '../model/types';

/** Whether a wobbly outline or soft shadow would show at this size. */
export const detail = (o: Obj, zoom: number | undefined) => zoom === undefined || Math.max(o.width, o.height) * zoom >= 24;
/** Whether lettering of this size can be made out. */
export const readable = (size: number, zoom: number | undefined) => zoom === undefined || size * zoom >= 3;
