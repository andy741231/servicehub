// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { codeOf, differentSections, refuseTooBig, saveProblem, timeOf } from './saving';

const sections = [{ blocks: [{ id: 'small', type: 'text', content: { content: 'hi' } }, { id: 'big', type: 'text', content: { content: 'x'.repeat(6 * 1024 * 1024) } }] }];
const answer = (status, data = {}) => ({ code: 'ERR_BAD_REQUEST', response: { status, data } });

describe('a save that fails', () => {
  it('too big: noticed before it is sent, and says which block', () => {
    let error;
    try { refuseTooBig({ sections }); } catch (e) { error = e; }
    const problem = saveProblem(error, sections, () => 'Text');
    expect(problem).toMatchObject({ code: 'TOO_LARGE', retry: false, blockId: 'big' });
    expect(problem.text).toMatch(/It is 6 MB, and 5 MB is the most\. Most of it is in a Text block \(6 MB\)/);
    expect(saveProblem(answer(413, { code: 'TOO_LARGE' }), sections).blockId).toBe('big');
    expect(() => refuseTooBig({ sections: [] })).not.toThrow();
  });
  it('tries again only when that can help', () => {
    expect(saveProblem(new Error('x'), []).retry).toBe(true);
    expect(saveProblem(answer(500), []).retry).toBe(true);
    for (const status of [400, 401, 403, 404, 413, 422]) expect(saveProblem(answer(status), []).retry).toBe(false);
  });
  it('a deleted page can be kept as a template', () => expect(saveProblem(answer(404), []).template).toBe(true));
  it('speaks of the header and footer where it is about them', () => {
    const words = { this: 'the header and footer', either: 'the header or footer', the: 'the header and footer', it: 'they', them: 'them', is: 'are' };
    expect(saveProblem(answer(403), [], undefined, words).text).toBe('you may no longer change the header and footer. Ask an administrator.');
    expect(saveProblem(answer(400), [], undefined, words).text).toMatch(/^something in the header and footer can’t be saved/);
  });
  it('the code of an answer goes before the one of the request', () => {
    expect(codeOf(answer(409, { code: 'CHANGED' }))).toBe('CHANGED');
    expect(codeOf(answer(500))).toBe(null);
  });
  it('names the sections that differ, whatever their rows are called', () => {
    const of = (id, content) => ({ id, blocks: [{ id: `${id}b`, type: 'text', content: { content } }] });
    expect(differentSections([of('1', 'a'), of('2', 'b'), of('3', 'c')], [of('x', 'c'), of('y', 'a')])).toEqual([1]);
  });
  it('the time, with the day when it isn’t today', () => {
    const now = new Date(2026, 11, 23, 18);
    expect(timeOf(new Date(2026, 11, 23, 17, 5), now)).not.toMatch(/23/);
    expect(timeOf(new Date(2026, 11, 22, 17, 5), now)).toMatch(/22/);
    expect(timeOf(null)).toBe('');
  });
});
