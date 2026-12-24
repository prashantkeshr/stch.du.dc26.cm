import { describe, expect, it } from 'vitest';
import { createDoc, createObj, createPage } from '../src/model/factory';
import { addComment, addVote, clearVotes, formatClock, tally } from '../src/model/session';
import { validateDoc } from '../src/model/validate';
import * as cmd from '../src/store/commands';

describe('comments and voting', () => {
  const base = () => cmd.addObj(cmd.addObj(createPage(), createObj('rect', { id: 'a', name: 'Alpha' })), createObj('rect', { id: 'b', name: 'Beta' }));
  it('keeps comments with the page through validation', () => {
    const doc = createDoc();
    doc.pages[0] = addComment(base(), { x: 5, y: 6 }, 'check this');
    const back = validateDoc(JSON.parse(JSON.stringify(doc))).pages[0].comments!;
    expect([back.length, back[0].text, back[0].x, back[0].done]).toEqual([1, 'check this', 5, false]);
  });
  it('counts, ranks and clears votes, never going below zero', () => {
    let page = addVote(addVote(addVote(base(), 'b', 1), 'b', 1), 'a', 1);
    expect(tally(page).map((t) => [t.name, t.votes])).toEqual([['Beta', 2], ['Alpha', 1]]);
    page = addVote(addVote(page, 'a', -1), 'a', -1);
    expect(tally(page).map((t) => t.name)).toEqual(['Beta']);
    expect(tally(clearVotes(page))).toEqual([]);
  });
  it('shows time as minutes and seconds', () => expect([formatClock(0), formatClock(75)]).toEqual(['0:00', '1:15']));
});
