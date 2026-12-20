import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore, Refused, courseOf, courseAt as courseAtServer } from '../server/store.mjs';
import { seed } from '../server/templates.mjs';
import { keeper } from '../host/binder-host.mjs';
import { ask, asked, TOOLS, VERBS, ALIASES, DIGEST, listOf, SOURCE_RULE, TIME_RULE } from '../server/binder.mjs';
import { say, noSource, noDates, addNudges, matrixMissing } from '../host/binder-host.mjs';
import { stateLabel, blocks, toggled, inline, firstLine, rich, facts, isPicture, pictures, coverOf, imageOf, stateShown, canMatrix, score, trailOf, placeNames, spreadOf, courseAt, urgencyOf, importanceOf, notYet, lateOf, callingOf, MATRIX_AXES, KEYS, mount } from '../ui/binder-ui.js';
import { isPicture as storeIsPicture } from '../server/store.mjs';
import { DESCRIPTION_MAX, AGENT_LISTS_MAX, AGENT_LISTS_DEFAULT } from '../server/store.mjs';
import { run, read, HELP, helpOf } from '../bin/binder.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'binder-'));
const ME = { id: 'person:owner', kind: 'person', name: 'Owner' };
const BOT = { id: 'agent:site', kind: 'agent', name: 'Assistant · site' };
const OTHER = { id: 'agent:api', kind: 'agent', name: 'Assistant · api' };

test('a template seeds a list in its language; a gate is said', () => {
    const fr = seed('batches', 'fr');
    assert.equal(fr.title, 'Lots');
    assert.deepEqual(fr.states.map((s) => s.name), ['Proposé', 'Validé', 'En cours', 'Pour toi', 'Fait']);
    assert.equal(fr.states[1].gate, true);
    assert.throws(() => seed('nothing'), /no template/);
});

/* ADD ONLY (13-12): a list of reports every agent adds to; each sees only what it added, changes nothing; a person
   sees them all. */
test('add only: an agent adds, sees only its own records, changes none; a person sees all', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple', title: 'Reports' }, ME);
    s.grant(l.id, BOT.id, 'add', ME); s.grant(l.id, OTHER.id, 'add', ME);
    assert.equal(s.lists(BOT)[0].access, 'add');
    const mine = s.add(l.id, { title: 'parley ask hangs', description: 'twice today' }, BOT);
    const theirs = s.add(l.id, { title: 'docket remind refused' }, OTHER);
    assert.deepEqual(s.list(l.id, BOT).records.map((r) => r.id), [mine.id], 'only its own');
    assert.equal(s.lists(BOT)[0].count, 1, 'its own counted');
    assert.equal(s.record(mine.id, BOT).record.title, 'parley ask hangs');
    assert.throws(() => s.record(theirs.id, BOT), /no record/, 'never another agent\'s');
    assert.deepEqual(s.search('refused', BOT), [], 'not found by a search either');
    assert.throws(() => s.edit(mine.id, { title: 'x' }, BOT), /only add/);
    assert.throws(() => s.move(mine.id, 'done', BOT), /only add/);
    assert.throws(() => s.archive(mine.id, true, BOT), /only add/);
    assert.throws(() => s.note(mine.id, 'more', BOT), /only add/);
    assert.throws(() => s.add(l.id, { title: 'y', state: 'done' }, BOT), /only add/, 'added as new only');
    assert.throws(() => s.add(l.id, { title: 'y', owners: [OTHER.id] }, BOT), /only add/);
    assert.deepEqual(s.list(l.id, ME).records.map((r) => r.id).sort(), [mine.id, theirs.id].sort(), 'a person sees them all');
    assert.throws(() => s.grant(l.id, BOT.id, 'append', ME), /read, write, add/);
});

test('an agent sees only the lists it was given, and changes only those it may write', () => {
    const s = openStore(tmp());
    const dev = s.createList({ template: 'development' }, ME);
    const crm = s.createList({ template: 'customers' }, ME);
    assert.deepEqual(s.lists(BOT), []);
    s.grant(dev.id, BOT.id, 'read', ME);
    assert.deepEqual(s.lists(BOT).map((l) => l.id), [dev.id]);
    assert.throws(() => s.add(dev.id, { title: 'x' }, BOT), /not change it/);
    assert.throws(() => s.add(crm.id, { title: 'x' }, BOT), /no list/);
    s.grant(dev.id, BOT.id, 'write', ME);
    const r = s.add(dev.id, { title: 'Search in the news page', owners: [BOT.id] }, BOT);
    assert.equal(r.state, 'todo');
    assert.throws(() => s.record(r.id, OTHER), /no record/);
    assert.equal(s.lists(BOT)[0].grants, undefined, 'an agent does not see who else has access');
});

test('an agent proposes, a person approves; past the gate only what was approved', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'batches' }, ME);
    s.grant(l.id, BOT.id, 'write', ME);
    assert.throws(() => s.add(l.id, { title: 'x', state: 'approved' }, BOT), /only a person approves/);
    const r = s.add(l.id, { title: 'Dark mode' }, BOT);
    assert.throws(() => s.move(r.id, 'doing', BOT), /only a person approves/);
    assert.throws(() => s.approve(r.id, true, BOT), /only a person/);
    s.approve(r.id, true, ME);
    assert.equal(s.record(r.id, ME).record.state, 'approved');
    s.move(r.id, 'doing', BOT);
    s.move(r.id, 'done', BOT);
    assert.equal(s.record(r.id, BOT).record.state, 'done');
    s.approve(r.id, false, ME);
    const back = s.record(r.id, ME).record;
    assert.equal(back.state, 'proposed'); assert.equal(back.approved, undefined);
    assert.throws(() => s.move(r.id, 'doing', BOT), /only a person approves/);
});

test('fields, owners, due dates, notes and attachments are checked', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'customers' }, ME);
    const r = s.add(l.id, { title: 'Bakery', fields: { Website: 'https://example.com', phone: '0102' } }, ME);
    assert.deepEqual(r.fields, { site: 'https://example.com', phone: '0102' });
    assert.throws(() => s.edit(r.id, { fields: { site: 'example.com' } }, ME), /is a link/);
    assert.throws(() => s.edit(r.id, { fields: { color: 'red' } }, ME), /no field "color"/);
    assert.throws(() => s.edit(r.id, { due: 'tomorrow' }, ME), /due date/);
    s.edit(r.id, { due: '2026-11-04 09:00', owners: ['person:owner', 'person:owner'] }, ME);
    assert.deepEqual(s.record(r.id, ME).record.owners, ['person:owner']);
    s.note(r.id, 'Prefers calls in the morning.', ME);
    assert.throws(() => s.note(r.id, '   ', ME), /needs a text/);
    const other = s.add(l.id, { title: 'Florist' }, ME);
    s.attach(r.id, { kind: 'record', ref: `#${other.id}` }, ME);
    s.attach(r.id, { kind: 'message', ref: 'abc-123', title: 'They want online orders' }, ME);
    s.attach(r.id, { kind: 'commit', ref: 'clavarium:abc1234', title: 'The fix' }, ME);
    assert.equal(s.record(r.id, ME).record.attached.find((a) => a.kind === 'commit').ref, 'clavarium:abc1234', 'a commit is attached by repository:sha');
    assert.throws(() => s.attach(r.id, { kind: 'message', ref: 'abc-123' }, ME), /already/);
    assert.throws(() => s.attach(r.id, { kind: 'record', ref: r.id }, ME), /itself/);
    assert.throws(() => s.attach(r.id, { kind: 'link', ref: 'ftp://x' }, ME), /http/);
    assert.throws(() => s.attach(r.id, { kind: 'pigeon', ref: 'x' }, ME), /attach one of/);
    assert.equal(s.record(r.id, ME).record.attached.length, 3);
});

test('a mail and a calendar event attach by their Tether ref, each with a title the card shows', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple', title: 'Sujets' }, ME);
    const r = s.add(l.id, { title: 'Atelier datacraft' }, ME);
    const REF = 'mail:work-mail/CAF12%40example.org?in=INBOX&uid=7';
    s.attach(r.id, { kind: 'mail', ref: REF, title: 'RE: datacraft — alice@example.org — 28 oct.' }, ME);
    s.attach(r.id, { kind: 'event', ref: 'evt-9f3', title: 'Atelier datacraft — 10 nov. 14:00' }, ME);
    const got = s.record(r.id, ME).record.attached;
    assert.equal(got.find((a) => a.kind === 'mail').ref, REF, 'the mail keeps its Tether reference');
    assert.match(got.find((a) => a.kind === 'mail').title, /datacraft/, 'and the subject the card shows');
    assert.equal(got.find((a) => a.kind === 'event').ref, 'evt-9f3');
    assert.equal(got.length, 2);
});

test('a mail is attached by its reference or as a .eml file, never by its number; an old bare id kept is still read', () => {
    const dir = tmp();
    const s = openStore(dir);
    const l = s.createList({ template: 'simple', title: 'Sujets' }, ME);
    const r = s.add(l.id, { title: 'Devis' }, ME);
    assert.throws(() => s.attach(r.id, { kind: 'mail', ref: 'AAMkAGI2' }, ME), /a mail is attached by its ref, as Tether gives it/);
    assert.throws(() => s.attach(r.id, { kind: 'mail', ref: '42' }, ME), /not its number/);
    assert.throws(() => s.attach(r.id, { kind: 'mail', ref: 'mail:work-mail' }, ME), /by its ref/);
    s.attach(r.id, { kind: 'mail', ref: '/work/mails/devis.eml', title: 'Devis' }, ME);
    /* A reference too long with its hints: the hints go, the mail it names stays. */
    const long = `mail:work-mail/CAF12%40example.org?in=INBOX&uid=${'A'.repeat(1200)}`;
    s.attach(r.id, { kind: 'mail', ref: long }, ME);
    assert.ok(s.record(r.id, ME).record.attached.some((a) => a.ref === 'mail:work-mail/CAF12%40example.org'));
    /* A card from before: its bare id is kept and shown, as it was. */
    const state = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'));
    state.records[r.id].attached.push({ id: 'old-1', kind: 'mail', ref: 'AAMkAGI2', title: 'RE: old', at: new Date().toISOString(), by: ME.id });
    writeFileSync(join(dir, 'state.json'), JSON.stringify(state));
    const again = openStore(dir);
    assert.equal(again.record(r.id, ME).record.attached.find((a) => a.id === 'old-1').ref, 'AAMkAGI2');
});

test('a note is changed only by whoever wrote it, and the history says so', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple' }, ME);
    s.grant(l.id, BOT.id, 'write', ME);
    const r = s.add(l.id, { title: 'x' }, ME);
    const n = s.note(r.id, 'first', BOT);
    assert.throws(() => s.editNote(r.id, n.id, 'mine now', ME), /whoever wrote it/);
    s.editNote(r.id, n.id, 'second', BOT);
    const got = s.record(r.id, ME);
    assert.equal(got.record.notes[0].text, 'second');
    assert.ok(got.record.notes[0].edited);
    assert.deepEqual(got.history.map((h) => h.op), ['add', 'note', 'edit-note']);
});

test('deleted is deleted: the log keeps who and when, not what', () => {
    const dir = tmp();
    const s = openStore(dir);
    const l = s.createList({ template: 'people' }, ME);
    s.grant(l.id, BOT.id, 'write', ME);
    const r = s.add(l.id, { title: 'Jeanne Secret' }, ME);
    const keep = s.add(l.id, { title: 'Paul' }, ME);
    s.attach(keep.id, { kind: 'record', ref: r.id }, ME);
    assert.throws(() => s.delete(r.id, BOT), /archive it instead/);
    s.delete(r.id, ME);
    const log = readFileSync(join(dir, 'log.jsonl'), 'utf8');
    assert.equal(log.includes('Jeanne Secret'), false);
    assert.match(log, /"op":"delete"/);
    assert.equal(s.record(keep.id, ME).record.attached.length, 0, 'what pointed to it is taken off');
    assert.throws(() => s.record(r.id, ME), /no record/);
});

test('the store survives a restart, and a state.json that does not parse starts empty', () => {
    const dir = tmp();
    const a = openStore(dir);
    const l = a.createList({ template: 'roadmap', title: 'Roadmap 2027' }, ME);
    a.add(l.id, { title: 'Offline mode' }, ME);
    const b = openStore(dir);
    assert.equal(b.list('Roadmap 2027', ME).records[0].title, 'Offline mode');
    writeFileSync(join(dir, 'state.json'), '{not json');
    assert.deepEqual(openStore(dir).lists(ME), []);
});

test('editing a list: states that go send their records to the first state; one gate at most', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'development' }, ME);
    const r = s.add(l.id, { title: 'x', state: 'doing' }, ME);
    s.editList(l.id, { states: [{ name: 'Backlog' }, { name: 'Shipped', done: true }] }, ME);
    assert.equal(s.record(r.id, ME).record.state, 'backlog');
    assert.throws(() => s.editList(l.id, { states: [{ name: 'a', gate: true }, { name: 'b', gate: true }] }, ME), /one gate/);
    assert.throws(() => s.editList(l.id, { view: 'pie' }, ME), /a view is/);
    assert.throws(() => s.editList(l.id, { title: 'x' }, BOT), /rename a list/);
});

test('due records are said once per due time, not when done', () => {
    let t = Date.parse('2026-11-04T08:00:00');
    const s = openStore(tmp(), { now: () => t });
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Call back', due: '2026-11-04 09:00', owners: [BOT.id] }, ME);
    const done = s.add(l.id, { title: 'old', due: '2026-11-01', state: 'done' }, ME);
    assert.equal(s.due().length, 0);
    t = Date.parse('2026-11-04T09:01:00');
    assert.deepEqual(s.due().map((x) => x.record.id), [r.id]);
    assert.equal(s.due().length, 0);
    s.edit(r.id, { due: '2026-11-05' }, ME);
    t = Date.parse('2026-11-05T10:00:00');
    assert.equal(s.due().length, 1);
    assert.ok(done);
});

test('what is due: a date alone at 09:00 by the keeper\'s clock; not archived; kept across a restart', () => {
    const dir = tmp();
    let t = Date.parse('2026-11-04T08:59:00');
    const s = openStore(dir, { now: () => t });
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Renew', due: '2026-11-04', owners: [BOT.id] }, ME);
    const gone = s.add(l.id, { title: 'Put away', due: '2026-11-04' }, ME);
    s.archive(gone.id, true, ME);
    assert.equal(s.due().length, 0, 'not before 09:00');
    t = Date.parse('2026-11-04T09:00:00');
    const told = s.due();
    assert.deepEqual(told.map((x) => [x.record.id, x.list.title]), [[r.id, l.title]]);
    const again = openStore(dir, { now: () => t });
    assert.equal(again.due().length, 0, 'a restart does not say it again');
    again.edit(r.id, { due: '2026-11-06 14:30' }, ME);
    t = Date.parse('2026-11-06T14:29:00');
    assert.equal(again.due().length, 0);
    t = Date.parse('2026-11-06T14:30:00');
    assert.deepEqual(again.due().map((x) => x.record.id), [r.id], 'moved later: said again');
    const other = again.createList({ template: 'simple' }, ME);
    again.add(other.id, { title: 'In a list put away', due: '2026-11-01' }, ME);
    again.archiveList(other.id, true, ME);
    assert.equal(again.due().length, 0);
});

test('a lead reminder is said once, remindBefore days before the due, then the due time itself', () => {
    let t = Date.parse('2026-10-27T10:00:00');
    const s = openStore(tmp(), { now: () => t });
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Voyage à Paris', due: '2026-11-04 09:00', remindBefore: 7, owners: [BOT.id] }, ME);
    assert.equal(s.due().length, 0, 'before the lead moment: nothing');
    t = Date.parse('2026-10-28T09:00:00');     // due − 7 days
    assert.deepEqual(s.due().map((x) => [x.kind, x.days, x.record.id]), [['due-soon', 7, r.id]]);
    assert.equal(s.due().length, 0, 'the lead is said only once');
    t = Date.parse('2026-11-01T12:00:00');     // between lead and due
    assert.equal(s.due().length, 0, 'no second lead, and not yet due');
    t = Date.parse('2026-11-04T09:00:00');     // the due time
    assert.deepEqual(s.due().map((x) => x.kind), ['due']);
    assert.equal(s.due().length, 0, 'the due is said only once');
});

test('a lead re-arms when the due or the lead changes', () => {
    let t = Date.parse('2026-10-28T09:00:00');
    const s = openStore(tmp(), { now: () => t });
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Lead', due: '2026-11-04 09:00', remindBefore: 7, owners: [BOT.id] }, ME);
    const lead = () => s.due().filter((x) => x.kind === 'due-soon');
    assert.deepEqual(lead().map((x) => x.days), [7], '28 Oct = 4 Nov − 7');
    assert.equal(lead().length, 0, 'only once');
    s.edit(r.id, { due: '2026-11-10 09:00' }, ME);   // lead moves to 3 Nov
    t = Date.parse('2026-11-03T09:00:00');
    assert.deepEqual(lead().map((x) => x.days), [7], 'moved due: the lead is said afresh');
    s.edit(r.id, { remindBefore: 3 }, ME);            // lead moves to 7 Nov
    t = Date.parse('2026-11-07T09:00:00');
    assert.deepEqual(lead().map((x) => x.days), [3], 'changed lead: said afresh');
    s.edit(r.id, { remindBefore: 0 }, ME);            // lead removed
    t = Date.parse('2026-11-09T09:00:00');
    assert.equal(lead().length, 0, 'removed: never a lead again');
});

test('no lead without remindBefore; a lead is a whole number of days', () => {
    const t = Date.parse('2026-11-03T09:00:00');
    const s = openStore(tmp(), { now: () => t });
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Plain', due: '2026-11-04 09:00', owners: [BOT.id] }, ME);
    assert.equal(s.due().length, 0, 'no due-soon without remindBefore, and not yet due');
    assert.throws(() => s.edit(r.id, { remindBefore: 0.5 }, ME), /whole number/);
    assert.throws(() => s.edit(r.id, { remindBefore: -2 }, ME), /whole number/);
    s.edit(r.id, { remindBefore: 7 }, ME);
    assert.equal(s.record(r.id, ME).record.remindBefore, 7);
});

test('past the due time the lead window is gone: only the due is said', () => {
    const t = Date.parse('2026-11-05T09:00:00');     // already past the due
    const s = openStore(tmp(), { now: () => t });
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Late', due: '2026-11-04 09:00', remindBefore: 7, owners: [BOT.id] }, ME);
    assert.deepEqual(s.due().map((x) => [x.kind, x.record.id]), [['due', r.id]]);
    assert.equal(s.due().length, 0);
});

test('the keeper answers an agent through its folder, as the folder says who it is', async () => {
    const store = tmp(); const side = tmp();
    const k = keeper(store, { sides: () => [{ dir: side, who: BOT }] });
    const l = k.store.createList({ template: 'development' }, ME);
    k.store.grant(l.id, BOT.id, 'write', ME);
    const timer = setInterval(() => k.pump(), 20);
    try {
        const added = await ask(side, 'add', { list: 'Development', title: 'Search', owners: ['me'] }, { wait: 3000, every: 10 });
        assert.equal(added.ok, true, added.text);
        assert.match(added.text, /Added #1/);
        assert.deepEqual(k.store.record('1', ME).record.owners, [BOT.id]);
        assert.equal(k.store.record('1', ME).record.by, BOT.id);
        const shown = await ask(side, 'show', { list: l.id }, { wait: 3000, every: 10 });
        assert.match(shown.text, /To do:\n {2}#1 Search @agent:site/);
        const made = await ask(side, 'create-list', { template: 'batches' }, { wait: 3000, every: 10 });
        assert.equal(made.ok, true, made.text);
        assert.match(made.text, /^Made the list Batches \[batches\], yours to change: binder add batches "title"\.$/);
        const refused = await ask(side, 'create-list', { template: 'nothing' }, { wait: 3000, every: 10 });
        assert.equal(refused.ok, false);
        assert.match(refused.text, /made from a template/);
        const cli = await run(['note', '1', 'it', 'works'], { env: { BINDER_DIR: side }, wait: 3000 });
        assert.equal(cli.code, 0, cli.err);
        assert.equal(k.store.record('1', ME).record.notes[0].by.id, BOT.id);
    } finally { clearInterval(timer); }
});

test('the command line: an option it does not know is refused, --help never acts, nothing is asked', async () => {
    const side = tmp();
    const say = (...argv) => run(argv, { env: { BINDER_DIR: side }, wait: 100 });
    /* Until 0.1.67-next.1, "--owners me" was dropped and the card added with no owner. */
    let r = await say('add', 'L', 't', '--owners', 'me');
    assert.equal(r.code, 64);
    assert.match(r.err, /^binder add does not know --owners; did you mean --owner\? Usage: binder add LIST "title" \[/);
    assert.match(r.err, /More: binder add --help\.\n$/);
    assert.match((await say('add', 'L', 't', '--title', 'x')).err, /does not know --title \(it knows --description,/);
    assert.match((await say('edit', '3', '--state', 'done')).err, /binder move ID STATE/);
    assert.match((await say('show', 'L', '--mine=yes')).err, /--mine takes no value/);
    assert.match((await say('edit', '3', '--due', 'a', '--due', 'b')).err, /--due is given twice/);
    assert.match((await say('get', '3', '-x')).err, /binder get does not know -x \(it takes no option\)/);
    assert.match((await say('lists', 'extra')).err, /binder alone lists; it takes nothing else/);
    assert.match((await say('ad', 'L', 't')).err, /^Unknown: ad\. Did you mean add\?/);
    /* --help, -h, help VERB: that verb's help, exit 0, nothing asked -- even with every word of an add. */
    for (const argv of [['add', '--help'], ['add', 'L', 'title', '--owner', 'me', '-h'], ['help', 'add']]) assert.deepEqual(await say(...argv), { code: 0, out: helpOf('add'), err: '' }, argv.join(' '));
    for (const verb of [...Object.keys(VERBS), ...Object.keys(ALIASES)]) assert.equal((await say(verb, '--help')).out, helpOf(verb), verb);
    assert.equal((await say('--help')).out, `${HELP}\n`);
    assert.equal((await say('help')).out, `${HELP}\n`);
    assert.equal((await say('-h')).out, `${HELP}\n`);
    assert.equal(helpOf('list'), helpOf('show'));
    assert.equal(existsSync(join(side, 'asks.jsonl')), false, 'nothing was asked');
    /* After --, all is words: a title may start with "-", and say "--help". */
    assert.deepEqual(read(['add', 'L', '--', '-5 degrees', '--help'])[1].title, '-5 degrees --help');
    assert.equal((await say('add', 'L', '--', '-h')).code, 3, 'asked (nobody keeps it here), not helped');
});

test('the command line: every form of the help still read; lists as commas or again; --name=value; the other names', () => {
    /* Each form "binder --help" gave before the convention. */
    const forms = [
        [[], 'lists'], [['lists'], 'lists'], [['people'], 'people'], [['get', '#12'], 'get'], [['search', 'dark', 'mode'], 'search'],
        [['show', 'L', '--state', 'S', '--mine', '--archived', '--changed-since', '2026-11-04', '--quiet-for', '7'], 'show'],
        [['add', 'L', 'title', '--description', 'd', '--state', 'S', '--due', '2026-11-04', '--remind-before', '3', '--owner', 'me', '--note', 'n', '--field', 'a=1'], 'add'],
        [['edit', '3', '--title', 't', '--description', 'd', '--due', 'none', '--remind-before', 'none', '--repeat', '7', '--urgency-from', 'none', '--course', 'none', '--start', 'none', '--owner', 'me,person:x', '--field', 'a=1', '--cover', 'none'], 'edit'],
        [['move', '3', 'done', '--next', '2026-12-01'], 'move'], [['note', '3', 'a', 'fact'], 'note'], [['note', '3', '--delete', '2'], 'edit-note'],
        [['attach', '12', 'mail', 'mail:box/ID@example.com', 'Quote · Ann'], 'attach'], [['detach', '12', 'x'], 'detach'],
        [['archive', '3'], 'archive'], [['restore', '3'], 'archive'], [['new', 'batches', 'Lots'], 'create-list'], [['retype', 'L', 'priorities'], 'retype'],
        [['field', 'L', 'add', 'Born', 'date'], 'field'], [['field', 'L', 'remove', 'Born'], 'field'],
        [['archive-list', 'L'], 'archive-list'], [['restore-list', 'L'], 'archive-list'],
        [['columns', 'L', 'add', 'Review', '--after', 'doing'], 'columns'], [['columns', 'L', 'rename', 'Old', 'New'], 'columns'],
    ];
    for (const [argv, op] of forms) assert.equal(read(argv)[0], op, argv.join(' '));
    /* A list: commas, or the option again; both at once. */
    assert.deepEqual(read(['add', 'L', 't', '--owner', 'me', '--owner', 'person:x'])[1].owners, ['me', 'person:x']);
    assert.deepEqual(read(['add', 'L', 't', '--owner', 'me,person:x'])[1].owners, ['me', 'person:x']);
    assert.deepEqual(read(['edit', '3', '--owner=none'])[1].owners, []);
    assert.deepEqual(read(['add', 'L', 't', '--field', 'urgence=80', '--field', 'importance=70'])[1].fields, { urgence: '80', importance: '70' });
    assert.deepEqual(read(['add', 'L', 't', '--field', 'urgence=80,importance=70'])[1].fields, { urgence: '80', importance: '70' });
    assert.deepEqual(read(['add', 'L', 't', '--field', 'town=Paris, France'])[1].fields, { town: 'Paris, France' }, 'a comma in a value stays');
    assert.ok(read(['add', 'L', 't', '--field', 'nothing']).refused);
    assert.equal(read(['add', 'L', 't', '--description=a = b'])[1].description, 'a = b');
    /* The other names: list = show, new-list = new, --since = --changed-since. */
    assert.deepEqual(read(['list', 'L', '--since', '2026-11-04']), read(['show', 'L', '--changed-since', '2026-11-04']));
    assert.deepEqual(read(['new-list', 'batches']), read(['new', 'batches']));
    assert.deepEqual(read(['restore-list', 'L']), ['archive-list', { list: 'L', archived: false }]);
    assert.ok(read(['show', 'L', '--since', 'a', '--changed-since', 'b']).refused);
});

test('one help per verb: the MCP description is its text, and every option the command takes is in its help and its tool', () => {
    const camel = (o) => ({ '--field': 'fields', '--delete': 'delete' })[o] ?? o.slice(2).replace(/-(.)/g, (_, c) => c.toUpperCase());
    for (const tool of TOOLS) {
        const verb = Object.keys(VERBS).find((v) => VERBS[v].tool === tool.name);
        assert.ok(verb, tool.name);
        assert.equal(tool.description, VERBS[verb].text, tool.name);
        for (const option of Object.keys(VERBS[verb].options)) assert.ok(tool.inputSchema.properties[camel(option)], `${option} of ${verb} has no ${camel(option)} in the MCP tool ${tool.name}`);
    }
    for (const [verb, v] of Object.entries(VERBS)) {
        assert.ok(HELP.includes(v.short), `${verb} in binder --help`);
        for (const u of v.usage) assert.ok(HELP.includes(u), `${u} in binder --help`);
        for (const option of Object.keys(v.options)) assert.ok(helpOf(verb).includes(option), `${option} missing from binder ${verb} --help`);
        /* The parser takes those and no other. */
        for (const [option, kind] of Object.entries(v.options)) assert.doesNotMatch(read([verb, ...(kind === 'flag' ? [option] : [option, 'v'])]).refused ?? '', /does not know/, `${verb} ${option}`);
        assert.match(read([verb, '--surely-not', 'v']).refused, /does not know --surely-not/);
    }
    for (const option of ['--dir', '--help', '--version']) assert.ok(HELP.includes(option), option);
    for (const alias of Object.keys(ALIASES)) assert.ok(HELP.includes(`binder ${alias}`) || helpOf(alias).includes(`binder ${alias}`), alias);
});

test('MCP: lists as an array or with commas; the names the command uses; columns, fields and a note taken back', () => {
    assert.deepEqual(asked('add', { list: 'L', title: 't', owner: ['me', 'person:x'] })[1].owners, ['me', 'person:x']);
    assert.deepEqual(asked('add', { list: 'L', title: 't', owner: 'me, person:x' })[1].owners, ['me', 'person:x']);
    assert.deepEqual(asked('edit', { id: '1', owner: '' })[1].owners, []);
    assert.deepEqual(asked('edit', { id: '1', owner: [] })[1].owners, []);
    assert.deepEqual(listOf(['a', ' b ']), ['a', 'b']);
    assert.deepEqual(asked('new', { template: 'batches' }), asked('new-list', { template: 'batches' }));
    assert.deepEqual(asked('restore', { id: '3' }), ['archive', { id: '3', restore: true }]);
    assert.deepEqual(asked('restore-list', { list: 'L' }), ['archive-list', { list: 'L', archived: false }]);
    assert.equal(asked('show', { list: 'L', since: '2026-11-04' })[1].changedSince, '2026-11-04');
    assert.deepEqual(asked('note', { id: '3', delete: 2 }), ['edit-note', { id: '3', note: '2', text: '' }]);
    assert.deepEqual(asked('columns', { list: 'L', add: 'Review', after: 'doing' }), read(['columns', 'L', 'add', 'Review', '--after', 'doing']));
    assert.deepEqual(asked('columns', { list: 'L', rename: 'Old', to: 'New' }), read(['columns', 'L', 'rename', 'Old', 'New']));
    assert.deepEqual(asked('field', { list: 'L', add: 'Born', type: 'date' }), read(['field', 'L', 'add', 'Born', 'date']));
    assert.deepEqual(asked('field', { list: 'L', remove: 'Born' }), read(['field', 'L', 'remove', 'Born']));
    assert.equal(new Set(TOOLS.map((t) => t.name)).size, TOOLS.length, 'one name each');
});

test('the digest: three lines after a plain "binder", only when the session has not seen it', async () => {
    const store = tmp(); const side = tmp();
    const k = keeper(store, { sides: () => [{ dir: side, who: BOT }] });
    let first = true;
    const digest = () => { const was = first; first = false; return was; };
    assert.equal(DIGEST.split('\n').length, 3);
    const timer = setInterval(() => k.pump(), 20);
    try {
        const one = await run([], { env: { BINDER_DIR: side }, wait: 3000, digest });
        assert.equal(one.code, 0, one.err);
        assert.ok(one.out.endsWith(`\n\n${DIGEST}\n`), one.out);
        const two = await run([], { env: { BINDER_DIR: side }, wait: 3000, digest });
        assert.equal(two.out.includes('About binder'), false);
        const other = await run(['people'], { env: { BINDER_DIR: side }, wait: 3000, digest: () => true });
        assert.equal(other.out.includes('About binder'), false, 'only after the lists');
    } finally { clearInterval(timer); }
});

test('an agent makes a list from a template: given to it alone, to change; a few at most; it still never approves nor changes the list itself', async () => {
    const s = openStore(tmp());
    const mine = s.createList({ template: 'batches', title: 'Lots' }, BOT);
    assert.equal(mine.title, 'Lots');
    assert.deepEqual(mine.access, { [BOT.id]: 'write' });
    assert.equal(mine.by, BOT.id);
    assert.deepEqual(s.lists(BOT).map((l) => [l.id, l.access]), [[mine.id, 'write']]);
    assert.deepEqual(s.lists(OTHER), [], 'another agent does not see it');
    assert.equal(s.lists(ME).length, 1, 'a person sees it as any');
    const r = s.add(mine.id, { title: 'Fix diff line numbers' }, BOT);
    assert.throws(() => s.move(r.id, 'doing', BOT), /only a person approves/);
    assert.throws(() => s.editList(mine.id, { title: 'x' }, BOT), /rename a list/);
    assert.throws(() => s.grant(mine.id, OTHER.id, 'write', BOT), /only a person/);
    assert.throws(() => s.createList({ template: 'nothing' }, BOT), /made from a template/);
    for (let i = 0; i < AGENT_LISTS_MAX - 1; i++) s.createList({ template: 'simple' }, BOT);
    assert.throws(() => s.createList({ template: 'simple' }, BOT), new RegExp(`${AGENT_LISTS_MAX} lists made by you at most`));
    s.createList({ template: 'simple' }, OTHER);
    assert.equal(read(['new', 'batches', 'Lots', 'of', 'work'])[1].title, 'Lots of work');
    assert.deepEqual(read(['new', 'batches']), ['create-list', { template: 'batches', title: undefined }]);
    assert.ok(read(['new']).refused);
    assert.deepEqual(asked('new-list', { template: 'batches' }), ['create-list', { template: 'batches', title: undefined }]);
    assert.ok(TOOLS.some((x) => x.name === 'new-list'));
});

test('lists an agent may make: set by a person alone (0 to 50, 5 by default), kept, in the history, applied; 0 makes none', () => {
    const dir = tmp();
    const s = openStore(dir);
    assert.deepEqual(s.settings(BOT), { agentLists: AGENT_LISTS_DEFAULT, agentColumns: true, agentFields: false });
    assert.equal(AGENT_LISTS_DEFAULT, 5);
    assert.throws(() => s.editSettings({ agentLists: 9 }, BOT), /only a person changes the settings/);
    for (const bad of [-1, 51, 2.5, 'two', null, '']) assert.throws(() => s.editSettings({ agentLists: bad }, ME), /from 0 to 50/, String(bad));
    assert.equal(s.settings(ME).agentLists, 5, 'nothing refused was kept');
    assert.deepEqual(s.editSettings({ agentLists: 2 }, ME), { agentLists: 2, agentColumns: true, agentFields: false });
    assert.equal(openStore(dir).settings(ME).agentLists, 2, 'kept in the store');
    const line = readFileSync(join(dir, 'log.jsonl'), 'utf8').trim().split('\n').map((x) => JSON.parse(x)).find((x) => x.op === 'edit-settings');
    assert.deepEqual([line.by.id, line.change], [ME.id, { agentLists: 2 }], 'in the history');
    s.createList({ template: 'simple' }, BOT);
    const second = s.createList({ template: 'simple' }, BOT);
    assert.throws(() => s.createList({ template: 'simple' }, BOT), (e) => e instanceof Refused && /^2 lists made by you at most/.test(e.message), 'the number said');
    s.archiveList(second.id, true, ME);
    s.createList({ template: 'simple' }, BOT);
    s.createList({ template: 'simple' }, ME);
    s.editSettings({ agentLists: '0' }, ME);
    assert.throws(() => s.createList({ template: 'simple' }, OTHER), /set 0 lists an agent may make/);
    s.createList({ template: 'simple' }, ME);
    s.editSettings({ agentLists: 50 }, ME);
    s.createList({ template: 'simple' }, OTHER);
    /* Through the keeper: a person from the page, an agent from its folder. */
    const k = keeper(tmp());
    assert.deepEqual(k.act('edit-settings', { agentLists: 1 }, ME), { ok: true, text: 'Lists an agent may make: 1. Columns an agent may change: yes. Fields/type an agent may change: no.', data: { agentLists: 1, agentColumns: true, agentFields: false } });
    assert.equal(k.act('edit-settings', { agentLists: 7 }, BOT).ok, false);
    assert.equal(k.act('settings', {}, BOT).data.agentLists, 1);
    k.act('create-list', { template: 'simple' }, BOT);
    assert.match(k.act('create-list', { template: 'simple' }, BOT).text, /1 lists made by you at most/);
});

test('an ask too old is not done; nobody keeping says so, and nothing changed', async () => {
    const store = tmp(); const side = tmp();
    const k = keeper(store, { sides: () => [{ dir: side, who: BOT }] });
    const l = k.store.createList({ template: 'simple' }, ME);
    k.store.grant(l.id, BOT.id, 'write', ME);
    appendFileSync(join(side, 'asks.jsonl'), `${JSON.stringify({ id: 'old', at: new Date(Date.now() - 120_000).toISOString(), op: 'add', args: { list: l.id, title: 'late' } })}\n`);
    assert.equal(k.pump(), 1);
    assert.equal(k.store.list(l.id, ME).records.length, 0);
    assert.match(readFileSync(join(side, 'answers.jsonl'), 'utf8'), /too late/);
    const nobody = await run(['lists'], { env: { BINDER_DIR: tmp() }, wait: 200 });
    assert.equal(nobody.code, 3);
    assert.match(nobody.err, /nobody keeps this binder/);
});

test('the command line is read as the help says', () => {
    assert.deepEqual(read(['add', 'Batches', 'Dark', 'mode', '--owner', 'me', '--field', 'phone=01 02']),
        ['add', { list: 'Batches', title: 'Dark mode', state: undefined, due: undefined, owners: ['me'], note: undefined, description: undefined, fields: { phone: '01 02' } }]);
    assert.deepEqual(read(['edit', '3', '--due', 'none', '--owner', 'none']), ['edit', { id: '3', title: undefined, description: undefined, due: '', owners: [] }]);
    assert.equal(read(['edit', '3', '--remind-before', '7'])[1].remindBefore, '7');
    assert.equal(read(['edit', '3', '--remind-before', 'none'])[1].remindBefore, '', 'none clears the lead');
    assert.equal('remindBefore' in read(['edit', '3', '--due', 'none'])[1], false, 'no key without the flag');
    assert.equal(read(['add', 'Batches', 'Dark mode', '--description', 'The site in dark.\n- evenings'])[1].description, 'The site in dark.\n- evenings');
    assert.equal(read(['edit', '3', '--description', ''])[1].description, '', 'an empty description is said, to remove it');
    assert.ok(read(['edit', '3', '--description']).refused);
    assert.deepEqual(read([]), ['lists', {}]);
    assert.ok(read(['fly']).refused);
    assert.ok(read(['move', '3']).refused);
    assert.deepEqual(read(['archive', '12']), ['archive', { id: '12', restore: false }], 'archive is handled, not "not understood"');
    assert.deepEqual(read(['restore', '12']), ['archive', { id: '12', restore: true }], 'restore is the archive action with restore');
    assert.ok(read(['archive']).refused, 'archive needs an id');
    assert.ok(Refused);
});

test('a description: kept on add and edit, in the history, searched, removed when empty, refused when too long', () => {
    const dir = tmp();
    const s = openStore(dir);
    const l = s.createList({ template: 'batches' }, ME);
    s.grant(l.id, BOT.id, 'write', ME);
    const r = s.add(l.id, { title: 'Dark mode', description: '  The whole site in dark.\r\n\n\n\n- for **evenings**\u0007  \n' }, BOT);
    assert.equal(r.description, 'The whole site in dark.\n\n- for **evenings**', 'trimmed, blank lines folded, invisible characters out');
    assert.equal(s.add(l.id, { title: 'none', description: '   ' }, BOT).description, undefined);
    assert.deepEqual(s.search('evenings', BOT).map((x) => x.id), [r.id]);
    assert.deepEqual(s.list(l.id, ME, { text: 'whole site' }).records.map((x) => x.id), [r.id]);
    s.edit(r.id, { description: 'Only the settings page.' }, BOT);
    assert.equal(s.record(r.id, ME).record.description, 'Only the settings page.');
    assert.throws(() => s.edit(r.id, { description: 'x'.repeat(DESCRIPTION_MAX + 1) }, BOT), /4000 characters at most/);
    assert.throws(() => s.edit(r.id, { description: { text: 'x' } }, BOT), /a description is a text/);
    assert.equal(s.edit(r.id, { description: 'y'.repeat(DESCRIPTION_MAX) }, BOT).description.length, DESCRIPTION_MAX);
    s.edit(r.id, { description: '' }, BOT);
    assert.equal(s.record(r.id, ME).record.description, undefined);
    const changes = s.record(r.id, ME).history.map((x) => x.change);
    assert.equal(changes[0].description, 'The whole site in dark.\n\n- for **evenings**');
    assert.equal(changes[1].description, 'Only the settings page.');
    assert.equal(changes.at(-1).description, null);
    assert.equal(s.record(r.id, BOT).record.state, 'proposed', 'a description approves nothing');
    s.edit(r.id, { description: 'Secret plan' }, ME);
    s.delete(r.id, ME);
    assert.equal(readFileSync(join(dir, 'log.jsonl'), 'utf8').includes('Secret plan'), false, 'deleted is deleted, description too');
});

test('the keeper says a description: its first line in show, whole in get; the MCP tools take it', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'batches' }, ME);
    const r = s.add(l.id, { title: 'Dark mode', description: '- **The whole site** in dark.\nFor the evenings.' }, ME);
    s.add(l.id, { title: 'Bare' }, ME);
    const shown = say('show', s.list(l.id, ME));
    assert.match(shown, /#1 Dark mode\n {6}The whole site in dark\.\n {2}#2 Bare/);
    const got = say('get', s.record(r.id, ME));
    assert.match(got, /Description:\n {2}- \*\*The whole site\*\* in dark\.\n {2}For the evenings\./);
    assert.match(say('get', s.record('2', ME)), /No description yet: .*--description/);
    for (const name of ['add', 'edit']) assert.match(TOOLS.find((t) => t.name === name).inputSchema.properties.description.description, /for a person/);
    assert.equal(asked('add', { list: 'L', title: 't', description: 'd' })[1].description, 'd');
    assert.equal(asked('edit', { id: '1', description: '' })[1].description, '');
});

test('a description\'s list may hold boxes, ticked or not; a tick changes that one line of its text', () => {
    const text = 'Plan\n- [ ] first\n- [x] **second**\n- plain';
    assert.deepEqual(blocks(text)[1], { type: 'list', items: [[{ text: 'first' }], [{ bold: 'second' }], [{ text: 'plain' }]], checks: [{ on: false, line: 1 }, { on: true, line: 2 }, null] });
    assert.equal(toggled(text, 1), 'Plan\n- [x] first\n- [x] **second**\n- plain');
    assert.equal(toggled(text, 2), 'Plan\n- [ ] first\n- [ ] **second**\n- plain');
    assert.equal(toggled(text, 3), text, 'a line with no box is left as it is');
});

test('a description is read as a few blocks: paragraphs, lists, bold, http links; nothing else', () => {
    assert.deepEqual(blocks('One\ntwo\n\n- a\n* **b**\n\nend'), [
        { type: 'p', lines: [[{ text: 'One' }], [{ text: 'two' }]] },
        { type: 'list', items: [[{ text: 'a' }], [{ bold: 'b' }]], checks: [null, null] },
        { type: 'p', lines: [[{ text: 'end' }]] }]);
    assert.deepEqual(inline('see https://example.com/a. and [the doc](https://example.com/d)'), [
        { text: 'see ' }, { link: 'https://example.com/a', text: 'https://example.com/a' }, { text: '.' }, { text: ' and ' }, { link: 'https://example.com/d', text: 'the doc' }]);
    const hostile = '<img src=x onerror=alert(1)> [x](javascript:alert(1)) javascript:alert(1) **<b>**';
    const parts = inline(hostile);
    assert.equal(parts.some((x) => x.link), false, 'no link but http(s)');
    assert.equal(parts.map((x) => x.text ?? x.bold).join(''), '<img src=x onerror=alert(1)> [x](javascript:alert(1)) javascript:alert(1) <b>');
    assert.equal(firstLine('\n\n- **First** thing\nsecond'), 'First thing');
    assert.equal(firstLine(''), '');
});

test('a description is drawn element by element: hostile text stays text', () => {
    /* The smallest document the screen needs: elements, text nodes, attributes. */
    class Node { constructor() { this.childNodes = []; } append(...k) { this.childNodes.push(...k); } }
    class Text extends Node { constructor(t) { super(); this.data = t; } }
    class El extends Node {
        constructor(tag) { super(); this.tag = tag; this.attrs = {}; }
        setAttribute(k, v) { this.attrs[k] = String(v); }
        addEventListener() {}
        set innerHTML(_) { throw new Error('innerHTML used'); }
    }
    const was = { document: globalThis.document, Node: globalThis.Node };
    globalThis.Node = Node;
    globalThis.document = { createElement: (t) => new El(t), createTextNode: (t) => new Text(t) };
    try {
        const out = rich('<script>alert(1)</script> **<img src=x onerror=alert(1)>**\n- [go](https://example.com/?a="b") [no](javascript:alert(1))');
        const tags = []; const texts = []; const links = [];
        const walk = (n) => { if (n instanceof Text) texts.push(n.data); else { tags.push(n.tag); if (n.tag === 'a') links.push(n.attrs.href); n.childNodes.forEach(walk); } };
        walk(out);
        assert.deepEqual([...new Set(tags)].sort(), ['a', 'div', 'li', 'p', 'strong', 'ul']);
        assert.deepEqual(links, ['https://example.com/?a="b"']);
        assert.ok(texts.includes('<script>alert(1)</script> '));
        assert.ok(texts.includes('<img src=x onerror=alert(1)>'));
        assert.ok(texts.some((t) => t.includes('[no](javascript:alert(1))')));
    } finally { globalThis.document = was.document; globalThis.Node = was.Node; }
});

test('a card shows the fields set, on one line; empty fields are not there', () => {
    const l = seed('people', 'fr');
    assert.deepEqual(facts(l, { fields: {} }, 'fr'), [], 'nothing set, nothing said');
    const set = facts(l, { fields: { born: '1931-04-12', place: 'Saint-Aubin', photo: 'photos/a.jpg' } }, 'fr');
    assert.deepEqual(set.map((x) => x.id), ['born', 'place'], 'a photo is shown, not said');
    assert.match(set[0].text, /^Naissance\u202f: 12 avril 1931$/);
    assert.equal(set[1].text, 'Saint-Aubin', 'a text says itself');
    assert.deepEqual(facts(l, { fields: { place: '' } }, 'fr'), [], 'an empty value is not there');
    const crm = seed('customers', 'en');
    assert.deepEqual(facts(crm, { fields: { site: 'https://www.shop.example.com/about', phone: '0102' } }, 'en').map((x) => x.text), ['0102', 'shop.example.com']);
    const n = { fields: [{ id: 'm', name: 'Minutes', type: 'number' }] };
    assert.equal(facts(n, { fields: { m: 52 } }, 'en')[0].text, 'Minutes: 52');
});

test('a picture is known by its name; the cover is the one chosen, else the photo field, else the only one attached, else none', () => {
    for (const ok of ['photos/a.jpg', 'B.JPEG', 'x.png', 'x.webp', 'x.gif', 'x.jpg?v=2']) { assert.equal(isPicture(ok), true, ok); assert.equal(storeIsPicture(ok), true, ok); }
    for (const no of ['report.pdf', 'jpg', 'a.jpg.txt', '', undefined]) { assert.equal(isPicture(no), false, String(no)); assert.equal(storeIsPicture(no), false, String(no)); }
    const l = seed('people', 'en');
    const hook = (v) => `/pics/${v}`;
    const bare = { fields: {}, attached: [{ id: 'a1', kind: 'file', ref: 'notes.pdf' }, { id: 'a2', kind: 'link', ref: 'https://example.com/x.jpg' }] };
    assert.deepEqual(pictures(l, bare), [], 'a link or a pdf is no picture');
    assert.equal(imageOf(l, bare, hook), null, 'no picture: nothing put forward');
    const one = { fields: {}, attached: [{ id: 'w', kind: 'file', ref: 'photos/wedding.jpg' }] };
    assert.equal(imageOf(l, one, hook), '/pics/photos/wedding.jpg', 'the only picture is put forward');
    assert.equal(imageOf(l, one), null, 'without a hook, nothing');
    const two = { fields: { photo: 'portrait.png' }, attached: [{ id: 'w', kind: 'file', ref: 'photos/wedding.jpg' }] };
    assert.deepEqual(pictures(l, two).map((p) => p.key), ['field:photo', 'w']);
    assert.equal(coverOf(l, two).key, 'field:photo', 'none chosen: the photo field, a picture put there on purpose');
    const many = { fields: {}, attached: [{ id: 'w', kind: 'file', ref: 'a.jpg' }, { id: 'v', kind: 'file', ref: 'b.png' }] };
    assert.equal(coverOf(l, many), null, 'several attached, none chosen, no photo field: none');
    assert.equal(coverOf(l, { ...many, cover: 'v' }).key, 'v');
    assert.equal(imageOf(l, { ...two, cover: 'w' }, hook), '/pics/photos/wedding.jpg');
    assert.equal(imageOf(l, { ...two, cover: 'field:photo' }, hook), '/pics/portrait.png');
    assert.equal(coverOf(l, { ...many, cover: 'gone' }), null, 'a cover no longer there counts for nothing');
});

test('the state is shown only when it says something', () => {
    const at = (t, state) => stateShown(seed(t, 'en'), { state });
    assert.equal(at('simple', 'open'), false, 'open, where open is all a card is until done');
    assert.equal(at('simple', 'done'), true);
    assert.equal(at('people', 'open'), false);
    assert.equal(at('people', 'closed'), true);
    assert.equal(at('development', 'todo'), true, 'several states before done: each says where it is');
    assert.equal(at('customers', 'lead'), true);
    assert.equal(stateShown({ states: [{ id: 'open' }, { id: 'ok', gate: true }, { id: 'done', done: true }] }, { state: 'open' }), true, 'a gate is something to say');
});

test('the words: every key in both languages, none for an empty thing', () => {
    for (const lang of ['en', 'fr']) {
        const words = JSON.parse(readFileSync(new URL(`../ui/texts/${lang}.json`, import.meta.url)));
        assert.deepEqual(KEYS.filter((k) => !(k in words)), [], `${lang}: missing`);
        for (const k of ['nobody', 'no-due']) assert.equal(k in words, false, `${lang}: "${k}" says what is empty`);
        for (const op of ['add', 'edit', 'move', 'note', 'attach', 'detach', 'archive', 'restore']) assert.ok(words[`op-${op}`] && words[`op-${op}`] !== op, `${lang}: the history says ${op} in words`);
    }
});

test('a recurrent record never closes: a move to done reopens it and shifts its due; --next and no-rhythm too', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple', title: 'Fond' }, ME);
    const open = l.states.find((x) => !x.done).id;
    const doneId = l.states.find((x) => x.done).id;
    /* A rhythm of 14 days with a due: done -> reopened, due + 14 days. */
    const a = s.add(l.id, { title: 'Point bimensuel', due: '2026-11-04' }, ME);
    s.edit(a.id, { repeat: 14 }, ME);
    assert.equal(s.record(a.id, ME).record.repeat, 14);
    const moved = s.move(a.id, doneId, ME);
    assert.equal(moved.state, open, 'it reopens instead of closing');
    assert.equal(moved.due, '2026-11-18', 'its due is pushed one rhythm on');
    /* --next overrides the rhythm. */
    const m2 = s.move(a.id, doneId, ME, { next: '2026-12-01' });
    assert.equal(m2.state, open); assert.equal(m2.due, '2026-12-01');
    /* No fixed rhythm (repeat on): reopens, keeps its due, waits for a person to set the next. */
    const b = s.add(l.id, { title: 'Accompagnement', due: '2026-11-10' }, ME);
    s.edit(b.id, { repeat: 'on' }, ME);
    const mb = s.move(b.id, doneId, ME);
    assert.equal(mb.state, open); assert.equal(mb.repeat, true); assert.equal(mb.due, '2026-11-10', 'no rhythm: the due is left as is');
    /* Clearing recurrence makes done close again. */
    s.edit(b.id, { repeat: 'none' }, ME);
    assert.equal(s.record(b.id, ME).record.repeat, undefined);
    assert.equal(s.move(b.id, doneId, ME).state, doneId, 'once not recurrent, done closes');
});

test('show filters by activity: what changed since a day, and what is open but quiet for so long', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple', title: 'Suivi' }, ME);
    const doneId = l.states.find((x) => x.done).id;
    s.add(l.id, { title: 'Fresh today' }, ME);
    const b = s.add(l.id, { title: 'Open but quiet for weeks' }, ME);
    const c = s.add(l.id, { title: 'Done long ago' }, ME);
    /* Backdate two live records; close one, so "quiet" never catches what is done. */
    const recB = s.record(b.id, ME).record; recB.changed = '2020-01-01T00:00:00';
    const recC = s.record(c.id, ME).record; recC.changed = '2020-01-01T00:00:00'; recC.state = doneId;
    const titles = (opts) => s.list(l.id, ME, opts).records.map((r) => r.title).sort();
    assert.deepEqual(titles({}).length, 3, 'all three without a filter');
    assert.deepEqual(titles({ changedSince: '2999-01-01' }), [], 'nothing changed since the future');
    assert.deepEqual(titles({ changedSince: new Date(Date.now() - 86400000).toISOString().slice(0, 10) }), ['Fresh today'], 'only what moved since yesterday');
    assert.deepEqual(titles({ quietFor: 7 }), ['Open but quiet for weeks'], 'open and stale, not the fresh one, not the done one');
    assert.deepEqual(titles({ quietFor: 99999 }), [], 'quiet for longer than anything has existed: none');
});

test('retype gives a list another type additively: a simple list becomes a priorities matrix, records and states kept, fields only added', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple', title: 'Sujets', lang: 'fr' }, ME);
    const a = s.add(l.id, { title: 'Facturation' }, ME);
    const statesBefore = l.states.map((x) => x.id);
    assert.equal(canMatrix(l), false, 'a plain list is not yet a matrix');
    const out = s.retype(l.id, { template: 'priorities', lang: 'fr' }, ME);
    assert.equal(out.view, 'matrix');
    assert.deepEqual(out.fields.map((f) => f.id), ['urgence', 'importance', 'charge', 'delegabilite']);
    assert.ok(out.fields.every((f) => f.type === 'number'), 'the four scores are numbers');
    assert.equal(out.fields.find((f) => f.id === 'urgence').name, 'Urgence', 'in the page language');
    assert.deepEqual(out.states.map((x) => x.id), statesBefore, 'states are left as they were');
    assert.equal(s.record(a.id, ME).record.title, 'Facturation', 'every record is kept');
    assert.equal(canMatrix(out), true, 'now it can be a matrix');
    const again = s.retype(l.id, { template: 'priorities', lang: 'fr' }, ME);
    assert.equal(again.fields.length, 4, 'a second convert adds no duplicate fields');
    assert.throws(() => s.retype(l.id, { template: 'priorities' }, BOT), /not allowed an agent to change a list type/, 'an agent cannot change a list type');
    assert.throws(() => s.retype(l.id, { template: 'nope' }, ME), /no template/);
});

test('binder field add/remove: a person adds fields to an existing list and removes one, keeping the others', () => {
    const k = keeper(tmp());
    const l = k.act('create-list', { template: 'simple', title: 'Suivi' }, ME).data;
    k.act('field', { list: l.id, add: { name: 'Interlocuteurs', type: 'text' } }, ME);
    const r1 = k.act('field', { list: l.id, add: { name: 'Prochaine étape', type: 'text' } }, ME);
    assert.deepEqual(r1.data.fields.map((f) => f.name), ['Interlocuteurs', 'Prochaine étape']);
    const r2 = k.act('field', { list: l.id, remove: 'Interlocuteurs' }, ME);
    assert.deepEqual(r2.data.fields.map((f) => f.name), ['Prochaine étape']);
    assert.equal(k.act('field', { list: l.id, remove: 'Nope' }, ME).ok, false, 'removing an absent field is refused');
    /* The list named by its title, as the CLI is used ("binder field Lots add audit"): found, not a crash. */
    const m = k.act('create-list', { template: 'simple', title: 'Mes lots' }, ME).data;
    assert.notEqual(m.id, 'Mes lots');
    assert.deepEqual(k.act('field', { list: 'Mes lots', add: { name: 'Audit', type: 'text' } }, ME).data.fields.map((f) => f.name), ['Audit']);
    assert.equal(k.act('columns', { list: 'mes LOTS', add: 'Revue' }, ME).ok, true, 'the columns too');
    /* the CLI parses name and optional type (text by default) */
    assert.deepEqual(read(['field', 'L', 'add', 'Interlocuteurs'])[1], { list: 'L', add: { name: 'Interlocuteurs', type: 'text' } });
    assert.deepEqual(read(['field', 'L', 'add', 'Born', 'date'])[1], { list: 'L', add: { name: 'Born', type: 'date' } });
    assert.deepEqual(read(['field', 'L', 'remove', 'Born'])[1], { list: 'L', remove: 'Born' });
});

test('an agent reshapes a list (fields, view, type) only when a person turns agentFields on; even then it adds, never removes, retypes or renames away data', () => {
    const s = openStore(tmp());
    /* A list it made itself (15-11): its own to shape, even off -- only adding, as below. */
    const own = s.createList({ template: 'simple', title: 'Proches' }, BOT);
    assert.equal(s.editList(own.id, { fields: [{ name: 'Photo', type: 'photo' }] }, BOT).fields.length, 1, 'its own list: a field added');
    assert.equal(s.retype(own.id, { template: 'people' }, BOT).id, own.id, 'its own list: retyped');
    /* A list a person made and gave it: off by default, refused. */
    const l = s.createList({ template: 'simple', title: 'Suivi' }, ME);
    s.grant(l.id, BOT.id, 'write', ME);
    /* Off by default: the agent is refused. */
    assert.throws(() => s.retype(l.id, { template: 'priorities' }, BOT), /not allowed an agent to change a list type/);
    assert.throws(() => s.editList(l.id, { fields: [{ name: 'Note', type: 'number' }] }, BOT), /not allowed an agent to change the fields or the view/);
    /* The view it opens in is everyone's (19-12): the same right as its fields, never looser. */
    assert.throws(() => s.editList(l.id, { view: 'cards' }, BOT), /not allowed an agent to change the fields or the view/);
    /* A person turns it on. */
    s.editSettings({ agentFields: true }, ME);
    assert.equal(s.settings(BOT).agentFields, true);
    /* Now the agent may convert the list (additive matrix) and change its view. */
    const out = s.retype(l.id, { template: 'priorities' }, BOT);
    assert.equal(out.view, 'matrix');
    assert.deepEqual(out.fields.map((f) => f.id), ['urgence', 'importance', 'charge', 'delegabilite']);
    assert.equal(s.editList(l.id, { view: 'list' }, BOT).view, 'list');
    const kept = out.fields.map((f) => ({ id: f.id, name: f.name, type: f.type }));
    /* It still never removes a field, changes a type, or renames the list (data stays). */
    assert.throws(() => s.editList(l.id, { fields: kept.slice(1) }, BOT), /does not remove one/);
    assert.throws(() => s.editList(l.id, { fields: kept.map((f, i) => (i === 0 ? { ...f, type: 'text' } : f)) }, BOT), /does not change a field's type/);
    assert.throws(() => s.editList(l.id, { title: 'x' }, BOT), /rename a list/);
    /* But it may add a field (keeping the others). */
    assert.equal(s.editList(l.id, { fields: [...kept, { name: 'Extra', type: 'text' }] }, BOT).fields.length, 5, 'it may add a field');
});

test('the matrix: the priorities template seeds the four scores, canMatrix needs the two axes, score clamps to 0..100', () => {
    const p = seed('priorities', 'fr');
    assert.equal(p.view, 'matrix');
    assert.deepEqual(p.fields.map((f) => f.id), ['urgence', 'importance', 'charge', 'delegabilite']);
    assert.ok(p.fields.every((f) => f.type === 'number'), 'the four scores are numbers');
    assert.equal(p.fields.find((f) => f.id === 'urgence').name, 'Urgence');
    assert.deepEqual([MATRIX_AXES.x, MATRIX_AXES.y], ['urgence', 'importance']);
    assert.equal(canMatrix(p), true);
    assert.equal(canMatrix(seed('customers')), false, 'a list without the two number axes does not offer the matrix');
    assert.equal(canMatrix({ fields: [{ id: 'urgence', type: 'text' }, { id: 'importance', type: 'number' }] }), false, 'an axis that is not a number does not count');
    assert.equal(score({ fields: { urgence: 72 } }, 'urgence'), 72);
    assert.equal(score({ fields: { urgence: '80' } }, 'urgence'), 80, 'a number written as text is read');
    assert.equal(score({ fields: { urgence: 140 } }, 'urgence'), 100, 'clamped high');
    assert.equal(score({ fields: { urgence: -5 } }, 'urgence'), 0, 'clamped low');
    assert.equal(score({ fields: {} }, 'urgence'), null, 'not set is unplaced');
    assert.equal(score({ fields: { urgence: 'soon' } }, 'urgence'), null, 'not a number is unplaced');
});

test('the matrix view: placed cards become bubbles at their scores, the rest wait to be placed, a bubble opens its card', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; this.style = { props: {}, setProperty(k, v) { this.props[k] = String(v); } }; }
        setAttribute(k, v) { this.attrs[k] = String(v); } set className(v) { this.attrs.class = String(v); } get className() { return this.attrs.class ?? ''; }
        addEventListener(k, f) { this.on[k] = f; } focus() {} setSelectionRange() {} querySelector() { return null; } }
    const all = (n, f, out = []) => { if (n instanceof El && f(n)) out.push(n); for (const c of n.childNodes ?? []) all(c, f, out); return out; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    try {
        const k = keeper(tmp());
        const prio = k.act('create-list', { template: 'priorities', title: 'Priorités', lang: 'fr' }, ME).data;
        const a = k.act('add', { list: prio.id, title: 'Ship billing', fields: { urgence: 80, importance: 70, charge: 40, delegabilite: 10 } }, ME).data;
        k.act('add', { list: prio.id, title: 'Tidy docs', fields: { urgence: 20, importance: 30 } }, ME);
        k.act('add', { list: prio.id, title: 'Someday idea' }, ME); // no axes -> to place
        const root = new El('div');
        const b = mount(root, { call: async (op, args) => k.act(op, args, ME), lang: 'fr' });
        await settle();
        const dots = all(root, (e) => (e.attrs.class ?? '') === 'binder-dot' || (e.attrs.class ?? '') === 'binder-dot has-gauge');
        assert.equal(dots.length, 2, 'two cards carry both axes -> two bubbles');
        const wrapA = all(root, (e) => (e.attrs.class ?? '') === 'binder-dot-wrap' && e.attrs['data-record'] === a.id)[0];
        assert.ok(wrapA, 'the card with both axes is placed as a bubble');
        assert.equal(wrapA.style.props.left, '80%'); assert.equal(wrapA.style.props.bottom, '70%');
        const chips = all(root, (e) => (e.attrs.class ?? '').includes('binder-unplaced-chip'));
        assert.equal(chips.length, 1, 'the card with no scores waits to be placed');
        assert.ok(all(root, (e) => e.attrs['data-view'] === 'matrix').length, 'the matrix view is offered on a list that carries the axes');
        const move = all(root, (e) => (e.attrs.class ?? '').includes('binder-move-btn'))[0];
        assert.ok(move && move.attrs['aria-pressed'] === 'false', 'points can be moved, in a mode that starts off (#174)');
        /* A tap on the point fills the side panel with its summary (not a box over the points). */
        assert.ok(all(root, (e) => (e.attrs.class ?? '') === 'binder-side-hint').length, 'the panel invites a tap');
        const dotA = all(wrapA, (e) => (e.attrs.class ?? '').split(' ')[0] === 'binder-dot')[0];
        dotA.on.click({ stopPropagation() {}, currentTarget: { closest: () => wrapA } });
        const openBtn = all(root, (e) => e.attrs.class === 'binder-pop-open')[0];
        openBtn.on.click();
        await settle();
        assert.equal(b.state.mode, 'record', 'the bubble\'s summary opens its card to score it');
        b.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('a note, a title or a field longer than kept is refused, never cut in the middle (#51)', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'priorities' }, ME);
    const r = s.add(l.id, { title: 'Ship it' }, ME);
    assert.throws(() => s.note(r.id, 'n'.repeat(2001), ME), /2001 characters; 2000 at most -- nothing was changed/);
    assert.throws(() => s.add(l.id, { title: 't'.repeat(201) }, ME), /nothing was changed/);
    assert.throws(() => s.edit(r.id, { title: 't'.repeat(201) }, ME), /nothing was changed/);
    assert.throws(() => s.edit(r.id, { fields: { urgence: '9'.repeat(1001) } }, ME), /nothing was changed/);
    assert.equal(s.record(r.id, ME).record.title, 'Ship it', 'the refused edit changed nothing');
    assert.equal(s.note(r.id, 'A short note.', ME).text, 'A short note.', 'within the limit, kept whole');
});

test('the cover: set by a person or an agent, a picture only, gone with its picture', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'people' }, ME);
    s.grant(l.id, BOT.id, 'write', ME);
    const r = s.add(l.id, { title: 'Jeanne', fields: { photo: 'portrait.jpg' } }, ME);
    const w = s.attach(r.id, { kind: 'file', ref: 'photos/wedding.jpg' }, ME);
    const pdf = s.attach(r.id, { kind: 'file', ref: 'letter.pdf' }, ME);
    s.edit(r.id, { cover: 'photos/wedding.jpg' }, BOT);
    assert.equal(s.record(r.id, ME).record.cover, w.id, 'by its ref, by an agent');
    assert.throws(() => s.edit(r.id, { cover: pdf.id }, ME), /is a picture/);
    assert.throws(() => s.edit(r.id, { cover: 'nothing.jpg' }, ME), /picture attached/);
    s.edit(r.id, { cover: 'Photo' }, ME);
    assert.equal(s.record(r.id, ME).record.cover, 'field:photo', 'a photo field, by its name');
    s.edit(r.id, { fields: { photo: '' } }, ME);
    assert.equal(s.record(r.id, ME).record.cover, undefined, 'the field emptied, the cover goes');
    assert.throws(() => s.edit(r.id, { cover: 'photo' }, ME), /is empty/);
    s.edit(r.id, { cover: w.id }, ME);
    s.detach(r.id, w.id, ME);
    assert.equal(s.record(r.id, ME).record.cover, undefined, 'the picture detached, the cover goes');
    s.edit(r.id, { cover: '' }, ME);
    assert.deepEqual(read(['edit', '7', '--cover', 'photos/a.jpg']), ['edit', { id: '7', title: undefined, description: undefined, due: undefined, owners: undefined, cover: 'photos/a.jpg' }]);
    assert.equal(read(['edit', '7', '--cover', 'none'])[1].cover, '');
    assert.equal(asked('edit', { id: '1', cover: 'a.jpg' })[1].cover, 'a.jpg');
    assert.ok(TOOLS.find((t) => t.name === 'edit').inputSchema.properties.cover);
});

test('the screen opens one record from elsewhere on the page (a list beside a chat): its list, then it; a record it cannot see, not', async () => {
    /* A document just big enough for the screen to be drawn: elements, text, events kept and ignored. */
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; } setAttribute(k, v) { this.attrs[k] = String(v); } addEventListener() {} focus() {} setSelectionRange() {} querySelector() { return null; } }
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    try {
        const k = keeper(tmp());
        const batches = k.act('create-list', { template: 'batches' }, ME).data;
        k.act('create-list', { template: 'customers' }, ME);
        const hidden = k.act('create-list', { template: 'simple', title: 'Kept apart' }, ME).data;
        const one = k.act('add', { list: batches.id, title: 'Fix diff line numbers' }, ME).data;
        const apart = k.act('add', { list: hidden.id, title: 'Not shown here' }, ME).data;
        const root = new El('div');
        /* The page shows two lists of three, the first one at first. */
        const b = mount(root, { call: async (op, args) => { const r = k.act(op, args, ME); if (op === 'lists' && r.ok) r.data = r.data.filter((l) => l.id !== hidden.id); return r; } });
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(b.state.mode, 'list');
        assert.equal(await b.open(one.id), true);
        assert.deepEqual(b.state, { at: batches.id, mode: 'record' });
        assert.match(root.textContent, /Fix diff line numbers/);
        assert.equal(await b.open(apart.id), false, 'a list the page does not show is not opened');
        assert.equal(await b.open('999'), false);
        assert.deepEqual(b.state, { at: batches.id, mode: 'record' }, 'what was shown stays');
        assert.doesNotMatch(root.textContent, /no such|not found/i, 'and nothing is said of it');
        b.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('the screen says where it is (a card, a binder, its settings) when a person goes there; the page takes its "‹" and walks it back with go(), said to no one', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; } setAttribute(k, v) { this.attrs[k] = String(v); } addEventListener(k, f) { this.on[k] = f; } focus() {} setSelectionRange() {} querySelector() { return null; } }
    const find = (n, f) => { if (n instanceof El && f(n)) return n; for (const c of n.childNodes ?? []) { const x = find(c, f); if (x) return x; } return null; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    try {
        const k = keeper(tmp());
        const batches = k.act('create-list', { template: 'batches' }, ME).data;
        const clients = k.act('create-list', { template: 'customers', title: 'Clients' }, ME).data;
        const one = k.act('add', { list: batches.id, title: 'Fix diff line numbers' }, ME).data;
        const alice = k.act('add', { list: clients.id, title: 'Alice' }, ME).data;
        const root = new El('div');
        const said = []; let taken = true;
        const b = mount(root, { call: async (op, args) => k.act(op, args, ME), onPlace: (p) => said.push(p), onBack: () => taken });
        await settle();
        assert.deepEqual(said, [{ list: batches.id, card: null, page: 'list', from: null }], 'where it opened, once drawn');
        /* A person taps a row: a card, said. */
        find(root, (e) => e.attrs['data-record'] === one.id && e.on.click).on.click();
        await settle();
        assert.deepEqual(said.at(-1), { list: batches.id, card: one.id, page: 'card', from: null });
        assert.equal(find(root, (e) => e.attrs['data-act'] === 'back').textContent, '‹Batches', 'its way back names its binder');
        /* Its "‹", taken by the page: nothing moves until the page says where. */
        find(root, (e) => e.attrs['data-act'] === 'back').on.click();
        await settle();
        assert.equal(b.place.page, 'card');
        const n = said.length;
        assert.equal(await b.go({ list: batches.id }), true);
        assert.equal(b.place.page, 'list');
        assert.equal(said.length, n, 'go() is said to no one');
        /* Another binder, a person's tap: said. Its card opened by the page, from elsewhere: its "‹" names that. */
        find(root, (e) => e.attrs['data-list'] === clients.id).on.click();
        await settle();
        assert.deepEqual(said.at(-1), { list: clients.id, card: null, page: 'list', from: null });
        assert.equal(await b.open(one.id, { from: 'Chat' }), true);
        assert.deepEqual(said.at(-1), { list: batches.id, card: one.id, page: 'card', from: 'Chat' });
        assert.equal(find(root, (e) => e.attrs['data-act'] === 'back').textContent, '‹Chat');
        /* Not taken by the page: one level up, said. */
        taken = false;
        find(root, (e) => e.attrs['data-act'] === 'back').on.click();
        await settle();
        assert.deepEqual(said.at(-1), { list: batches.id, card: null, page: 'list', from: null });
        assert.equal(b.back(), false, 'at the top');
        /* The page's place after a reload: there at once, said once. */
        b.destroy();
        const again = []; const root2 = new El('div');
        const c = mount(root2, { call: async (op, args) => k.act(op, args, ME), place: { list: clients.id, card: alice.id }, onPlace: (p) => again.push(p) });
        await settle();
        assert.deepEqual(again, [{ list: clients.id, card: alice.id, page: 'card', from: null }]);
        assert.match(root2.textContent, /Alice/);
        assert.equal(c.back(), true);
        await settle();
        assert.deepEqual(again.at(-1), { list: clients.id, card: null, page: 'list', from: null });
        c.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('in a tile the description wraps and is clamped, so a long one does not run over the next tile', () => {
    const css = readFileSync(new URL('../ui/binder-ui.css', import.meta.url), 'utf8');
    const rule = css.split('\n').find((l) => l.trim().startsWith('.binder-face .binder-sub'));
    assert.ok(rule, 'the tile description has its own rule');
    /* The row view sets white-space: nowrap; the tile must reset it or the two-line clamp cannot wrap. */
    assert.match(rule, /white-space:\s*normal/, 'the tile description wraps');
    assert.match(rule, /-webkit-line-clamp:\s*2/, 'and is held to two lines');
    assert.match(rule, /overflow:\s*hidden/);
    /* A long title is held too, so a tile stays tidy whatever the title and the text. */
    const title = css.split('\n').find((l) => l.trim().startsWith('.binder-face b'));
    assert.ok(title && /-webkit-line-clamp:\s*3/.test(title) && /overflow-wrap:\s*anywhere/.test(title), 'the tile title wraps and is clamped to three lines');
});

test('a record shows its number before the title, faint, so a person can name it (binder-num)', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; } setAttribute(k, v) { this.attrs[k] = String(v); } get className() { return this.attrs.class ?? ''; } set className(v) { this.attrs.class = String(v); } addEventListener(k, f) { this.on[k] = f; } focus() {} setSelectionRange() {} querySelector() { return null; } }
    const find = (n, f) => { if (n instanceof El && f(n)) return n; for (const c of n.childNodes ?? []) { const x = find(c, f); if (x) return x; } return null; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    try {
        const k = keeper(tmp());
        const list = k.act('create-list', { template: 'batches' }, ME).data;
        const one = k.act('add', { list: list.id, title: 'Fix diff line numbers' }, ME).data;
        const root = new El('div');
        const b = mount(root, { call: async (op, args) => k.act(op, args, ME) });
        await settle();
        const numbered = find(root, (e) => (e.attrs.class ?? '').split(' ').includes('binder-num'));
        assert.ok(numbered, 'a record shows its number');
        assert.equal(numbered.textContent, `#${one.id}`, 'the number, with a #');
        /* It sits in the same title line, before the title. */
        const bold = find(root, (e) => e.tag === 'b' && e.textContent.includes('Fix diff line numbers'));
        assert.ok(bold && bold.textContent.startsWith(`#${one.id}`), 'the number comes before the title');
        b.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('an agent archives and restores a list it made, but not one it did not; a person archives any; archived lists do not count', () => {
    const s = openStore(tmp());
    const mine = s.createList({ template: 'simple', title: 'Mine' }, BOT);
    const theirs = s.createList({ template: 'simple', title: 'Theirs' }, ME);
    s.archiveList(mine.id, true, BOT);
    assert.equal(s.lists(ME).find((l) => l.id === mine.id)?.archived, true);
    s.archiveList(mine.id, false, BOT);
    assert.equal(s.lists(ME).find((l) => l.id === mine.id)?.archived, undefined);
    /* not its own, and no access: refused */
    assert.throws(() => s.archiveList(theirs.id, true, BOT), /no list|a person/);
    /* a person archives any it can see */
    s.archiveList(mine.id, true, ME);
    assert.equal(s.lists(ME).find((l) => l.id === mine.id)?.archived, true);
    /* mine is archived, so it does not count: the agent can still make active lists up to its cap */
    assert.doesNotThrow(() => { for (let i = 0; i < 4; i++) s.createList({ template: 'simple', title: `L${i}` }, BOT); });
});

test('an agent may add and rename columns, never remove one or touch the gate; a person can turn it off', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'batches' }, ME);          // a list with a gate
    s.grant(l.id, BOT.id, 'write', ME);
    const cols = () => s.lists(BOT).find((x) => x.id === l.id).states;
    const copy = () => cols().map((x) => ({ id: x.id, name: x.name, ...(x.gate ? { gate: true } : {}), ...(x.done ? { done: true } : {}) }));
    const gateId = cols().find((x) => x.gate).id;

    /* add a plain column at the front: allowed */
    let next = copy(); next.unshift({ name: 'À valider' });
    s.editList(l.id, { states: next }, BOT);
    assert.ok(cols().some((x) => x.name === 'À valider'), 'the agent added a column');

    /* rename a column: allowed */
    next = copy(); next[0] = { ...next[0], name: 'Idées' };
    s.editList(l.id, { states: next }, BOT);
    assert.equal(cols()[0].name, 'Idées', 'the agent renamed a column');

    /* remove a column: refused */
    next = copy(); const i = next.findIndex((x) => !x.gate && !x.done); next.splice(i, 1);
    assert.throws(() => s.editList(l.id, { states: next }, BOT), /does not remove/);

    /* move the gate onto another column: refused */
    next = copy().map((x) => ({ id: x.id, name: x.name, ...(x.done ? { done: true } : {}) })); next[0].gate = true;
    assert.throws(() => s.editList(l.id, { states: next }, BOT), /gate/);

    /* move a before-gate column to after the gate: refused */
    next = copy(); next.push(next.shift());
    assert.throws(() => s.editList(l.id, { states: next }, BOT), /across the gate/);

    /* an agent still cannot change the title */
    assert.throws(() => s.editList(l.id, { title: 'x' }, BOT), /rename a list/);

    /* a person turns the setting off: the agent can no longer change columns, a person still can */
    s.editSettings({ agentColumns: false }, ME);
    assert.throws(() => s.editList(l.id, { states: copy() }, BOT), /turned off/);
    s.editList(l.id, { states: copy() }, ME);
    assert.equal(gateId, cols().find((x) => x.gate).id, 'the gate stayed the same throughout');
});

test('the columns op: an agent adds and renames columns, keeping the gate; a person can turn it off', () => {
    const k = keeper(tmp());
    const l = k.store.createList({ template: 'batches' }, ME);   // a list with a gate
    k.store.grant(l.id, BOT.id, 'write', ME);
    const cols = () => k.store.lists(BOT).find((x) => x.id === l.id).states;
    const gateId = cols().find((x) => x.gate).id;

    let r = k.act('columns', { list: l.id, add: 'À valider' }, BOT);
    assert.equal(r.ok, true, r.text);
    assert.ok(cols().some((x) => x.name === 'À valider'), 'the agent added a column');

    r = k.act('columns', { list: l.id, add: 'Revue', after: gateId }, BOT);
    assert.equal(r.ok, true, r.text);
    const ids = cols().map((x) => x.id);
    assert.equal(ids.indexOf('revue'), ids.indexOf(gateId) + 1, 'placed right after the gate');

    r = k.act('columns', { list: l.id, rename: { from: 'À valider', to: 'À relire' } }, BOT);
    assert.equal(r.ok, true, r.text);
    assert.ok(cols().some((x) => x.name === 'À relire'), 'the agent renamed a column');

    assert.equal(cols().find((x) => x.gate).id, gateId, 'the gate stayed the gate');

    k.store.editSettings({ agentColumns: false }, ME);
    r = k.act('columns', { list: l.id, add: 'Nope' }, BOT);
    assert.equal(r.ok, false);
    assert.match(r.text, /turned off/);
});

test('a card\'s path on the matrix: its first scores, each move, then where it stands (#167)', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'priorities' }, ME);
    const r = s.add(l.id, { title: 'Ship billing', fields: { urgence: 20, importance: 30 } }, ME);
    assert.deepEqual(s.record(r.id, ME).history[0].change.fields, { urgence: 20, importance: 30 }, 'the first scores are in its history');
    s.edit(r.id, { fields: { urgence: 50 } }, ME);
    s.edit(r.id, { title: 'Ship the billing' }, ME); // not a move
    s.edit(r.id, { fields: { urgence: 80, importance: 70 } }, ME);
    const d = s.record(r.id, ME);
    assert.deepEqual(trailOf(d.history, d.record), [{ x: 20, y: 30 }, { x: 50, y: 30 }, { x: 80, y: 70 }]);
    /* A card scored only once, later: one place, no path. An old card with no first scores starts at its first move. */
    assert.deepEqual(trailOf([], { fields: { urgence: 10, importance: 90 } }), [{ x: 10, y: 90 }]);
    assert.deepEqual(trailOf([{ change: { fields: { urgence: 40 } } }, { change: { fields: { importance: 60 } } }], { fields: { urgence: 40, importance: 60 } }), [{ x: 40, y: 60 }]);
});

test('a priorities matrix explains itself to an agent: the fields and their scale, and what a card it wrote still lacks', () => {
    const k = keeper(tmp());
    const prio = k.act('create-list', { template: 'priorities', title: 'Sujets', lang: 'fr' }, ME).data;
    const shown = k.act('show', { list: prio.id }, ME).text;
    assert.match(shown, /priorities matrix/);
    assert.match(shown, /urgence: how soon/);
    assert.match(shown, /delegabilite: the share of the second person on the card, its reinforcement/);
    const bare = k.act('add', { list: prio.id, title: 'Une fiche' }, ME);
    assert.match(bare.text, /Not on the matrix yet: it needs urgence and importance/);
    assert.match(bare.text, /Nobody carries it/);
    const placed = k.act('add', { list: prio.id, title: 'Une autre', fields: { urgence: 60, importance: 40 }, owners: ['me'] }, ME);
    assert.equal(placed.text, `Added #${placed.data.id}: Une autre.`, 'placed and carried: nothing more to say');
    assert.doesNotMatch(k.act('show', { list: k.act('create-list', { template: 'simple', title: 'Simple' }, ME).data.id }, ME).text, /matrix/, 'a list that is no matrix says nothing of it');
});

test('an agent is told who may carry a card, by id: the person it works for, itself, the other conversations', () => {
    const SELF = { id: 'conversation:self', kind: 'agent', name: 'self' };
    const roster = [{ id: 'person:owner', kind: 'person', name: 'Owner', me: true }, { id: 'person:ann@example.org', kind: 'person', name: 'ann@example.org' },
        { id: 'conversation:intranet', kind: 'agent', name: 'intranet' }, SELF];
    const k = keeper(tmp(), { people: () => roster });
    const prio = k.act('create-list', { template: 'priorities', title: 'Sujets', lang: 'fr' }, ME).data;
    k.act('grant', { list: prio.id, to: SELF.id, access: 'write' }, ME);
    const shown = k.act('show', { list: prio.id }, SELF).text;
    assert.match(shown, /the person you work for: --owner person:owner \(Owner\)/);
    assert.match(shown, /another person: --owner person:ann@example\.org/);
    assert.match(shown, /yourself, this conversation: --owner me/);
    assert.match(shown, /another conversation: --owner conversation:NAME \(conversation:intranet\)$/m, 'itself is not "another"');
    const people = k.act('people', {}, SELF).text;
    assert.match(people, /person:owner {2}Owner -- the person you work for/);
    assert.match(people, /conversation:self {2}self -- yourself/);
    const theirs = k.act('add', { list: prio.id, title: 'La leur', fields: { urgence: 60, importance: 40 }, owners: ['person:owner'] }, SELF);
    assert.deepEqual(k.act('get', { id: theirs.data.id }, SELF).data.record.owners, ['person:owner']);
    assert.match(keeper(tmp()).act('people', {}, SELF).text, /No roster here/, 'a binder alone has no roster');
});

test('names on the matrix are placed around their points, never on one another, a hairline when set away', () => {
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    /* Alone: right beside its point, no line. Near the right edge it would rather sit left. */
    const [one] = placeNames([{ x: 100, y: 100, r: 8, w: 60, h: 14 }], { w: 400, h: 400 });
    assert.deepEqual([one.x > 100, Math.abs(one.y + 7 - 100) < 1, one.lead], [true, true, false]);
    const [edge] = placeNames([{ x: 380, y: 100, r: 8, w: 60, h: 14, left: true }], { w: 400, h: 400 });
    assert.ok(edge.x + 60 < 380, 'on the left of a point at the right edge');
    /* A cluster: every name placed, inside the square, on no point and no other name. */
    const dots = Array.from({ length: 8 }, (_, i) => ({ x: 120 + (i % 4) * 50, y: 150 + Math.floor(i / 4) * 40, r: 7, w: 70, h: 28, narrow: { w: 45, h: 42 } }));
    const got = placeNames(dots, { w: 400, h: 400 });
    assert.ok(got.every(Boolean), 'room is found for each');
    const boxes = got.map((s, i) => ({ x: s.x, y: s.y, ...(s.narrow ? dots[i].narrow : { w: dots[i].w, h: dots[i].h }) }));
    for (const [i, b] of boxes.entries()) {
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 400 && b.y + b.h <= 400, 'inside');
        for (const d of dots) assert.ok(!hit(b, { x: d.x - d.r, y: d.y - d.r, w: 2 * d.r, h: 2 * d.r }), 'on no point');
        for (const [j, c] of boxes.entries()) if (j !== i) assert.ok(!hit(b, c), 'on no other name');
    }
    /* Too tight for every name: some are left to their summary, never put on another. */
    const tight = Array.from({ length: 8 }, (_, i) => ({ x: 150 + (i % 4) * 22, y: 150 + Math.floor(i / 4) * 22, r: 7, w: 70, h: 28 }));
    const some = placeNames(tight, { w: 400, h: 400 });
    assert.ok(some.some(Boolean) && some.some((s) => s === null), 'some placed, the rest left out');
    /* No room at all: left to its summary. */
    assert.deepEqual(placeNames([{ x: 10, y: 10, r: 8, w: 300, h: 14 }], { w: 40, h: 40 }), [null]);
});

test('two on a card (#177): the carrier\'s disc in a ring of the reinforcement\'s colour, its area their share, dashed while nobody is named; the size is the whole charge', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; this.style = { props: {}, setProperty(k, v) { this.props[k] = String(v); } }; }
        setAttribute(k, v) { this.attrs[k] = String(v); } set className(v) { this.attrs.class = String(v); } get className() { return this.attrs.class ?? ''; }
        addEventListener(k, f) { this.on[k] = f; } focus() {} setSelectionRange() {} querySelector() { return null; } }
    const all = (n, f, out = []) => { if (n instanceof El && f(n)) out.push(n); for (const c of n.childNodes ?? []) all(c, f, out); return out; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    try {
        const k = keeper(tmp());
        const prio = k.act('create-list', { template: 'priorities', title: 'Priorités', lang: 'fr' }, ME).data;
        const helped = k.act('add', { list: prio.id, title: 'Helped', fields: { urgence: 80, importance: 70, charge: 80, delegabilite: 90 }, owners: [ME.id, 'conversation:y'] }, ME).data;
        const wish = k.act('add', { list: prio.id, title: 'Wish', fields: { urgence: 30, importance: 60, charge: 80, delegabilite: 60 }, owners: [ME.id] }, ME).data;
        const theirs = k.act('add', { list: prio.id, title: 'Theirs', fields: { urgence: 50, importance: 40, charge: 80, delegabilite: 10 }, owners: ['conversation:y', ME.id] }, ME).data;
        const notMe = k.act('add', { list: prio.id, title: 'Not me', fields: { urgence: 60, importance: 20, charge: 30 }, owners: ['conversation:y'] }, ME).data;
        const unsaid = k.act('add', { list: prio.id, title: 'Unsaid', fields: { urgence: 70, importance: 30, charge: 40 }, owners: ['conversation:y', ME.id] }, ME).data;
        const nobodys = k.act('add', { list: prio.id, title: 'Nobodys', fields: { urgence: 40, importance: 50 } }, ME).data;
        const root = new El('div');
        const people = () => [{ id: ME.id, kind: 'person', name: 'Owner', me: true }, { id: 'conversation:y', kind: 'agent', name: 'y' }];
        const b = mount(root, { call: async (op, args) => k.act(op, args, ME), lang: 'fr', people });
        await settle();
        const dotOf = (id) => all(root, (e) => (e.attrs.class ?? '').startsWith('binder-dot ') && e.attrs['data-record'] === id)[0];
        const wrapOf = (id) => all(root, (e) => (e.attrs.class ?? '') === 'binder-dot-wrap' && e.attrs['data-record'] === id)[0];
        assert.equal(dotOf(helped.id).attrs.class, 'binder-dot has-gauge');
        assert.equal(dotOf(helped.id).attrs['data-helper'], 'conversation:y');
        assert.ok(dotOf(helped.id).style.props['--arc'], 'the arc wears the helper\'s colour');
        assert.equal(dotOf(wish.id).attrs.class, 'binder-dot has-gauge gauge-wish', 'nobody named: a dashed grey wish');
        /* The point is the whole charge, whoever looks; inside, my disc is what I keep: 90 % to the
           reinforcement leaves a disc of radius sqrt(10 %) -- the ring's AREA is their share. */
        assert.equal(wrapOf(helped.id).style.props['--dot'], wrapOf(wish.id).style.props['--dot'], 'same charge, same size');
        assert.equal(dotOf(helped.id).style.props['--k'], '31.6%');
        assert.equal(dotOf(wish.id).style.props['--k'], '63.2%', '60 % that could be handed: a disc of sqrt(40 %)');
        assert.match(dotOf(helped.id).attrs['aria-label'], /(ma part|my-share) 8/);
        assert.ok(all(root, (e) => (e.attrs.class ?? '') === 'binder-leg' && e.textContent.includes('y')).length, 'who could take it is in the legend');
        /* The other way round: theirs, where I come in for 10 %: their colour in the middle, my gold arc over 10 %, my share 8. */
        assert.equal(dotOf(theirs.id).attrs['data-helper'], 'me');
        assert.equal(dotOf(theirs.id).style.props['--arc'], 'var(--bm-me)');
        assert.match(dotOf(theirs.id).attrs['aria-label'], /(ma part|my-share) 8/);
        /* First seen: only what concerns me -- theirs where I come in, faded; theirs without me, not at all. */
        assert.ok(wrapOf(theirs.id), 'theirs where I come in is shown');
        assert.ok(wrapOf(notMe.id), 'a card handed to someone else stays in sight, in their colour (regression of 0.2.79)');
        assert.equal(all(wrapOf(notMe.id), (e) => (e.attrs.class ?? '').split(' ')[0] === 'binder-dot')[0].style.props['--c'], 'var(--bm-1)');
        assert.equal(dotOf(unsaid.id).style.props['--pct'], '5', 'where I come in, my arc shows at least 5 %');
        assert.equal(wrapOf(nobodys.id), undefined, 'a card of nobody\'s is no point...');
        assert.ok(all(root, (e) => (e.attrs.class ?? '').includes('binder-unplaced-chip') && e.attrs['data-record'] === nobodys.id).length, '...it waits below, to be given');
        b.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('two on a card: the second owner\'s share is 5 at least, for an agent as for a person (#177)', () => {
    const s = openStore(tmp());
    const AGENT = { id: 'conversation:y', kind: 'agent', name: 'y' };
    const l = s.createList({ template: 'priorities' }, ME);
    s.grant(l.id, AGENT.id, 'write', ME);
    /* Named second with no share said: raised to 5. */
    const r = s.add(l.id, { title: 'Theirs', fields: { urgence: 50, importance: 50 }, owners: [AGENT.id, ME.id] }, AGENT);
    assert.equal(s.record(r.id, ME).record.fields.delegabilite, 5);
    /* Lower refused, for either, and nothing changed. */
    for (const who of [AGENT, ME]) assert.throws(() => s.edit(r.id, { fields: { delegabilite: 2, urgence: 90 } }, who), /5 at least .*-- nothing was changed/);
    assert.equal(s.record(r.id, ME).record.fields.urgence, 50);
    /* A second owner added later, on a share of 0: raised. One owner alone: 0 is fine. */
    const mine = s.add(l.id, { title: 'Mine', fields: { delegabilite: 0 }, owners: [ME.id] }, ME);
    assert.equal(s.record(mine.id, ME).record.fields.delegabilite, 0);
    s.edit(mine.id, { owners: [ME.id, AGENT.id] }, ME);
    assert.equal(s.record(mine.id, ME).record.fields.delegabilite, 5);
    s.edit(mine.id, { fields: { delegabilite: 40 } }, ME);
    assert.equal(s.record(mine.id, ME).record.fields.delegabilite, 40);
});

test('late (#181): past its due day (at its end) or its due time; never when done or archived', () => {
    const at = (s) => new Date(s).getTime();
    assert.equal(lateOf({ due: '2026-10-28' }, null, at('2026-10-28T23:00')), false, 'its day is not over');
    assert.equal(lateOf({ due: '2026-10-28' }, null, at('2026-10-29T00:30')), true);
    assert.equal(lateOf({ due: '2026-10-29 09:00' }, null, at('2026-10-29T09:30')), true);
    assert.equal(lateOf({ due: '2026-10-29 09:00' }, null, at('2026-10-29T08:30')), false);
    assert.equal(lateOf({ due: '2026-10-01', state: 'done' }, 'done', at('2026-10-29T08:30')), false);
    assert.equal(lateOf({ due: '2026-10-01', archived: true }, null, at('2026-10-29T08:30')), false);
    assert.equal(lateOf({}, null), false);
});

test('calling (#181): from its reminder, or from its due with none', () => {
    const at = (s) => new Date(s).getTime();
    assert.equal(callingOf({ due: '2026-11-05', remindBefore: 3 }, null, at('2026-11-01T12:00')), false);
    assert.equal(callingOf({ due: '2026-11-05', remindBefore: 3 }, null, at('2026-11-02T00:10')), true, 'three days before');
    assert.equal(callingOf({ due: '2026-11-05' }, null, at('2026-11-04T23:00')), false);
    assert.equal(callingOf({ due: '2026-11-05' }, null, at('2026-11-05T08:00')), true, 'its day');
    assert.equal(lateOf({ due: '2026-11-05' }, null, at('2026-11-05T08:00')), false, 'calling, not late yet');
});

test('a note of one\'s own taken back by its number, as get shows it', () => {
    const k = keeper(tmp());
    const l = k.act('create-list', { template: 'simple', title: 'Sujets' }, ME).data;
    const r = k.act('add', { list: l.id, title: 'Un sujet' }, ME).data;
    k.act('note', { id: r.id, text: 'premier' }, ME); k.act('note', { id: r.id, text: 'doublon' }, ME); k.act('note', { id: r.id, text: 'doublon' }, ME);
    assert.match(k.act('get', { id: r.id }, ME).text, /  2\. .*doublon/);
    assert.equal(read(['note', r.id, '--delete', '3'])[0], 'edit-note');
    assert.equal(k.act('edit-note', { id: r.id, note: '3', text: '' }, ME).ok, true);
    assert.deepEqual(k.act('get', { id: r.id }, ME).data.record.notes.map((n) => n.text), ['premier', 'doublon']);
    assert.match(k.act('edit-note', { id: r.id, note: '9', text: '' }, ME).text, /no such note/);
});

test('names of states and fields, and refs attached, too long are refused, never cut (#51)', () => {
    const s = openStore(tmp());
    const l = s.createList({ template: 'simple' }, ME);
    const r = s.add(l.id, { title: 'Un sujet' }, ME);
    assert.throws(() => s.editList(l.id, { fields: [{ name: 'x'.repeat(61), type: 'text' }] }, ME), /a field name is 61 characters; 60 at most -- nothing was changed/);
    assert.throws(() => s.editList(l.id, { states: [...l.states, { name: 'y'.repeat(70) }] }, ME), /a state name is 70 characters/);
    assert.throws(() => s.attach(r.id, { kind: 'link', ref: `https://example.org/${'z'.repeat(1200)}` }, ME), /what is attached \(its ref\) is \d+ characters/);
    assert.equal(s.record(r.id, ME).record.attached.length, 0, 'nothing attached');
});

test('points on top of each other are fanned out around where they sit; a point alone stays (02-11)', () => {
    const r = 8;
    const { offsets, centres } = spreadOf([{ x: 100, y: 100, r }, { x: 100, y: 100, r }, { x: 300, y: 50, r }, { x: 102, y: 101, r }]);
    assert.deepEqual(offsets[2], { dx: 0, dy: 0 }, 'alone: untouched');
    assert.equal(centres.length, 1); assert.equal(centres[0].count, 3);
    const at = [0, 1, 3].map((i) => ({ x: [100, 100, 102][[0, 1, 3].indexOf(i)] + offsets[i].dx, y: [100, 100, 101][[0, 1, 3].indexOf(i)] + offsets[i].dy }));
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) assert.ok(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) >= 2 * r, `${i} and ${j} still touch`);
    const two = spreadOf([{ x: 10, y: 10, r: 5 }, { x: 10, y: 10, r: 5 }]).offsets;
    assert.ok(Math.abs((10 + two[0].dx) - (10 + two[1].dx)) >= 10, 'two: side by side');
    assert.deepEqual(spreadOf([{ x: 0, y: 0, r: 5 }, { x: 20, y: 0, r: 5 }]).centres, [], 'apart: nothing to do');
});

test('a card offers to act: at most three suggestions marked ✦, then Discuss and Comment; each does its part (02-11)', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        prepend(...k) { for (const c of k) c.parent = this; this.childNodes = [...k, ...this.childNodes]; } replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; } setAttribute(k, v) { this.attrs[k] = String(v); } addEventListener(k, f) { this.on[k] = f; } focus() {} setSelectionRange() {} querySelector() { return null; } }
    const find = (n, f) => { if (n instanceof El && f(n)) return n; for (const c of n.childNodes ?? []) { const x = find(c, f); if (x) return x; } return null; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    try {
        const k = keeper(tmp());
        const batches = k.act('create-list', { template: 'batches' }, ME).data;
        const one = k.act('add', { list: batches.id, title: 'Devis cuisine' }, ME).data;
        const root = new El('div'); const ran = []; const talked = [];
        const four = ['A', 'B', 'C', 'D'].map((x) => ({ label: `Do ${x}`, why: `because ${x}`, run: async () => { ran.push(x); } }));
        const b = mount(root, { call: async (op, args) => k.act(op, args, ME), place: { list: batches.id, card: one.id },
            actions: async (r) => (r.id === one.id ? four : []), discuss: (r) => talked.push(r.title) });
        await settle(); await settle();
        const text = root.textContent;
        assert.match(text, /Do A/); assert.match(text, /Do C/); assert.doesNotMatch(text, /Do D/, 'three at most');
        assert.match(text, /discuss/); assert.match(text, /comment/);
        find(root, (e) => e.tag === 'button' && /^✦Do B/.test(e.textContent)).on.click(); await settle();
        assert.deepEqual(ran, ['B']);
        find(root, (e) => e.tag === 'button' && /^💬discuss/.test(e.textContent)).on.click(); await settle();
        assert.deepEqual(talked, ['Devis cuisine']);
        b.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('a course: 2 to 4 dated points, read from text or given; the matrix moves the card between them (#267)', () => {
    const c = courseOf('2026-11-16 70 70 ease-in; 2026-11-02 30 60 linear');
    assert.deepEqual(c.map((p) => p.at), ['2026-11-02', '2026-11-16'], 'in time order');
    assert.deepEqual(courseOf('none'), []);
    assert.throws(() => courseOf('2026-11-02 30 160 linear; 2026-11-16 70 70 linear'), /0 to 100/);
    assert.throws(() => courseOf('2026-11-02 30 60 bounce; 2026-11-16 70 70 linear'), /linear, ease-in/);
    assert.throws(() => courseOf('2026-11-02 30 60; 2026-11-02 70 70'), /same day/);
    assert.throws(() => courseOf(Array.from({ length: 5 }, (_, k) => ({ at: `2026-11-0${k + 1}`, u: 1, i: 1 }))), /4 points/);
    const day = (s) => Date.parse(`${s}T00:00:00`);
    for (const at of [courseAt, courseAtServer]) {
        assert.deepEqual(at(c, day('2026-10-01')), { u: 30, i: 60 }, 'before: the first');
        assert.deepEqual(at(c, day('2026-12-01')), { u: 70, i: 70 }, 'after: the last');
        assert.deepEqual(at(c, day('2026-11-09')), { u: 50, i: 65 }, 'halfway, linear');
    }
    assert.deepEqual(courseAt([{ at: '2026-11-02', u: 0, i: 0, ease: 'ease-in' }, { at: '2026-11-12', u: 100, i: 100 }], day('2026-11-07')), { u: 25, i: 25 }, 'ease-in: slow first');
    assert.deepEqual(courseAt([{ at: '2026-11-02', u: 0, i: 0, ease: 'steps' }, { at: '2026-11-12', u: 100, i: 100 }], day('2026-11-11')), { u: 0, i: 0 }, 'steps: changes on the day');
    const r = { fields: { urgence: 10, importance: 20 }, course: c };
    assert.equal(urgencyOf(r, day('2026-11-09')), 50); assert.equal(importanceOf(r, day('2026-11-09')), 65);
    assert.equal(importanceOf({ fields: { importance: 20 } }), 20, 'no course: as set');
});

test('a course point may be tied to the due date, and follows it (#267)', () => {
    const c = courseOf('due 95 90 linear; 2026-11-02 30 60 linear; due-7 70 70 ease-in');
    assert.deepEqual(c.map((p) => p.at), ['2026-11-02', 'due-7', 'due']);
    assert.throws(() => courseOf('due+x 1 1; 2026-11-02 1 1'), /due-7/);
    const day = (s) => Date.parse(`${s}T00:00:00`);
    for (const at of [courseAt, courseAtServer]) {
        assert.deepEqual(at(c, day('2026-11-23'), '2026-11-30 18:00'), { u: 70, i: 70 }, 'a week before the due date');
        assert.deepEqual(at(c, day('2026-11-30'), '2026-12-14'), { u: 62, i: 68 }, 'the due date moved: so did its points');
    }
    assert.deepEqual(courseAt(c, day('2026-11-02')), null, 'no due date: one point left, no course');
    assert.equal(urgencyOf({ due: '2026-11-30', course: c }, day('2026-12-01')), 95);
});

test('a course tied to the due date needs one, kept by the binder (#267)', () => {
    const k = keeper(tmp());
    const l = k.act('create-list', { template: 'batches' }, ME).data;
    const r = k.act('add', { list: l.id, title: 'Devis' }, ME).data;
    assert.equal(k.act('edit', { id: r.id, course: 'due-7 30 60 linear; due 70 70 linear' }, ME).ok, false, 'no due date');
    assert.equal(k.act('edit', { id: r.id, due: '2026-11-30', course: 'due-7 30 60 linear; due 70 70 linear' }, ME).ok, true);
    assert.equal(k.act('edit', { id: r.id, due: '' }, ME).ok, false, 'its due date stays while the course is tied to it');
    assert.equal(k.act('get', { id: r.id }, ME).data.record.due.slice(0, 10), '2026-11-30');
});

test('a course is kept by the binder, and removed by "none" (#267)', () => {
    const k = keeper(tmp());
    const l = k.act('create-list', { template: 'batches' }, ME).data;
    const r = k.act('add', { list: l.id, title: 'Devis' }, ME).data;
    const set = k.act('edit', { id: r.id, course: '2026-11-02 30 60 linear; 2026-11-16 70 70 ease-in' }, ME);
    assert.equal(set.ok, true, set.text);
    assert.equal(k.act('get', { id: r.id }, ME).data.record.course.length, 2);
    k.act('edit', { id: r.id, course: 'none' }, ME);
    assert.equal(k.act('get', { id: r.id }, ME).data.record.course, undefined);
});

test('a card may have a start: before it, not on a matrix (02-11)', () => {
    const k = keeper(tmp());
    const l = k.act('create-list', { template: 'batches' }, ME).data;
    const r = k.act('add', { list: l.id, title: 'Plus tard' }, ME).data;
    assert.equal(k.act('edit', { id: r.id, start: '2027-05-12' }, ME).ok, true);
    assert.equal(k.act('get', { id: r.id }, ME).data.record.start, '2027-05-12');
    assert.equal(k.act('edit', { id: r.id, start: 'mai' }, ME).ok, false);
    assert.equal(notYet({ start: '2027-05-12' }, Date.parse('2027-05-11T12:00:00')), true);
    assert.equal(notYet({ start: '2027-05-12' }, Date.parse('2027-05-12T08:00:00')), false);
    assert.equal(notYet({}), false);
    k.act('edit', { id: r.id, start: 'none' }, ME);
    assert.equal(k.act('get', { id: r.id }, ME).data.record.start, undefined);
});

test('two binders clicked quickly: the last one asked is drawn, never the late answer of the one before (06-11)', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; } setAttribute(k, v) { this.attrs[k] = String(v); } addEventListener(k, f) { this.on[k] = f; } focus() {} setSelectionRange() {} querySelector() { return null; } }
    const all = (n, f, out = []) => { if (n instanceof El && f(n)) out.push(n); for (const c of n.childNodes ?? []) all(c, f, out); return out; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
        const k = keeper(tmp());
        const batches = k.act('create-list', { template: 'batches' }, ME).data;
        const clients = k.act('create-list', { template: 'customers', title: 'Clients' }, ME).data;
        k.act('add', { list: batches.id, title: 'Fix diff line numbers' }, ME);
        k.act('add', { list: clients.id, title: 'Alice' }, ME);
        let slow = false;
        const root = new El('div');
        const b = mount(root, { call: async (op, args) => { if (slow && op === 'show' && args.list === batches.id) await wait(80); else await wait(5); return k.act(op, args, ME); } });
        await wait(40);
        const tab = (title) => all(root, (e) => e.attrs.role === 'tab' && e.textContent.includes(title))[0];
        slow = true;
        tab('Clients').on.click?.({ preventDefault() {}, stopPropagation() {} });
        await wait(1);
        const back = tab(batches.title || 'Batches') ?? all(root, (e) => e.attrs.role === 'tab')[0];
        back.on.click?.({ preventDefault() {}, stopPropagation() {} });
        await wait(20);   /* its list read, its slow « show » on the way */
        tab('Clients').on.click?.({ preventDefault() {}, stopPropagation() {} });
        await wait(150);
        assert.equal(b.state.at, clients.id);
        assert.match(root.textContent, /Alice/);
        assert.doesNotMatch(root.textContent, /Fix diff line numbers/, 'the late answer of the binder before is not drawn');
        b.destroy();
    } finally { for (const n of names) globalThis[n] = was[n]; }
});

test('a card born of a mail, a file or an event: the rule is said where an agent reads, and add takes the source at once', async () => {
    /* The rule, in each place: binder --help, add, edit, note, attach (their MCP descriptions too), the digest, a matrix's guide. */
    assert.match(SOURCE_RULE, /mail, a file or an event/);
    for (const c of ['mail:', 'event:', '/work/']) assert.ok(SOURCE_RULE.includes(c), c);
    assert.ok(HELP.includes(SOURCE_RULE));
    for (const verb of ['add', 'edit', 'attach']) { assert.ok(VERBS[verb].text.includes(SOURCE_RULE), verb); assert.ok(helpOf(verb).includes(SOURCE_RULE), verb); }
    assert.match(VERBS.note.text, /from a mail, a file or an event: attach that source/);
    assert.ok(TOOLS.find((t) => t.name === 'add').description.includes(SOURCE_RULE));
    assert.ok(TOOLS.find((t) => t.name === 'add').inputSchema.properties.attach);
    assert.match(DIGEST, /--attach SOURCE/);
    const k = keeper(tmp());
    const prio = k.act('create-list', { template: 'priorities', title: 'Matrice' }, ME).data;
    assert.ok(k.act('show', { list: prio.id }, ME).text.includes(SOURCE_RULE), 'the matrix says it too');
    const l = k.store.createList({ template: 'simple', title: 'Sujets' }, ME);
    k.store.grant(l.id, BOT.id, 'write', ME);
    /* Nothing attached: the nudge, its last line. */
    const bare = k.act('add', { list: l.id, title: 'Devis' }, BOT);
    assert.equal(bare.ok, true, bare.text);
    assert.match(bare.text.split('\n').at(-1), new RegExp(`^No source attached: if this card comes from a mail, a file or an event, attach it now: binder attach ${bare.data.id} `));
    assert.doesNotMatch(k.act('add', { list: l.id, title: 'Mine' }, ME).text, /No source attached/, 'a person is not nudged');
    /* Its sources at once, by the command line: a mail ref, an event ref, a file path. */
    const MAIL = 'mail:work-mail/CAF12%40example.org?in=INBOX&uid=7';
    const line = read(['add', l.id, 'Atelier', '--attach', `${MAIL} | RE: atelier · Ann · 4 Nov`, '--attach', 'event:evt-9f3 | Atelier · 10 Nov 14:00', '--attach', '/work/quotes/quote-ann.pdf']);
    assert.deepEqual(line[1].attach, [{ kind: 'mail', ref: MAIL, title: 'RE: atelier · Ann · 4 Nov' }, { kind: 'event', ref: 'evt-9f3', title: 'Atelier · 10 Nov 14:00' }, { kind: 'file', ref: '/work/quotes/quote-ann.pdf', title: '' }]);
    const full = k.act(...line, BOT);
    assert.equal(full.ok, true, full.text);
    assert.match(full.text, /^Attached: 3\.$/m);
    assert.doesNotMatch(full.text, /No source attached/);
    const got = k.store.record(full.data.id, ME).record.attached;
    assert.deepEqual(got.map((a) => [a.kind, a.ref]), [['mail', MAIL], ['event', 'evt-9f3'], ['file', '/work/quotes/quote-ann.pdf']]);
    assert.equal(got[0].title, 'RE: atelier · Ann · 4 Nov');
    /* By MCP: attach: [], strings or { kind, ref, title }. */
    const mcp = k.act(...asked('add', { list: l.id, title: 'Réunion', attach: ['event:evt-1 | Réunion · 12 Nov', { kind: 'file', ref: './notes.md' }] }), BOT);
    assert.match(mcp.text, /^Attached: 2\.$/m);
    assert.deepEqual(k.store.record(mcp.data.id, ME).record.attached.map((a) => a.kind), ['event', 'file']);
    /* A source named wrong adds nothing; one with no kind it can read is refused by the command. */
    const count = k.store.list(l.id, ME).records.length;
    assert.equal(k.act('add', { list: l.id, title: 'X', attach: [{ kind: 'mail', ref: '42' }] }, BOT).ok, false);
    assert.equal(k.store.list(l.id, ME).records.length, count, 'nothing added');
    assert.match(read(['add', l.id, 'X', '--attach', 'evt-9f3']).refused, /say its kind first/);
});

test('add --attach through the folder: the command attaches the sources, even when the keeper does not know them', async () => {
    const store = tmp(); const side = tmp();
    const k = keeper(store, { sides: () => [{ dir: side, who: BOT }] });
    const l = k.store.createList({ template: 'simple', title: 'Sujets' }, ME);
    k.store.grant(l.id, BOT.id, 'write', ME);
    const timer = setInterval(() => k.pump(), 20);
    try {
        const one = await run(['add', l.id, 'Devis', '--attach', 'mail:work-mail/AB%40example.org | Devis · Ann', '--attach', 'event:evt-2'], { env: { BINDER_DIR: side }, wait: 3000 });
        assert.equal(one.code, 0, one.err);
        assert.match(one.out, /Attached: 2\./);
    } finally { clearInterval(timer); }
    /* An older keeper, which drops attach and says nothing of it: the command attaches them itself, one ask each. */
    const old = tmp(); const seen = new Set(); const asks = [];
    const answer = setInterval(() => {
        if (!existsSync(join(old, 'asks.jsonl'))) return;
        for (const q of readFileSync(join(old, 'asks.jsonl'), 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x))) {
            if (seen.has(q.id)) continue; seen.add(q.id); asks.push(q);
            appendFileSync(join(old, 'answers.jsonl'), `${JSON.stringify({ ask: q.id, at: new Date().toISOString(), ok: true, text: q.op === 'add' ? 'Added #7: Devis.' : 'Attached.' })}\n`);
        }
    }, 20);
    try {
        const two = await run(['add', 'L', 'Devis', '--attach', 'event:evt-2 | RDV', '--attach', '/work/a.pdf'], { env: { BINDER_DIR: old }, wait: 3000 });
        assert.equal(two.code, 0, two.err);
        assert.deepEqual(asks.filter((q) => q.op === 'attach').map((q) => q.args), [{ id: '7', kind: 'event', ref: 'evt-2', title: 'RDV' }, { id: '7', kind: 'file', ref: '/work/a.pdf', title: '' }]);
        assert.match(two.out, /Attached: event evt-2\.\nAttached: file \/work\/a\.pdf\./);
    } finally { clearInterval(answer); }
});

test('a matrix card in time: add, edit and the matrix guide say when a start, a due, a rising urgency or a course fits; add takes them; a dateless add is nudged', () => {
    for (const c of ['--start 2027-05-12', '--due 2026-12-20', '--urgency-from 2026-12-01', '--course "2026-12-01 40 60 linear; due-3 90 80 ease-in"', '--repeat 7', 'standing priority']) assert.ok(TIME_RULE.includes(c), c);
    for (const verb of ['add', 'edit']) { assert.ok(VERBS[verb].text.includes(TIME_RULE), verb); assert.ok(TOOLS.find((t) => t.name === VERBS[verb].tool).description.includes(TIME_RULE), verb); }
    for (const p of ['start', 'urgencyFrom', 'course', 'repeat']) assert.ok(TOOLS.find((t) => t.name === 'add').inputSchema.properties[p], p);
    const k = keeper(tmp());
    const prio = k.act('create-list', { template: 'priorities', title: 'Matrice' }, ME).data;
    k.store.grant(prio.id, BOT.id, 'write', ME);
    const shown = k.act('show', { list: prio.id }, ME).text;
    for (const c of ['a start, when it cannot begin before a day or work begins then: --start 2027-05-12', 'a due, for a real deadline: --due 2026-12-20', 'urgency rising by itself as the due nears: --due 2026-12-20 --urgency-from 2026-12-01', 'a course, urgency and importance planned over days: --course', 'a fixed point (urgence and importance, no date): only a standing priority with no date']) assert.ok(shown.includes(c), c);
    /* A dateless card on a matrix, by an agent: the nudge; by a person, or with a date, or on a plain list: none. */
    const fixed = k.act('add', { list: prio.id, title: 'Fixe', fields: { urgence: 50, importance: 50 }, owners: ['me'] }, BOT);
    assert.ok(fixed.text.includes(`Fixed point with no dates: if it has a start, a deadline or grows urgent, set --start / --due / --urgency-from / --course (binder edit ${fixed.data.id} ...).`), fixed.text);
    assert.doesNotMatch(k.act('add', { list: prio.id, title: 'Mine' }, ME).text, /Fixed point/);
    assert.doesNotMatch(k.act('add', { list: prio.id, title: 'Later', start: '2027-05-12' }, BOT).text, /Fixed point/);
    const simple = k.store.createList({ template: 'simple', title: 'Simple' }, ME); k.store.grant(simple.id, BOT.id, 'write', ME);
    assert.doesNotMatch(k.act('add', { list: simple.id, title: 'Plain' }, BOT).text, /Fixed point/);
    /* Each in one call, by the command line and by MCP. */
    const line = read(['add', prio.id, 'Rapport', '--due', '2026-12-20', '--urgency-from', '2026-12-01', '--start', '2026-11-25', '--repeat', '7', '--field', 'importance=70']);
    const rising = k.act(...line, BOT);
    assert.equal(rising.ok, true, rising.text);
    assert.doesNotMatch(rising.text, /Fixed point/);
    const r1 = k.store.record(rising.data.id, ME).record;
    assert.deepEqual([r1.due, r1.urgencyFrom, r1.start, r1.repeat], ['2026-12-20', '2026-12-01', '2026-11-25', 7]);
    const planned = k.act(...asked('add', { list: prio.id, title: 'Salon', due: '2026-12-20', course: '2026-12-01 40 60 linear; due-3 90 80 ease-in' }), BOT);
    assert.equal(planned.ok, true, planned.text);
    assert.equal(k.store.record(planned.data.id, ME).record.course.length, 2);
    /* A date given wrong adds nothing. */
    const count = k.store.list(prio.id, ME).records.length;
    assert.equal(k.act('add', { list: prio.id, title: 'X', start: 'soon' }, BOT).ok, false);
    assert.equal(k.act('add', { list: prio.id, title: 'X', course: 'due-3 90 80 linear; due 95 90 linear' }, BOT).ok, false, 'a course tied to the due needs one');
    assert.equal(k.store.list(prio.id, ME).records.length, count);
});

test('the nudges in two wordings: the command\'s, and a neutral one for MCP or a host (tools by name), relayed as they are', () => {
    for (const [cli, mcp] of [[noSource('9'), noSource('9', 'mcp')], [noDates('9'), noDates('9', 'mcp')]]) {
        assert.match(cli, /binder (attach|edit) 9/);
        assert.doesNotMatch(mcp, /binder|--/, mcp);
        assert.match(mcp, /the (attach|edit) tool/);
        assert.match(mcp, /\b9\b/);
    }
    const k = keeper(tmp());
    const prio = k.act('create-list', { template: 'priorities', title: 'Matrice' }, ME).data;
    k.store.grant(prio.id, BOT.id, 'write', ME);
    const viaMcp = k.act(...asked('add', { list: prio.id, title: 'Par MCP' }), BOT);
    assert.ok(viaMcp.text.includes(noSource(viaMcp.data.id, 'mcp')), viaMcp.text);
    assert.ok(viaMcp.text.includes(noDates(viaMcp.data.id, 'mcp')), viaMcp.text);
    assert.doesNotMatch(viaMcp.text, /binder attach|binder edit \d+ \.\.\./);
    const viaCli = k.act(...read(['add', prio.id, 'Par la commande']), BOT);
    assert.ok(viaCli.text.includes(noSource(viaCli.data.id)), viaCli.text);
    /* A host that adds by itself (an API tool) asks the same lines. */
    const lines = addNudges(k.store.record(viaMcp.data.id, BOT), BOT, 'mcp');
    assert.deepEqual(lines.slice(-2), [noDates(viaMcp.data.id, 'mcp'), noSource(viaMcp.data.id, 'mcp')]);
    assert.deepEqual(addNudges(k.store.record(viaMcp.data.id, ME), ME, 'mcp').filter((x) => /Fixed point|No source/.test(x)), [], 'a person: none');
});

test('a state named as the binder view names it, for a host\'s side panel: « Proposé » on a French page', () => {
    const fr = JSON.parse(readFileSync(new URL('../ui/texts/fr.json', import.meta.url), 'utf8'));
    assert.equal(stateLabel({ name: 'Proposed' }, fr), 'Proposé');
    assert.equal(stateLabel({ name: 'Proposed' }, {}), 'Proposed');
    assert.equal(stateLabel({ name: 'À relire' }, fr), 'À relire', 'a name of its own stays');
    assert.equal(stateLabel(null, fr), '');
});

test('a matrix card not placed or carried by nobody: said in the command\'s words, or neutrally for MCP and hosts (add and edit)', () => {
    const k = keeper(tmp());
    const prio = k.act('create-list', { template: 'priorities', title: 'Matrice' }, ME).data;
    k.store.grant(prio.id, BOT.id, 'write', ME);
    const viaMcp = k.act(...asked('add', { list: prio.id, title: 'Par MCP' }), BOT);
    const id = viaMcp.data.id;
    assert.match(viaMcp.text, new RegExp(`^Nobody carries it: the edit tool, id ${id}, owner: the person's id \\(theirs\\), "me" \\(yours\\), or leave it\\. The people tool gives the ids\\.$`, 'm'));
    assert.match(viaMcp.text, new RegExp(`^Not on the matrix yet: it needs urgence and importance \\(0 to 100\\): the edit tool, id ${id}, fields \\{ urgence: \\.\\., importance: \\.\\. \\}\\.`, 'm'));
    assert.doesNotMatch(viaMcp.text, /binder |--/, 'no command named for an MCP caller');
    const card = k.store.record(id, BOT);
    assert.deepEqual(addNudges(card, BOT, 'mcp').slice(0, 1), [matrixMissing(card.list, card.record, 'mcp')]);
    const edited = k.act(...asked('edit', { id, fields: { urgence: 50 } }), BOT);
    assert.match(edited.text, /Not on the matrix yet: it needs importance \(0 to 100\): the edit tool/);
    assert.match(edited.text, /Nobody carries it: the edit tool/);
    /* The command keeps its words. */
    const viaCli = k.act(...read(['add', prio.id, 'Par la commande']), BOT);
    assert.match(viaCli.text, new RegExp(`Nobody carries it: binder edit ${viaCli.data.id} --owner`));
    assert.match(k.act(...read(['edit', id, '--title', 'X']), BOT).text, new RegExp(`Nobody carries it: binder edit ${id} --owner`));
});

/* ---- FAMILY AND RELATIONS (18-12) ---- */
const family = (k) => {
    const l = k.act('create-list', { template: 'people', title: 'Family' }, ME).data;
    const add = (title, fields = {}) => k.act('add', { list: l.id, title, fields }, ME).data.id;
    return { l, add, link: (args) => k.act('link', { list: l.id, ...args }, ME) };
};
test('family: links by number or name, kept by number; a name for several or none is refused with what to do', () => {
    const k = keeper(tmp());
    const { l, add, link } = family(k);
    const henri = add('Henri Berthier', { born: '1921' }); const lucie = add('Lucie Vasseur'); const paul = add('Paul Berthier', { born: '1950' });
    assert.equal(link({ from: 'Henri', kind: 'father', to: 'paul' }).text, `Linked: #${henri} Henri Berthier is a parent of #${paul} Paul Berthier.`);
    assert.ok(link({ from: `#${lucie}`, kind: 'mère', to: paul, detail: 'adoptive' }).ok);
    assert.deepEqual(k.store.record(paul, ME).record.fields.parents, [{ id: henri }, { id: lucie, detail: 'adoptive' }], 'kept by number, never by name');
    k.act('edit', { id: henri, title: 'Henri-Louis Berthier' }, ME);
    assert.equal(k.store.record(paul, ME).kin.parents[0].title, 'Henri-Louis Berthier', 'a card renamed keeps its links');
    add('Paul Berthier', { born: '1975' });
    const two = link({ from: 'Paul Berthier', kind: 'partner', to: 'Lucie' });
    assert.equal(two.ok, false);
    assert.match(two.text, new RegExp(`several cards in Family: #${paul} Paul Berthier \\(born 1950\\); #\\d+ Paul Berthier \\(born 1975\\) -- ask the person which one`));
    const none = link({ from: 'Zoé', kind: 'parent', to: paul });
    assert.match(none.text, /no card "Zoé" in Family: add it first \(binder add family "Zoé"\)/);
    assert.match(link({ from: paul, kind: 'parent', to: henri }).text, /cannot be a parent .* already below it/, 'no one their own ancestor');
    assert.match(link({ from: paul, kind: 'cousin', to: henri }).text, /parent, child, partner, sibling, other/);
    assert.match(link({ from: paul, kind: 'parent', to: paul }).text, /not linked to itself/);
});
test('family: a partner link is kept on both cards, with its kind and dates; children and siblings are read, never kept', () => {
    const k = keeper(tmp());
    const { add, link } = family(k);
    const a = add('Henri'); const b = add('Lucie'); const c = add('Paul'); const d = add('Claire');
    assert.match(link({ from: a, kind: 'wife', to: b, detail: 'mariés', since: '1948-06-02', until: '1998' }).text, /are partners \(married, from 1948-06-02, to 1998\)/);
    assert.deepEqual(k.store.record(b, ME).record.fields.partners, [{ id: a, detail: 'married', from: '1948-06-02', to: '1998' }], 'the other side alike');
    for (const ch of [c, d]) { link({ from: a, kind: 'parent', to: ch }); link({ from: ch, kind: 'child', to: b }); }
    const kin = k.store.record(a, ME).kin;
    assert.deepEqual(kin.children.map((x) => x.id), [c, d]);
    assert.deepEqual(k.store.record(c, ME).kin.siblings.map((x) => x.id), [d]);
    assert.equal(k.store.record(c, ME).record.fields.children, undefined, 'children are not kept');
    assert.match(link({ from: a, kind: 'parent', to: c, since: '1950' }).text, /dates go on a partner link/);
    assert.match(link({ from: a, kind: 'partner', to: b, detail: 'adoptive' }).text, /married, civil, partner/);
    /* Unlinked: both ways. Deleted: its links go too. */
    assert.ok(k.act('unlink', { list: 'family', from: b, to: a }, ME).ok);
    assert.equal(k.store.record(a, ME).record.fields.partners, undefined);
    assert.match(k.act('unlink', { list: 'family', from: b, to: a }, ME).text, /are not linked/);
    k.act('delete', { id: a }, ME);
    assert.deepEqual(k.store.record(c, ME).record.fields.parents, [{ id: b }]);
});
test('family: free links with a label, read from both cards (godparent, godchild); key dates, approximate days', () => {
    const k = keeper(tmp());
    const { l, add, link } = family(k);
    const a = add('Claire'); const b = add('Léo'); const c = add('Marc');
    assert.match(link({ from: a, kind: 'other', to: b, label: 'godparent', back: 'godchild' }).text, /is godparent of #\d+ Léo; Léo's side reads godchild/);
    link({ from: c, kind: 'other', to: b, label: 'friend' });
    assert.match(link({ from: c, kind: 'other', to: a }).text, /--label/);
    assert.deepEqual(k.store.record(b, ME).kin.linkedFrom.map((x) => [x.title, x.label]), [['Claire', 'godparent'], ['Marc', 'friend']]);
    assert.deepEqual(k.store.record(a, ME).kin.links.map((x) => [x.title, x.label]), [['Léo', 'godchild']]);
    assert.ok(k.act('edit', { id: a, fields: { born: 'vers 1850', died: 'avant 1920' } }, ME).ok);
    assert.deepEqual([k.store.record(a, ME).record.fields.born, k.store.record(a, ME).record.fields.died], ['about 1850', 'before 1920']);
    assert.match(k.act('edit', { id: a, fields: { born: 'long ago' } }, ME).text, /about 1850/);
    assert.ok(k.act('date', { list: l.id, card: 'Claire', day: '1870-05-02', label: 'Baptism' }, ME).ok);
    assert.equal(k.act('date', { list: l.id, card: a, day: 'c. 1890', label: 'Moved to Lyon' }, ME).text, `#${a} Claire: 1870-05-02 Baptism; about 1890 Moved to Lyon.`);
    assert.ok(k.act('date', { list: l.id, card: a, day: '1870-05-02', remove: true }, ME).ok);
    assert.deepEqual(k.store.record(a, ME).record.fields.dates, [{ day: 'about 1890', label: 'Moved to Lyon' }]);
    const got = k.act('get', { id: a }, ME).text;
    assert.match(got, /Dates clés|Key dates: about 1890 Moved to Lyon/);
    assert.match(got, /Family:\n {2}linked: godchild #\d+ Léo/);
});
test('family: a People list made before links works as it was, and takes them; other lists stay as they were', () => {
    const k = keeper(tmp());
    const old = k.act('create-list', { template: 'people', title: 'Old people' }, ME).data;
    /* As a People list was made before 18-12: photo, born, place. */
    k.store.editList(old.id, { fields: [{ id: 'photo', name: 'Photo', type: 'photo' }, { id: 'born', name: 'Born', type: 'date' }, { id: 'place', name: 'Place', type: 'text' }] }, ME);
    const a = k.act('add', { list: old.id, title: 'Ann', fields: { born: '1931-04-12', place: 'Lyon' } }, ME).data.id;
    const b = k.act('add', { list: old.id, title: 'Bob' }, ME).data.id;
    assert.deepEqual(k.store.record(a, ME).record.fields, { born: '1931-04-12', place: 'Lyon' }, 'a card without links: as it was');
    k.store.grant(old.id, BOT.id, 'write', ME);
    assert.ok(k.act('link', { list: old.id, from: a, kind: 'parent', to: b }, BOT).ok, 'an agent links on a list it may write');
    assert.deepEqual(k.store.lists(ME).find((x) => x.id === old.id).fields.map((f) => f.id), ['photo', 'born', 'place', 'parents'], 'only the field it needed, added');
    /* Other lists: no relation field, no link, no tree. */
    const dev = k.act('create-list', { template: 'development' }, ME).data;
    const x = k.act('add', { list: dev.id, title: 'x' }, ME).data.id; const y = k.act('add', { list: dev.id, title: 'y' }, ME).data.id;
    assert.match(k.act('link', { list: dev.id, from: x, kind: 'parent', to: y }, ME).text, /has no field for this/);
    assert.match(k.act('field', { list: dev.id, add: { name: 'Kin', type: 'relation' } }, ME).text, /for a People list/);
    assert.match(k.act('edit-list', { list: dev.id, view: 'tree' }, ME).text, /People list's view/);
    /* Retyped to People: every card and field kept, and links taken. */
    const simple = k.act('create-list', { template: 'simple', title: 'Friends' }, ME).data;
    k.act('field', { list: simple.id, add: { name: 'Phone', type: 'text' } }, ME);
    const s1 = k.act('add', { list: simple.id, title: 'Sam', fields: { Phone: '0102' }, description: 'met in 2001' }, ME).data.id;
    const s2 = k.act('add', { list: simple.id, title: 'Alex' }, ME).data.id;
    assert.ok(k.act('retype', { list: simple.id, template: 'people' }, ME).ok);
    assert.ok(k.act('link', { list: simple.id, from: s1, kind: 'other', to: s2, label: 'friend' }, ME).ok);
    assert.ok(k.act('date', { list: simple.id, card: s1, day: '2001', label: 'Met' }, ME).ok);
    const r = k.store.record(s1, ME).record;
    assert.equal(r.description, 'met in 2001'); assert.equal(r.fields.phone, '0102');
    assert.deepEqual(r.fields.links, [{ id: s2, label: 'friend' }]);
    assert.ok(k.act('retype', { list: simple.id, template: 'people' }, ME).ok, 'retyped again: nothing lost');
    assert.deepEqual(k.store.record(s1, ME).record.fields.links, [{ id: s2, label: 'friend' }]);
});
test('family: the commands and the MCP tools say it in words (link, unlink, date, view)', () => {
    assert.deepEqual(read(['link', 'Family', 'Henri', 'parent', 'Paul', 'Berthier', '--detail', 'adoptive']), ['link', { list: 'Family', from: 'Henri', kind: 'parent', to: 'Paul Berthier', detail: 'adoptive', since: undefined, until: undefined, label: undefined, back: undefined }]);
    assert.equal(read(['link', 'Family', 'A', 'partner', 'B', '--from', '1985-06-01'])[1].since, '1985-06-01');
    assert.deepEqual(read(['unlink', 'Family', 'A', 'B']), ['unlink', { list: 'Family', from: 'A', to: 'B' }]);
    assert.deepEqual(read(['date', 'Family', 'A', '1956', 'Baptism']), ['date', { list: 'Family', card: 'A', day: '1956', label: 'Baptism', remove: false }]);
    assert.ok(read(['date', 'Family', 'A', '1956']).refused);
    assert.deepEqual(read(['view', 'Family', 'tree']), ['edit-list', { list: 'Family', view: 'tree' }]);
    for (const v of ['link', 'unlink', 'date', 'view']) { assert.ok(TOOLS.some((t) => t.name === v), v); assert.match(HELP, new RegExp(`binder ${v} `)); }
    assert.deepEqual(asked('link', { list: 'f', from: '1', kind: 'partner', to: '2', from_day: '1985' })[1].since, '1985');
    const k = keeper(tmp());
    const { l } = family(k);
    k.store.grant(l.id, BOT.id, 'write', ME);
    /* The view opens for everyone: an agent needs the right to change a list's settings, as before (19-12). */
    assert.match(k.act(...read(['view', l.id, 'tree']), BOT).text, /has not allowed an agent to change the fields or the view/, 'off by default: refused');
    const ro = { id: 'agent:reader', kind: 'agent', name: 'Reader' };
    k.store.grant(l.id, ro.id, 'read', ME);
    k.store.editSettings({ agentFields: true }, ME);
    assert.equal(k.act(...read(['view', l.id, 'tree']), BOT).text, 'Family now opens in its tree view.', 'allowed by a person: set');
    assert.doesNotMatch(String(k.act(...read(['view', l.id, 'cards']), ro).text), /now opens in/, 'a read-only agent: refused');
    assert.equal(k.act('show', { list: l.id }, ME).data.list.view, 'tree', 'the view as it was');
    k.store.editSettings({ agentFields: false }, ME);
    assert.match(k.act('edit-list', { list: l.id, fields: [] }, BOT).text, /has not allowed an agent to change the fields/);
    assert.match(k.act('show', { list: l.id }, ME).text, /binder link LIST A KIND B -- A is B's KIND/);
});
test('the family tree: generations down, couples side by side, children under them in birth order; the rest not placed', async () => {
    const { treeLayout, circleLayout, lifeOf, yearOf, familyName, TREE } = await import('../ui/binder-ui.js');
    /* A family line's name: the surname, never a note written in the title. */
    assert.deepEqual(['Ann Smith (baker)', 'Ann Smith « Granny »', 'Tom, neighbour in Leeds', 'ME Ann (Mum)', 'Ann and Paul Smith', 'Ann and Paul (shop), Leeds', 'Ann', 'Paul Smith (the younger)'].map((t) => familyName({ title: t, fields: {} })),
        ['Smith', 'Smith', '', '', 'Smith', '', '', 'Smith']);
    assert.equal(familyName({ title: 'Ann Smith', fields: { maiden: 'Jones' } }), 'Jones', 'the birth name first');
    const k = keeper(tmp());
    const { l, add, link } = family(k);
    const a = add('Henri', { born: '1921', died: '1998' }); const b = add('Lucie', { born: 'about 1925' });
    const c = add('Paul', { born: '1952' }); const d = add('Claire', { born: '1950' }); const e = add('Anne', { born: '1953' }); const f = add('Léo', { born: '1982' });
    const lone = add('Rose');
    link({ from: a, kind: 'partner', to: b, detail: 'married', since: '1948' });
    for (const ch of [c, d]) { link({ from: a, kind: 'parent', to: ch }); link({ from: b, kind: 'parent', to: ch }); }
    link({ from: c, kind: 'partner', to: e }); link({ from: c, kind: 'parent', to: f }); link({ from: e, kind: 'parent', to: f, detail: 'step' });
    link({ from: lone, kind: 'other', to: f, label: 'friend' });
    const t = treeLayout(k.store.list(l.id, ME).list, k.store.list(l.id, ME).records);
    const at = Object.fromEntries(t.people.map((p) => [p.id, p]));
    assert.deepEqual([a, b, c, d, e, f].map((id) => at[id].g), [0, 0, 1, 1, 1, 2], 'parents up, children down, a partner on their row');
    assert.deepEqual(t.unplaced.map((r) => r.id), [lone], 'a friend only is not in the tree');
    assert.ok(at[d].x < at[c].x, 'brothers and sisters in birth order');
    assert.equal(Math.abs(at[c].x - at[e].x), TREE.CW + TREE.CG, 'a couple side by side');
    assert.ok(t.couples.every((x) => x.adjacent));
    assert.deepEqual(t.families.find((x) => x.parents.includes(c)).children, [{ id: f, detail: 'step' }]);
    assert.equal(lifeOf(at[a].r), '° 1921 – † 1998'); assert.equal(lifeOf(at[c].r), '° 1952'); assert.equal(lifeOf({ fields: {} }), '', 'nothing known, nothing written'); assert.equal(lifeOf({ fields: { died: '1917' } }), '° ? – † 1917');
    assert.equal(yearOf('about 1925', { 'about-short': 'v.' }), 'v. 1925');
    const cir = circleLayout(k.store.list(l.id, ME).list, k.store.list(l.id, ME).records, c);
    assert.deepEqual(cir.groups.map((g) => [g.group, g.count]), [['parents', 2], ['partners', 1], ['children', 1], ['siblings', 1]]);
    assert.deepEqual(circleLayout(k.store.list(l.id, ME).list, k.store.list(l.id, ME).records, f, { hide: new Set(['label:friend']) }).groups.find((g) => g.group === 'label:friend'), { group: 'label:friend', count: 1, hidden: true });
    /* Two hundred: no two cards on one another. */
    const k2 = keeper(tmp()); const big = family(k2);
    let prev = [big.add('A0'), big.add('B0')]; big.link({ from: prev[0], kind: 'partner', to: prev[1] });
    for (let i = 0; i < 66; i++) { const ch = big.add(`C${i}`, { born: String(1900 + i) }); big.link({ from: prev[0], kind: 'parent', to: ch }); big.link({ from: prev[1], kind: 'parent', to: ch });
        const p = big.add(`P${i}`); big.link({ from: ch, kind: 'partner', to: p }); const g = big.add(`G${i}`); big.link({ from: ch, kind: 'parent', to: g }); if (i % 11 === 10) prev = [ch, p]; }
    const T = treeLayout(big.l, k2.store.list(big.l.id, ME).records);
    assert.equal(T.people.length, 200);
    const rows = {}; for (const p of T.people) (rows[p.g] ??= []).push(p.x);
    for (const xs of Object.values(rows)) { xs.sort((x, y) => x - y); for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= TREE.CW, 'no overlap'); }
    assert.ok(T.people.every((p) => p.x >= 0 && p.x + TREE.CW <= T.width), 'all on the canvas');
});
test('the family tree around a person: their own family on one side, their partner\'s family on the other, the rest after', async () => {
    const { treeLayout, TREE } = await import('../ui/binder-ui.js');
    const k = keeper(tmp());
    const { l, add, link } = family(k);
    const couple = (x, y, kids) => { link({ from: x, kind: 'partner', to: y }); for (const c of kids) { link({ from: x, kind: 'parent', to: c }); link({ from: y, kind: 'parent', to: c }); } };
    /* His side, hers, and a family of strangers born in between (birth order alone would put them in the middle). */
    const [h1, h2, hs, me] = [add('Ash', { born: '1900' }), add('Bea', { born: '1902' }), add('Cal', { born: '1925' }), add('Dan', { born: '1930' })];
    couple(h1, h2, [hs, me]);
    const [o1, o2, o3] = [add('Odo', { born: '1901' }), add('Opa', { born: '1903' }), add('Oli', { born: '1928' })];
    couple(o1, o2, [o3]);
    const [w1, w2, ws, wife] = [add('Wes', { born: '1904' }), add('Wyn', { born: '1906' }), add('Wil', { born: '1929' }), add('Zoe', { born: '1932' })];
    couple(w1, w2, [ws, wife]);
    const [k1, k2] = [add('Kit', { born: '1960' }), add('Kim', { born: '1962' })];
    couple(me, wife, [k1, k2]);
    const records = k.store.list(l.id, ME).records;
    const t = treeLayout(k.store.list(l.id, ME).list, records, { focus: me });
    const x = Object.fromEntries(t.people.map((p) => [p.id, p.x]));
    assert.equal(Math.abs(x[me] - x[wife]), TREE.CW + TREE.CG, 'the couple side by side');
    assert.ok([h1, h2, hs].every((id) => x[id] < x[me]) && [w1, w2, ws].every((id) => x[id] > x[wife]), 'his family on his side, hers on hers');
    const hers = Math.max(x[w1], x[w2], x[ws]); assert.ok([o1, o2, o3].every((id) => x[id] > hers), 'the strangers after: nothing between a partner and her family');
    assert.ok(Math.abs(x[wife] - (x[w1] + x[w2]) / 2) <= 2 * (TREE.CW + TREE.CG), 'her parents near her');
    assert.ok(t.couples.every((c) => c.adjacent), 'every couple side by side');
    /* No two cards on one another; the same drawing for the same tree. */
    const rows = {}; for (const p of t.people) (rows[p.g] ??= []).push(p.x);
    for (const xs of Object.values(rows)) { xs.sort((a, b) => a - b); for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= TREE.CW); }
    assert.deepEqual(treeLayout(k.store.list(l.id, ME).list, records.map((r) => ({ ...r })), { focus: me }).people.map((p) => p.x), t.people.map((p) => p.x));
    /* Centred on a child: the parents' couple is the middle. */
    const t2 = treeLayout(k.store.list(l.id, ME).list, records, { focus: k1 }); const x2 = Object.fromEntries(t2.people.map((p) => [p.id, p.x]));
    assert.ok(x2[h1] < x2[me] && x2[w1] > x2[wife]);
});
test('the family tree: brothers and sisters of unknown parents kept on both cards, side by side, one row; a remarriage said', async () => {
    const { treeLayout, kinship, TREE } = await import('../ui/binder-ui.js');
    const k = keeper(tmp());
    const { l, add, link } = family(k);
    const [ray, rog, ivy, eve, gus] = [add('Ray'), add('Rog'), add('Ivy'), add('Eve'), add('Gus')];
    assert.match(link({ from: rog, kind: 'brother', to: ray }).text, /are brothers or sisters \(parents not known\)/);
    assert.deepEqual(k.store.record(ray, ME).record.fields.siblings, [{ id: rog }], 'kept on the other card alike');
    assert.ok(k.store.record(ray, ME).kin.siblings.some((x) => x.id === rog && x.kept));
    assert.match(link({ from: rog, kind: 'sœur', to: ray, label: 'x' }).text, /are brothers or sisters/);
    /* Ivy married Ray, then Gus after their separation; Eve is Ray's daughter. */
    link({ from: ivy, kind: 'partner', to: ray, detail: 'married', since: '1950', until: '1960' });
    link({ from: ivy, kind: 'partner', to: gus, since: '1962' });
    link({ from: ray, kind: 'parent', to: eve });
    const list = k.store.list(l.id, ME).list; const records = k.store.list(l.id, ME).records;
    assert.deepEqual(kinship(list, records).k.get(rog).siblings, [ray]);
    const t = treeLayout(list, records, { focus: ray });
    const at = Object.fromEntries(t.people.map((p) => [p.id, p]));
    assert.equal(at[rog].y, at[ray].y, 'brothers on one row');
    assert.deepEqual(t.sibs.map((x) => [...x].sort()), [[ray, rog].sort()]);
    assert.ok(Math.abs(at[rog].x - at[ray].x) <= 2 * (TREE.CW + TREE.CG), 'near each other');
    const again = Object.fromEntries(t.couples.map((c) => [[c.a, c.b].sort().join('|'), c.again]));
    assert.equal(again[[ivy, ray].sort().join('|')], false, 'the first union plain');
    assert.equal(again[[ivy, gus].sort().join('|')], true, 'the one after it a remarriage');
    /* Unlinked: both ways. */
    assert.ok(k.act('unlink', { list: l.id, from: ray, to: rog }, ME).ok);
    assert.equal(k.store.record(rog, ME).record.fields.siblings, undefined);
});
test('the family tree, Compact: the same family in smaller boxes, nothing on one another', async () => {
    const { treeLayout, TREE, TREE_COMPACT } = await import('../ui/binder-ui.js');
    const k = keeper(tmp());
    const { l, add, link } = family(k);
    const [a, b, c, d, e] = [add('Ash'), add('Bea'), add('Cal'), add('Dan'), add('Eve')];
    link({ from: a, kind: 'partner', to: b }); for (const x of [c, d, e]) { link({ from: a, kind: 'parent', to: x }); link({ from: b, kind: 'parent', to: x }); }
    const list = k.store.list(l.id, ME).list; const records = k.store.list(l.id, ME).records;
    const big = treeLayout(list, records, { focus: a }); const small = treeLayout(list, records, { focus: a, compact: true });
    assert.equal(big.dims, TREE); assert.equal(small.dims, TREE_COMPACT);
    assert.ok(small.width < big.width && small.height < big.height, 'smaller whole');
    const row = small.people.filter((p) => p.g === 1).map((p) => p.x).sort((x, y) => x - y);
    for (let i = 1; i < row.length; i++) assert.ok(row[i] - row[i - 1] >= TREE_COMPACT.CW, 'no box on another');
    assert.deepEqual(treeLayout(list, records, { focus: a }).people.map((p) => p.x), big.people.map((p) => p.x), 'Détaillé drawn the same after Compact');
});
test('family: "this is me" -- a person says which card is them; theirs alone, read back on the list, gone with the card', () => {
    const k = keeper(tmp());
    const { l, add } = family(k);
    const a = add('Ash'); const b = add('Bea');
    const OTHER = { id: 'person:other', kind: 'person', name: 'Other' };
    k.store.grant?.(l.id, OTHER.id, 'read', ME);
    assert.match(k.act('me', { list: l.id, card: a }, ME).text, /is you in Family/);
    assert.equal(k.store.list(l.id, ME).list.me, a, 'read back on the list');
    assert.equal(k.act('me', { list: l.id, card: a }, BOT).ok, false, 'only a person says who they are');
    if (k.store.grant) assert.equal(k.store.list(l.id, OTHER).list.me, undefined, 'never who the others are');
    assert.match(k.act('me', { list: l.id }, ME).text, /No card is you/);
    assert.equal(k.store.list(l.id, ME).list.me, undefined);
    k.act('me', { list: l.id, card: b }, ME); k.act('delete', { id: b }, ME);
    assert.equal(k.store.list(l.id, ME).list.me, undefined, 'gone with its card');
});
test('the Relations view: offered on a People list alone; the tree drawn, a card opens on a tap, the list kept for a screen reader; a card\'s family rows', async () => {
    class Node { constructor() { this.childNodes = []; } append(...k) { for (const c of k) { c.parent = this; this.childNodes.push(c); } }
        replaceChildren(...k) { this.childNodes = []; this.append(...k); } remove() { if (this.parent) this.parent.childNodes = this.parent.childNodes.filter((c) => c !== this); }
        get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.childNodes = [new Text(String(t))]; } }
    class Text extends Node { constructor(t) { super(); this.data = t; } get textContent() { return this.data; } }
    class El extends Node { constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; this.style = { props: {}, setProperty(k, v) { this.props[k] = String(v); } }; }
        setAttribute(k, v) { this.attrs[k] = String(v); } set className(v) { this.attrs.class = String(v); } get className() { return this.attrs.class ?? ''; }
        addEventListener(k, f) { this.on[k] = f; } focus() {} querySelector() { return null; } hasAttribute(k) { return k in this.attrs; } toggleAttribute(k, on) { if (on) this.attrs[k] = ''; else delete this.attrs[k]; } }
    const all = (n, f, out = []) => { if (n instanceof El && f(n)) out.push(n); for (const c of n.childNodes ?? []) all(c, f, out); return out; };
    const names = ['document', 'Node', 'window', 'requestAnimationFrame'];
    const was = Object.fromEntries(names.map((n) => [n, globalThis[n]]));
    Object.assign(globalThis, { Node, window: {}, requestAnimationFrame: () => 0,
        document: { createElement: (t) => new El(t), createTextNode: (t) => new Text(t), addEventListener() {}, removeEventListener() {} } });
    const settle = () => new Promise((r) => setTimeout(r, 20));
    try {
        const k = keeper(tmp());
        const { l, add, link } = family(k);
        const a = add('Henri', { born: '1921' }); const b = add('Lucie'); const c = add('Paul'); add('Rose'); const g = add('Gil');
        link({ from: g, kind: 'other', to: a, label: 'neighbour' });
        link({ from: a, kind: 'partner', to: b, detail: 'married' }); link({ from: a, kind: 'parent', to: c }); link({ from: b, kind: 'parent', to: c });
        k.act('create-list', { template: 'development' }, ME);
        const root = new El('div');
        const b2 = mount(root, { call: async (op, args) => k.act(op, args, ME), lang: 'en', place: { list: l.id } });
        await settle();
        const tab = all(root, (e) => e.attrs['data-view'] === 'tree')[0];
        assert.ok(tab, 'a People list offers its relations'); assert.equal(tab.textContent, '⚭relations', 'its sign, then its word (19-12: one line of views on a phone)');
        tab.on.click(); await settle();
        const cards = all(root, (e) => (e.attrs.class ?? '').startsWith('binder-tcard') && e.attrs['data-record']);
        assert.deepEqual(cards.map((e) => e.attrs['data-record']).sort(), [a, b, c].sort());
        assert.ok(cards.find((e) => e.attrs['data-record'] === a).textContent.includes('° 1921'));
        assert.ok(all(root, (e) => (e.attrs.class ?? '') === 'binder-tree-outline').length, 'the tree as a list');
        assert.ok(all(root, (e) => (e.attrs.class ?? '').includes('binder-unplaced-chip')).some((e) => e.textContent === 'Rose'), 'not placed yet: Rose');
        /* A neighbour is no relative waiting for a place: in the friends' group, under what they are. */
        const friends = all(root, (e) => (e.attrs.class ?? '').includes('binder-tree-friends'))[0];
        assert.ok(friends && friends.textContent.includes('Neighbour') && friends.textContent.includes('Gil'));
        assert.ok(!all(root, (e) => (e.attrs.class ?? '').includes('binder-unplaced binder-tree-aside'))[0].textContent.includes('Gil'), 'not among the not placed');
        assert.ok(all(root, (e) => e.attrs['data-mode'] === 'circle').length, 'the circle, a toggle away');
        /* A card's family: rows, a way to choose a person. */
        await b2.open(c); await settle();
        assert.ok(all(root, (e) => e.attrs['data-kin'] === 'parents')[0].textContent.includes('Henri'));
        assert.ok(all(root, (e) => e.attrs['data-act'] === 'pick-partners').length, '+ Choose a person');
        assert.ok(all(root, (e) => e.attrs['data-act'] === 'is-me').length, '"This is me" offered on a card');
        /* × takes a link away, and "Undo" gives it back as it was. */
        const off = all(root, (e) => e.attrs.class === 'binder-kin-off' && (e.attrs['aria-label'] ?? '').includes('Henri'))[0];
        assert.ok(off, 'a named × for Henri'); off.on.click(); await settle();
        assert.equal(k.act('get', { list: l.id, id: c }, ME).data.kin.parents.some((e) => e.id === a), false, 'unlinked');
        const undo = all(root, (e) => e.attrs['data-act'] === 'undo-unlink')[0];
        assert.ok(undo, 'an Undo after the ×'); undo.on.click(); await settle();
        assert.ok(k.act('get', { list: l.id, id: c }, ME).data.kin.parents.some((e) => e.id === a), 'linked again');
        /* A year alone stays a year: no day made up. */
        await b2.open(a); await settle();
        const head = all(root, (e) => (e.attrs.class ?? '').includes('binder-facts'))[0]?.textContent ?? root.textContent;
        assert.ok(head.includes('1921') && !/January|1 jan/i.test(head), head.slice(0, 200));
        b2.destroy();
        /* Another list: no relations. */
        const root2 = new El('div');
        const b3 = mount(root2, { call: async (op, args) => k.act(op, args, ME), lang: 'en', place: { list: 'development' } });
        await settle();
        assert.equal(all(root2, (e) => e.attrs['data-view'] === 'tree').length, 0, 'other lists: as they were');
        b3.destroy();
    } finally { Object.assign(globalThis, was); }
});
