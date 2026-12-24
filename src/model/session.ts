// Workshop helpers kept with the drawing: comment pins and dot votes.
import * as cmd from '../store/commands';
import { uid } from './factory';
import type { Page, Point } from './types';

export const addComment = (page: Page, at: Point, text: string): Page => ({
  ...page, comments: [...(page.comments ?? []), { id: uid(), x: at.x, y: at.y, text, at: Date.now(), done: false }],
});

export const addVote = (page: Page, id: string, by: number): Page =>
  cmd.patch(page, [id], (o) => ({ votes: Math.max(0, (o.votes ?? 0) + by) || undefined }));

export const clearVotes = (page: Page): Page =>
  cmd.patch(page, Object.values(page.objects).filter((o) => o.votes).map((o) => o.id), () => ({ votes: undefined }));

export const tally = (page: Page) => Object.values(page.objects).filter((o) => o.votes)
  .map((o) => ({ id: o.id, name: o.text?.content.split('\n')[0] || o.name, votes: o.votes! }))
  .sort((a, b) => b.votes - a.votes);

export const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
