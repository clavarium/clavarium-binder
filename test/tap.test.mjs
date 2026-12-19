/* A TAP THAT MOVED A LITTLE (16-12, the owner): Binder's screen is pressed through Parley's kit (tapTolerant), where
   the page has it -- installed on its root, taken off with it -- so its bare 'click' is covered by itself. What could
   escape it fails here: something that acts at the press itself (pointerdown, touchstart, touchend) without saying
   why (tap-ok: ...) or being marked off (tap-exempt, data-tap="off"). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const UI = new URL('../ui/', import.meta.url);
const read = (name) => readFileSync(new URL(name, UI), 'utf8');
function unmarkedPresses(source) {
    const lines = source.split('\n'); const out = [];
    lines.forEach((line, i) => {
        if (!/addEventListener\('(pointerdown|touchstart|touchend|touchmove)'/.test(line)) return;
        const near = lines.slice(Math.max(0, i - 3), i + 1).join('\n');
        if (!/tap-ok:|tap-exempt|dataset\.tap = 'off'|data-tap', 'off'/.test(near)) out.push(`${i + 1}: ${line.trim().slice(0, 120)}`);
    });
    return out;
}

test('its screen installs the kit\'s tap on its root, takes it off with itself; no double-tap zoom on its buttons', () => {
    const ui = read('binder-ui.js');
    assert.match(ui, /const untaps = globalThis\.parleyKit\?\.tapTolerant\?\.\(root\) \?\? \(\(\) => \{\}\);/);
    assert.match(ui, /destroy\(\) \{ alive = false; untaps\(\);/);
    assert.match(read('binder-ui.css'), /\.binder :where\(button, \[role="button"\], \[role="tab"\]\) \{ touch-action: manipulation; \}/);
});

test('nothing acts at a press without saying why; the guard catches a new one', () => {
    for (const name of readdirSync(UI).filter((n) => n.endsWith('.js'))) assert.deepEqual(unmarkedPresses(read(name)), [], name);
    assert.equal(unmarkedPresses("b.addEventListener('pointerdown', go);").length, 1);
    assert.equal(unmarkedPresses("/* tap-ok: why */\nb.addEventListener('pointerdown', go);").length, 0);
});

/* A TAB DRAGGED WITH A FINGER (16-12, the owner's tablet): held, then moved, Chrome took the move for a pan of the
   strip and cancelled the pointer -- the drag died, and the swallow it left ate the next tap. */
test('a held tab is dragged, not panned; a cancel eats no later tap; a long press is no menu nor selection', () => {
    const ui = read('binder-ui.js');
    const dnd = ui.slice(ui.indexOf('function tabsDnd('), ui.indexOf('const top = () =>'));
    assert.match(dnd, /addEventListener\('touchmove', \(e\) => \{ if \(d\?\.ready && e\.cancelable\) e\.preventDefault\(\); \}, \{ passive: false \}\)/, 'the pan stopped once the hold is ready, never before');
    assert.match(dnd, /addEventListener\('pointercancel', clear\)/, 'a cancel clears, swallows nothing (no click follows it)');
    assert.match(dnd, /addEventListener\('pointerdown', \(e\) => \{[\s\S]*?clear\(\); swallow = false;/, 'a new press starts clean');
    assert.match(dnd, /addEventListener\('contextmenu', \(e\) => \{ if \(d && !d\.mouse\) e\.preventDefault\(\); \}\)/, 'a finger held: no menu; a mouse keeps its own');
    assert.match(read('binder-ui.css'), /\.binder-tabs \[role="tab"\] \{ -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; \}/);
    assert.equal(unmarkedPresses("t.addEventListener('touchmove', stop, { passive: false });").length, 1, 'a new touchmove must say why too');
});

test('a held card is dragged between columns the same way: no pan once ready, a cancel eats no tap, no menu', () => {
    const ui = read('binder-ui.js');
    const dnd = ui.slice(ui.indexOf('function columnsDnd('), ui.indexOf('function asColumns('));
    assert.match(dnd, /addEventListener\('touchmove', \(e\) => \{ if \(d\?\.ready && e\.cancelable\) e\.preventDefault\(\); \}, \{ passive: false \}\)/);
    assert.match(dnd, /addEventListener\('pointercancel', clear\)/);
    assert.match(dnd, /addEventListener\('pointerdown', \(e\) => \{[\s\S]*?clear\(\); swallow = false;/);
    assert.match(dnd, /addEventListener\('contextmenu', \(e\) => \{ if \(d && !d\.mouse\) e\.preventDefault\(\); \}\)/);
    assert.match(read('binder-ui.css'), /\.binder-cols \.binder-card \{ touch-action: pan-y; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; \}/);
});

test('a tab dragged keeps the tab\'s spacing outside the tabs ("Clients 0", not "Clients0"), and the binder\'s colours', () => {
    const ui = read('binder-ui.js');
    const dnd = ui.slice(ui.indexOf('function tabsDnd('), ui.indexOf('const top = () =>'));
    assert.match(dnd, /clone\.className = `\$\{d\.tab\.className\} binder-drag-clone binder-tab-clone`;[^\n]*themed\(clone, tabsEl\)/);
    const css = read('binder-ui.css');
    assert.match(css, /\.binder-tab-clone \{ display: inline-flex; align-items: center; gap: \.5em;/);
    assert.match(css, /\.binder-tab-clone small \{/);
});

/* A PINCH ON THE TREE (19-12, the owner's tablet): a tree shown whole stood still, and two fingers zoomed the PAGE. */
test('two fingers on a tree zoom the tree, whole or not, never the page; zoomed past whole, a finger moves it', () => {
    const ui = read('binder-ui.js');
    const cv = ui.slice(ui.indexOf('function canvas('), ui.indexOf('/* Who is in the middle (circle)'));
    assert.match(cv, /if \(pts\.size === 2 && v\) \{[^\n]*pinch = /, 'the pinch starts still or not');
    assert.ok(cv.indexOf('pts.size >= 2 && pinch') < cv.indexOf("if (vp.hasAttribute?.('data-still')) {"), 'the pinch is read before the still rule');
    assert.match(cv, /\['gesturestart', 'gesturechange'\]\) vp\.addEventListener\(t, \(e\) => e\.preventDefault\(\), \{ passive: false \}\)/);
    assert.match(cv, /addEventListener\('touchmove', \(e\) => \{ if \(e\.touches\.length > 1 && e\.cancelable\) e\.preventDefault\(\); \}, \{ passive: false \}\)/);
    assert.match(cv, /const stillCheck = \(\) => \{ if \(stillS !== null\) vp\.toggleAttribute\?\.\('data-still', v\.s <= stillS \* 1\.001\);/);
    assert.match(cv, /v\.s = s1; clamp\(\); apply\(\); rel\.view = v; stillCheck\(\); \};/, 'every zoom, fingers or buttons, says whether it stands still');
    assert.match(cv, /data-still'\) && !\(e\.ctrlKey \|\| e\.metaKey\)\)\) return;/, 'a trackpad pinch (ctrl+wheel) zooms the tree too');
});


/* #645: the undo of a link taken off shows its time going, and the page keeps room under it. */
test('the undo of a link stays ten seconds with a shrinking bar, picked up where it was across a repaint; never over the card\'s end', () => {
    const ui = read('binder-ui.js'); const css = read('binder-ui.css');
    assert.match(ui, /const UNDO_MS = 10_000;/);
    assert.match(ui, /class: 'binder-kin-undo-bar', 'aria-hidden': 'true', style: `animation-duration: \$\{UNDO_MS\}ms; animation-delay: -\$\{Math\.min\(UNDO_MS, Date\.now\(\) - \(ui\.undo\.at \?\? Date\.now\(\)\)\)\}ms`/);
    assert.match(css, /@keyframes binder-undo-time \{ from \{ transform: scaleX\(1\); \} to \{ transform: scaleX\(0\); \} \}/);
    assert.match(ui, /ui\.undo\?\.row === key \? \(placed = true, undo\) : null\);/, 'in its row, where the finger was');
    assert.match(ui, /placed \? null : undo, \.\.\.linked\);/, 'its row gone with it: under the heading, never lost');
    assert.match(css, /\.binder-kin-undo \{ position: relative; left: auto; bottom: auto; transform: none;/, 'over nothing');
    assert.match(ui, /const back = \(\) => \{ if \(stillS !== null\) fit\(\); else whole\(\); baseS = v\.s; stillCheck\(\); \};/, '⤢ brings a still tree back to its own still frame');
    assert.match(css, /\.binder-tree-vp\[data-zoomed\] \.binder-tree-back \{ display: block; \}/, 'zoomed in, a way back in sight');
});
