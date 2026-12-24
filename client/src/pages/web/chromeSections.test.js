import { describe, expect, it } from 'vitest';
import { barColors, chromeOf, navOf, partsOf, withBarColors } from './chromeSections.js';

const same = (value) => JSON.stringify(value);
/** Saved and loaded again, as the server keeps it. */
const kept = (parts) => JSON.parse(same(chromeOf(parts)));

const OLD = {
  title: 'Grace',
  nav: [{ label: 'About', href: '/about' }],
  header: { logo: { text: 'Grace', subtitle: 'Houston' }, navigation: [], cta: { text: 'Visit', href: '/visit' }, styles: { textColor: '#111111', backgroundColor: '#fafafa' } },
  footer: { sections: [{ type: 'text', content: 'A church.' }, { type: 'contact-info', title: 'Visit us', address: '1 Main St' }], copyright: '© Grace', tagline: 'Come in.' },
};

describe('header and footer as two sections', () => {
  it('are called Header and Footer, and keep what they say from before they had blocks', () => {
    const [header, footer] = partsOf(OLD);
    expect([header.part, footer.part]).toEqual(['Header', 'Footer']);
    expect(navOf(header).content.logo).toMatchObject({ text: 'Grace', subtitle: 'Houston' });
    expect(navOf(header).content.ctas).toEqual([{ text: 'Visit', href: '/visit' }]);
    const words = footer.blocks.map((block) => block.content?.content || '').join('\n');
    for (const text of ['A church.', '1 Main St', '© Grace', 'Come in.']) expect(words).toContain(text);
    expect(footer.blocks.find((block) => block.type === 'link-list').content.links).toEqual([{ label: 'About', href: '/about' }]);
  });

  it('a footer nobody wrote in keeps the words visitors see there', () => {
    const words = (footer) => partsOf({ ...OLD, footer })[1].blocks.map((block) => block.content?.content || '').join('\n');
    for (const text of ['A local church for a changing city.', 'Sunday gatherings', '9:00 AM · 11:00 AM', 'Made for belonging.']) expect(words({ sections: [] })).toContain(text);
    expect(words(OLD.footer)).not.toMatch(/changing city|gatherings/);
  });

  it('are saved as they were loaded, to the letter', () => {
    const saved = kept(partsOf(OLD));
    expect(same(chromeOf(partsOf({ ...OLD, ...saved })))).toBe(same(saved));
    // Nothing is added to one nobody picked colors for: the site draws its own.
    expect(partsOf({ header: null, footer: null })[0].chrome.styles).toBeUndefined();
  });

  it('a footer keeps the width and the space at its sides you gave it', () => {
    const saved = kept(partsOf(OLD));
    const [section] = saved.footer.sections;
    expect(section.fluidConfig.contentWidth).toBe('medium');
    const { contentWidth, ...fluidConfig } = section.fluidConfig;
    const wide = { ...section, paddingLeft: 0, paddingRight: 0, fluidConfig: { ...fluidConfig, width: 'full' } };
    const [, footer] = partsOf({ ...saved, footer: { ...saved.footer, sections: [wide] } });
    expect([footer.paddingLeft, footer.paddingRight, footer.fluidConfig.contentWidth]).toEqual([0, 0, undefined]);
  });

  it('a header that lost its block, or has one button from before there were three, gets what belongs there', () => {
    const saved = kept(partsOf(OLD));
    const [section] = saved.header.sections;
    const [without] = partsOf({ ...saved, header: { ...saved.header, sections: [{ ...section, blocks: [] }] } });
    expect(navOf(without).content.logo.text).toBe('Grace');
    const { ctas, ...content } = section.blocks[0].content;
    const [single] = partsOf({ ...saved, header: { ...saved.header, sections: [{ ...section, blocks: [{ ...section.blocks[0], content: { ...content, cta: ctas[0] } }] }] } });
    expect(navOf(single).content).toMatchObject({ ctas });
    expect(navOf(single).content.cta).toBeUndefined();
  });
});

describe('their colors', () => {
  const [header, footer] = partsOf(OLD);

  it('one left to the site is none of your own', () => {
    expect(barColors(header)).toEqual({ background: '#fafafa', text: '#111111' });
    expect(barColors(footer)).toEqual({ background: undefined, text: undefined });
    expect(barColors({ ...footer, chrome: { styles: { backgroundColor: 'hsl(var(--surface-raised))', textColor: '' } } })).toEqual({ background: undefined, text: undefined });
  });

  it('a color on the header’s block lies over the bar’s, and becomes the bar’s with the first change', () => {
    const gold = { ...header, chrome: { ...header.chrome, styles: { backgroundColor: '#0f1c2e' } }, blocks: [{ ...navOf(header), style: { backgroundColor: '#b08a4a', color: '#eadfc9', paddingTop: 4 } }] };
    expect(barColors(gold)).toEqual({ background: '#b08a4a', text: '#eadfc9' });
    const next = { ...gold, ...withBarColors(gold, { textColor: '#152b45' }) };
    expect(next.chrome.styles).toEqual({ backgroundColor: '#b08a4a', textColor: '#152b45' });
    expect(navOf(next).style).toEqual({ paddingTop: 4 });
    expect(barColors({ ...next, ...withBarColors(next, { backgroundColor: undefined }) }).background).toBeUndefined();
  });
});
