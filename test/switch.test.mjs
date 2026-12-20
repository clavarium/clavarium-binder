/* THE BINDERS AT SCALE (19-12, the owner, « comme les images »): narrow, the binder's title is a button « Binder · 12 in
   all / Courses ▾ » opening a sheet from below; wide, the tabs and « All ▾ » at their end open the SAME sheet. In it:
   a search from 8 binders, the recent ones, then all of them A to Z with their counts; « Close », Escape, the focus
   kept inside and given back, the page's Back closes it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { binderChoices, KEYS } from '../ui/binder-ui.js';

const UI = new URL('../ui/', import.meta.url);
const read = (name) => readFileSync(new URL(name, UI), 'utf8');
const NAMES = ['Courses', 'Projets maison', 'Priorités', 'Famille', 'Recettes de Mamie', 'Voiture', 'Santé', 'École des enfants', 'Impôts', 'abonnements'];
const lists = (n) => NAMES.slice(0, n).map((title, i) => ({ id: `l${i}`, title, count: i }));

test('few binders: no search, no recent part, all of them A to Z', () => {
    const c = binderChoices(lists(5), { recent: ['l3', 'l0'], lang: 'fr' });
    assert.equal(c.search, false);
    assert.deepEqual(c.recent, []);
    assert.deepEqual(c.all.map((l) => l.title), ['Courses', 'Famille', 'Priorités', 'Projets maison', 'Recettes de Mamie']);
});

test('8 binders and more: a search, the three last opened first (known ones only), then all of them A to Z, accents and case aside', () => {
    const c = binderChoices(lists(10), { recent: ['l3', 'gone', 'l0', 'l7', 'l5'], lang: 'fr' });
    assert.equal(c.search, true);
    assert.deepEqual(c.recent.map((l) => l.id), ['l3', 'l0', 'l7']);
    assert.deepEqual(c.all.map((l) => l.title), ['abonnements', 'Courses', 'École des enfants', 'Famille', 'Impôts', 'Priorités', 'Projets maison', 'Recettes de Mamie', 'Santé', 'Voiture']);
    assert.equal(c.all.length, 10, 'every binder once in « All »');
});

test('a search keeps the binders whose name has it, accents and case aside, and hides the recent part', () => {
    const c = binderChoices(lists(10), { recent: ['l3'], query: 'ECOLE', lang: 'fr' });
    assert.deepEqual(c.all.map((l) => l.title), ['École des enfants']);
    assert.deepEqual(c.recent, []);
    assert.deepEqual(binderChoices(lists(10), { query: 'zzz' }).all, []);
    assert.deepEqual(binderChoices(lists(10), { query: '  sant ' }).all.map((l) => l.title), ['Santé']);
});

test('its words, in English and French', () => {
    for (const k of ['binders-in-all', 'binders-n', 'binders-all', 'binders-recent', 'binders-find', 'binders-none', 'close']) assert.ok(KEYS.includes(k), k);
    const fr = JSON.parse(read('texts/fr.json'));
    assert.equal(fr['binders-in-all'], 'Classeur · {n} au total');
    assert.equal(fr['binders-all'], 'Tous');
    assert.equal(fr.close, 'Fermer');
});

test('one sheet for both: the title button (narrow) and « All ▾ » (wide) open it; a dialog that keeps the focus, closes on Escape and Back', () => {
    const ui = read('binder-ui.js');
    assert.doesNotMatch(ui, /class: 'binder-picker'/, 'the drop-down is gone');
    assert.match(ui, /class: 'binder-switch'[^\n]*'aria-haspopup': 'dialog'/, 'narrow: the title is a button');
    assert.match(ui, /class: 'binder-all'[^\n]*'aria-haspopup': 'dialog'/, 'wide: « All ▾ » after the tabs');
    assert.equal((ui.match(/openSheet\(/g) ?? []).length >= 3, true, 'both open the same sheet');
    assert.match(ui, /role: 'dialog', 'aria-modal': 'true'/);
    assert.match(ui, /'aria-current': l\.id === ui\.at \? 'true' : null/, 'the binder shown said, not by colour alone');
    assert.match(ui, /ui\.open === 'binders' && ui\.mode === 'list' \? 'binders'/, 'the page is told: its Back closes the sheet');
    assert.match(ui, /if \(ui\.open === 'binders'\) \{ ui\.open = null;/, 'go() and Escape close it');
    const css = read('binder-ui.css');
    assert.match(css, /@container \(max-width: 560px\) \{[^}]*\.binder-tabs, \.binder-all \{ display: none; \}/);
    assert.match(css, /\.binder-seg-icons/);
});

/* 20-12, the accessibility and one-hand reviews: counts said as cards, the search's result said, « Close » under the thumb,
   the binder shown marked ✓ wherever it is listed (Recent and All). */
test('the sheet speaks: « 3 fiches », the number found; « Fermer » at its foot; the binder shown ticked in both parts', () => {
    const ui = read('binder-ui.js');
    const sheet = ui.slice(ui.indexOf('function syncSheet('), ui.indexOf('// end of the sheet'));
    assert.match(sheet, /h\('small', \{ 'aria-hidden': 'true' \}, String\(l\.count \?\? ''\)\), h\('span', \{ class: 'binder-sr' \}, cardsWord\(l\.count\)\)/, 'a count read as cards');
    assert.match(sheet, /h\('p', \{ class: 'binder-sr', 'aria-live': 'polite' \}\)/, 'a polite live region');
    assert.match(sheet, /found\.textContent = q \? /, 'the number found said only while searching');
    assert.match(sheet, /find, body, h\('div', \{ class: 'binder-sheet-foot' \}, h\('button', \{ type: 'button', class: 'binder-sheet-close'/, '« Fermer » at the foot');
    assert.match(sheet, /l\.id === ui\.at \? h\('span', \{ class: 'binder-sheet-check', 'aria-hidden': 'true' \}, '✓'\) : null/, 'ticked, wherever it is listed');
    assert.match(sheet, /onclick: closeSheet \}\), panel\)/, 'a tap on the shade still closes it');
    const fr = JSON.parse(read('texts/fr.json')); const en = JSON.parse(read('texts/en.json'));
    assert.equal(fr['cards-n'], '{n} fiches'); assert.equal(fr['cards-1'], '1 fiche'); assert.equal(en['cards-n'], '{n} cards');
    assert.equal(fr['binders-found'], '{n} classeurs trouvés'); assert.equal(fr['binders-found-1'], '1 classeur trouvé');
    for (const k of ['cards-n', 'cards-1', 'binders-found', 'binders-found-1']) assert.ok(KEYS.includes(k), k);
    assert.match(read('binder-ui.css'), /\.binder-sr \{ position: absolute; width: 1px; height: 1px;/);
    assert.match(read('binder-ui.css'), /\.binder-sheet-foot \{[^}]*position: sticky; bottom: 0/);
});
