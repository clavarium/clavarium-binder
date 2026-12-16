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
        if (!/addEventListener\('(pointerdown|touchstart|touchend)'/.test(line)) return;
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
