import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeNavConfig, buildNav, sanitizeNavSettings, NAV_DEFAULT_SETTINGS } from '../../shared/webNav.js';
const row = (id, slug, title, extra = {}) => ({ id, slug, title, navLabel: null, href: null, parentId: null, order: 0, isPublished: true, hideFromNav: false, navConfig: null, ...extra });
test('legacy page-tree parity: labels, hrefs and nested children', () => {
  const nav = buildNav([row('home','home','Home'),row('about','about','About',{order:1}),row('team','team','Team',{parentId:'about'}),row('ceo','ceo','CEO',{parentId:'team'})]);
  assert.equal(nav[0].label,'Home'); assert.equal(nav[0].href,'/'); assert.equal(nav[1].children[0].href,'/team'); assert.equal(nav[1].children[0].children[0].href,'/ceo');
});
test('hidden or unpublished nodes prune their whole subtree', () => {
  const nav=buildNav([row('a','a','A'),row('b','b','B',{parentId:'a',hideFromNav:true}),row('c','c','C',{parentId:'b'}),row('d','d','D',{isPublished:false}),row('e','e','E',{parentId:'d'})]);
  assert.deepEqual(nav.map(x=>x.label),['A']); assert.equal(nav[0].children.length,0);
});
test('mega maps heading row without link plus promo', () => {
  const nav=buildNav([row('a','a','A',{navConfig:{display:'mega',promo:{imageUrl:'/x.png',title:'Promo',href:'/go'}}}),row('h','__heading_x','Explore',{parentId:'a'}),row('l','l','Link',{parentId:'h'})]);
  assert.equal(nav[0].mega.columns[0].heading.href,undefined); assert.equal(nav[0].mega.columns[0].links[0].href,'/l'); assert.equal(nav[0].mega.columns[1].type,'promo');
});
test('tabs chunks grandchildren into groups of six', () => {
  const rows=[row('a','a','A',{navConfig:{display:'tabs'}}),row('t','t','Tab',{parentId:'a'})];
  for(let i=0;i<7;i++) rows.push(row(`l${i}`,`l${i}`,`L${i}`,{parentId:'t',order:i}));
  const nav=buildNav(rows); assert.equal(nav[0].tabs[0].columns.length,2); assert.equal(nav[0].tabs[0].columns[1].links.length,1);
});
test('unsafe promo href and image produce validation errors without throwing', () => {
  const result=analyzeNavConfig({display:'mega',promo:{imageUrl:'javascript:bad',title:'X',href:'javascript:bad'}});
  assert.equal(result.config.promo.imageUrl,''); assert.equal(result.config.promo.href,''); assert.equal(result.errors.length,2);
});
test('a simple list keeps its stored promo card without showing it', () => {
  const { config, errors } = analyzeNavConfig({ display: 'flyout', promo: { title: 'Plan your visit', href: '/visit' } });
  assert.deepEqual(errors, []); assert.equal(config.promo.title, 'Plan your visit');
  const [item] = buildNav([row('a','a','A',{navConfig:config}),row('b','b','B',{parentId:'a'})]);
  assert.equal(item.display,'flyout'); assert.equal(item.mega,undefined); assert.equal(JSON.stringify(item).includes('Plan your visit'),false);
});
test('tabs carry their badge and description', () => {
  const nav=buildNav([row('a','a','A',{navConfig:{display:'tabs'}}),row('t','t','Tab',{parentId:'a',navConfig:{badge:{text:'New',tone:'accent'},description:'Hello'}}),row('l','l','L',{parentId:'t'})]);
  assert.equal(nav[0].tabs[0].badge.text,'New'); assert.equal(nav[0].tabs[0].description,'Hello');
});
test('an item keeps its settings at every level, and the menu uses the ones that count there', () => {
  const all = { display: 'mega', icon: 'star', badge: { text: 'New', tone: 'accent' }, description: 'Hello', newTab: true, promo: { imageUrl: '', eyebrow: '', title: 'Plan your visit', text: '', buttonText: '', href: '/visit' } };
  const { config, errors } = analyzeNavConfig(all);
  assert.deepEqual(errors, []); assert.deepEqual(config, all);
  const menu = (parentId) => buildNav([row('top','top','Top'), row('x','x','X',{parentId,order:1,navConfig:config}), row('y','y','Y',{parentId:'x'})]);
  const inBar = menu(null)[1];
  assert.equal(inBar.description, undefined); assert.equal(inBar.display, 'mega'); assert.equal(inBar.mega.columns[1].promo.title, 'Plan your visit');
  const [top] = menu('top');
  assert.equal(top.children[0].description, 'Hello'); assert.equal(top.children[0].badge.text, 'New');
  assert.equal(JSON.stringify(top).includes('mega'), false); assert.equal(JSON.stringify(top).includes('Plan your visit'), false);
});
test('settings sanitize whitelists values', () => {
  assert.deepEqual(sanitizeNavSettings({openOn:'click',panelWidth:'full',showViewAll:false}),{openOn:'click',panelWidth:'full',showViewAll:false});
  assert.deepEqual(sanitizeNavSettings({openOn:'x',panelWidth:'x'}),NAV_DEFAULT_SETTINGS);
});
