import { describe, expect, it } from 'vitest';
import { createDoc, createObj, textStyle } from '../src/model/factory';
import { applyDraft } from '../src/model/draft';
import * as cmd from '../src/store/commands';

describe('words typed but not yet placed', () => {
  const text = createObj('text', { x: 0, y: 0, width: 200, height: 26, text: textStyle() });

  it('comes back as a text box when the tab closed mid-sentence', () => {
    const doc = createDoc('d');
    const next = applyDraft(doc, { doc: doc.id, page: doc.activePageId, obj: text, content: 'half a note' })!;
    expect(next.pages[0].objects[text.id].text!.content).toBe('half a note');
  });

  it('updates an existing box, and ignores drafts for another project or with nothing typed', () => {
    const doc = createDoc('d');
    doc.pages[0] = cmd.addObj(doc.pages[0], { ...text, text: textStyle({ content: 'old' }) });
    const draft = { doc: doc.id, page: doc.activePageId, obj: text, content: 'new words' };
    expect(applyDraft(doc, draft)!.pages[0].objects[text.id].text!.content).toBe('new words');
    expect(applyDraft(doc, { ...draft, doc: 'other' })).toBeNull();
    expect(applyDraft(doc, { ...draft, content: '   ' })).toBeNull();
    expect(applyDraft(doc, { ...draft, content: 'old' })).toBeNull();
  });
});
