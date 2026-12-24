// Placing a drawing on a sheet of paper, in PDF points.
export const PAPERS = { a4: [595.28, 841.89], a3: [841.89, 1190.55], letter: [612, 792], legal: [612, 1008] } as const;
export type Paper = keyof typeof PAPERS;

export function fitOnPaper(box: { width: number; height: number }, paper: Paper, margin: number) {
  const [short, long] = PAPERS[paper];
  const page: [number, number] = box.width > box.height ? [long, short] : [short, long];
  const k = Math.min((page[0] - margin * 2) / box.width, (page[1] - margin * 2) / box.height);
  const w = box.width * k, h = box.height * k;
  return { page, x: (page[0] - w) / 2, y: (page[1] - h) / 2, w, h };
}
