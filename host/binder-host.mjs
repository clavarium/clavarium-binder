/* THE KEEPER: the side that holds the binder and answers. An application that
 * runs Binder (or `binder serve`) keeps one store, and reads the asks of each
 * agent's folder; a person's changes come straight from the application's page.
 *
 *   const k = keeper(storeDir, { sides: () => [{ dir, who }] });
 *   k.pump();                     answer what was asked since (every second or so)
 *   k.act(op, args, who)          a person's change, from the page: { ok, text, data }
 *   k.due()                       records whose due time came: tell their owners
 *   k.store.onChange(fn)          every change, as the log says it
 *
 * WHO ASKS IS SAID BY THE FOLDER. The application gives each folder its who
 * ({ id, kind: "agent", name }); what an ask says of itself is never believed.
 *
 * An ask too old is answered "too late", never done: the command that sent it
 * gave up waiting and said nothing was changed.
 */
import { appendFileSync, mkdirSync, lstatSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openStore, Refused, oneLine, isMailAttach } from '../server/store.mjs';
import { lines, attachOf, SOURCE_RULE } from '../server/binder.mjs';
import { TEMPLATES } from '../server/templates.mjs';

export { openStore, Refused, TEMPLATES };
/* Older than this, an ask is not done: its command stopped waiting (WAIT_MS) a while ago. */
export const TOO_LATE_MS = 60_000;
/* SMALL FILES (18-11): asks.jsonl and answers.jsonl are a mailbox, not a history (the list's log is). Past
   ROTATE_BYTES the answers keep the last KEEP_MS, written whole by the keeper, their only writer; the asks are put
   aside (asks.jsonl.old, still read) and go after OLD_MS. An ask older than KEEP_MS is history: never answered again. */
export const ROTATE_BYTES = 256 * 1024;
export const KEEP_MS = 60 * 60_000;
export const OLD_MS = 10 * 60_000;

const day = (iso) => String(iso ?? '').slice(0, 10);
const owners = (r) => (r.owners.length ? ` @${r.owners.join(' @')}` : '');
const due = (r) => (r.due ? ` (due ${r.due}${r.remindBefore ? `, remind ${r.remindBefore}d before` : ''})` : '');
/* The first line of a description, as read: without its Markdown marks. */
export const firstLine = (text) => String(text ?? '').split('\n').map((l) => l.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '').trim()).find(Boolean) ?? '';

/* A PRIORITIES MATRIX, as an agent fills it: which fields place a card, on what scale, and who
   carries it -- told where it reads the binder, and again when a card it wrote is not placed. */
export const isMatrix = (l) => ['urgence', 'importance'].every((id) => (l?.fields ?? []).some((f) => f.id === id && f.type === 'number'));
const MATRIX_FIELDS = [
    ['urgence', 'how soon it must be done (100: now)'],
    ['importance', 'how much it matters (100: essential)'],
    ['charge', 'the effort it takes (100: a lot)'],
    ['delegabilite', "the share of the second person on the card, its reinforcement (0: none; 100: they do it all); with nobody second yet, how much someone could take"],
];
/* FAMILY, as an agent reads it (18-12): links by number and name, their kind said. */
const isFamily = (l) => (l?.fields ?? []).some((f) => f.type === 'relation');
const linkWord = (e) => [e.detail, e.from ? `from ${e.from}` : '', e.to ? `to ${e.to}` : ''].filter(Boolean).join(', ');
const kinLine = (e) => `#${e.id} ${e.title}${linkWord(e) ? ` (${linkWord(e)})` : ''}`;
export const FAMILY_GUIDE = 'Family: binder link LIST A KIND B -- A is B\'s KIND: parent, child, partner, or other with --label (friend, godparent; --back godchild for the other side). Cards by number or name. --detail adoptive|step (parent), married|civil|partner (partner), --from/--to DAY (a wedding, a divorce). binder unlink LIST A B; binder date LIST A DAY "label" (a baptism, a move). Days: 1921-03-04, 1921, about 1850, before 1900.';
const ownerIds = (records) => [...new Set(records.flatMap((r) => r.owners ?? []))];
export function matrixGuide(l, ids = [], people = []) {
    const has = (id) => l.fields.some((f) => f.id === id);
    return ['This binder is a priorities matrix: give every card these numbers, 0 to 100 --',
        ...MATRIX_FIELDS.filter(([id]) => has(id)).map(([id, what]) => `  ${id}: ${what}`),
        `  binder edit ID --field urgence=80 --field importance=70${has('charge') ? ' --field charge=40' : ''}${has('delegabilite') ? ' --field delegabilite=20' : ''}`,
        ...ownerGuide(ids, people),
        SOURCE_RULE,
        'A card in time -- pick what fits each card, at add or with edit:',
        '  a start, when it cannot begin before a day or work begins then: --start 2027-05-12 (the matrix hides it until then)',
        '  a due, for a real deadline: --due 2026-12-20',
        '  urgency rising by itself as the due nears: --due 2026-12-20 --urgency-from 2026-12-01',
        '  a course, urgency and importance planned over days: --course "2026-12-01 40 60 linear; due-3 90 80 ease-in"',
        '  a recurring task: --repeat 7',
        '  a fixed point (urgence and importance, no date): only a standing priority with no date',
        'A course in full: urgency and importance at 2 to 4 dates, either or both changing, and the card moves between them by itself each day: binder edit ID --course "2026-11-10 40 60 linear; 2026-11-20 80 70 ease-in; 2026-11-30 95 90 linear" (day, urgency, importance, how it goes to the next: linear, ease-in, ease-out, ease-in-out, steps). A day is fixed (2026-11-20) or tied to the due date (due, due-7, due+3: days before or after it, following it when the due date moves); mix both as fits. Use it when you know how a card will evolve; --course none removes it. A card for later (in six months) gets a start: binder edit ID --start 2027-05-12; before that day the matrix does not show it.'].join('\n');
}
/* Who may carry a card, by id: the person you work for first, then yourself ("me"), the other
   conversations, nobody. Without a roster, the ids already on the binder. */
export function ownerGuide(ids = [], people = []) {
    const persons = people.filter((p) => p.kind === 'person');
    const agents = people.filter((p) => p.kind === 'agent').map((p) => p.id);
    if (!persons.length) return [`Who carries it (its owner): a person's id for theirs, "me" for yours, "none" for nobody${ids.length ? ` (ids on this binder: ${ids.join(', ')})` : ''}: binder edit ID --owner ...`];
    const mine = persons.filter((p) => p.me);
    return ['Who carries it (its owner) -- give every card one, it colours its point: binder edit ID --owner ...',
        ...(mine.length ? mine : persons.slice(0, 1)).map((p) => `  the person you work for: --owner ${p.id} (${p.name})`),
        ...persons.filter((p) => !(mine.length ? mine : persons.slice(0, 1)).includes(p)).slice(0, 6).map((p) => `  another person: --owner ${p.id} (${p.name})`),
        '  yourself, this conversation: --owner me',
        `  another conversation: --owner conversation:NAME${agents.length ? ` (${agents.slice(0, 6).join(', ')}${agents.length > 6 ? ', ...' : ''})` : ''}`,
        '  someone outside, by name: --owner "Sébastien" (a name is kept as it is written)',
        '  nobody yet: --owner none',
        '  two people on one card: the first carries it, the second comes in as reinforcement: --owner <who carries it>,<the reinforcement>',
        '    delegabilite is the reinforcement\'s share of the work (0: none, 100: they do it all) -- the same meaning whoever carries it',
        '    with a reinforcement named it is 5 at least: a second person with no share would not be on the card',
        '  the person sees on their matrix only what they carry or come in on; a card of nobody\'s waits below it',
        '  everyone who may carry one: binder people'];
}
/* What a card on a matrix still lacks to be placed and read: said after it is written. */
export function matrixMissing(l, r, via = 'cli') {
    if (!isMatrix(l)) return '';
    const lack = r.course ? [] : ['urgence', 'importance'].filter((id) => r.fields?.[id] === undefined && !(id === 'urgence' && r.urgencyFrom && r.due));
    const out = [];
    const cli = via === 'cli';
    if (lack.length) out.push(cli ? `Not on the matrix yet: it needs ${lack.join(' and ')} (0 to 100): binder edit ${r.id} ${lack.map((id) => `--field ${id}=..`).join(' ')}. "binder show ${l.id}" says what each means.`
        : `Not on the matrix yet: it needs ${lack.join(' and ')} (0 to 100): the edit tool, id ${r.id}, fields { ${lack.map((id) => `${id}: ..`).join(', ')} }. The show tool (list ${l.id}) says what each means.`);
    if (!(r.owners ?? []).length) out.push(cli ? `Nobody carries it: binder edit ${r.id} --owner <the person's id> (theirs), me (yours), or leave it. "binder people" gives the ids.`
        : `Nobody carries it: the edit tool, id ${r.id}, owner: the person's id (theirs), "me" (yours), or leave it. The people tool gives the ids.`);
    return out.join('\n');
}

/* After an agent's add on a matrix with no due, start or course: a point fixed in time, said so (16-12). */
/* Each nudge in two wordings: the command's (binder ...), and one for a caller by MCP or any other host (the tools by
   their names, no command), so a host relays it as it is (the MCP server asks with via: 'mcp'). */
export const noDates = (id, via = 'cli') => (via === 'cli'
    ? `Fixed point with no dates: if it has a start, a deadline or grows urgent, set --start / --due / --urgency-from / --course (binder edit ${id} ...).`
    : `Fixed point with no dates: if it has a start, a deadline or grows urgent, set start / due / urgencyFrom / course with the edit tool (id ${id}).`);

/* After an agent's add with nothing attached: where its source goes, while the agent still has it at hand. */
export const noSource = (id, via = 'cli') => (via === 'cli'
    ? `No source attached: if this card comes from a mail, a file or an event, attach it now: binder attach ${id} mail "mail:TARGET/MESSAGE-ID" "subject · sender · date", binder attach ${id} event EVENT-ID "title · date", binder attach ${id} file /work/PATH (MCP: attach; next time, add --attach REF).`
    : `No source attached: if this card comes from a mail, a file or an event, attach it now with the attach tool: id ${id}, kind mail, event or file, its ref (mail:TARGET/MESSAGE-ID, the event's id, /work/PATH) and a title; next time, give add its attach.`);
/* What an add by an agent is answered with, after it: what a matrix card lacks, a dateless matrix point, no source.
   `card`: what store.record gives ({ list, record }); for a host that adds by itself (an API tool) too. */
export function addNudges(card, who, via = 'cli') {
    const { list: l, record: r } = card;
    const agent = who?.kind !== 'person' && l.access === 'write';
    return [matrixMissing(l, r, via), agent && isMatrix(l) && !r.due && !r.start && !r.course ? noDates(r.id, via) : '', agent && !r.attached.length ? noSource(r.id, via) : ''].filter(Boolean);
}

/* ---- what an agent reads: plain lines ---- */
export function say(op, data, list, people = []) {
    switch (op) {
        case 'lists': return data.length === 0 ? 'You were given no list.'
            : ['Your lists:', ...data.map((l) => `  ${l.title} [${l.id}]: ${l.count} record${l.count === 1 ? '' : 's'}, ${l.access === 'write' ? 'you may change it' : l.access === 'add' ? 'you may add to it, and see only what you added' : 'read only'}`),
                'See one: binder show LIST'].join('\n');
        case 'show': {
            const { list: l, records } = data;
            const out = [`${l.title} [${l.id}]${l.access === 'write' ? '' : l.access === 'add' ? ' (add only: what you added)' : ' (read only)'}: ${records.length} record${records.length === 1 ? '' : 's'}`];
            for (const st of l.states) {
                const here = records.filter((r) => r.state === st.id);
                if (!here.length) continue;
                out.push(`${st.name}${st.gate ? ' (a person approves)' : ''}:`);
                for (const r of here) {
                    out.push(`  #${r.id} ${r.title}${owners(r)}${due(r)}${r.repeat ? ` ↻${typeof r.repeat === 'number' ? ` ${r.repeat}d` : ''}` : ''}${r.attached.length ? ` [${r.attached.length} attached]` : ''}`);
                    if (r.description) out.push(`      ${firstLine(r.description).slice(0, 120)}`);
                    if (isFamily(l)) {
                        const fam = l.fields.filter((f) => f.type === 'relation' && Array.isArray(r.fields?.[f.id]) && r.fields[f.id].length)
                            .map((f) => `${f.name.toLowerCase()} ${r.fields[f.id].map((e) => `#${e.id}${e.back ?? e.label ? ` ${e.back ?? e.label}` : ''}${e.detail ? ` ${e.detail}` : ''}`).join(', ')}`);
                        if (fam.length) out.push(`      ${fam.join('; ')}`);
                    }
                }
            }
            if (l.states.some((x) => x.gate)) out.push('Past a gate, only what a person approved.');
            if (isMatrix(l)) out.push(matrixGuide(l, ownerIds(records), people));
            if (isFamily(l) || l.template === 'people') out.push(FAMILY_GUIDE);
            return out.join('\n');
        }
        case 'get': {
            const { record: r, list: l, history } = data;
            const st = l.states.find((x) => x.id === r.state);
            const out = [`#${r.id} ${r.title}`, `  list: ${l.title}; state: ${st?.name ?? r.state}${r.approved ? ' (approved)' : ''}${r.archived ? '; archived' : ''}${owners(r) ? `; owners:${owners(r)}` : ''}${due(r)}`];
            if (r.repeat) out.push(`  recurrent ↻: ${typeof r.repeat === 'number' ? `every ${r.repeat} days` : 'no fixed rhythm'} (a move to done reopens it, shifting its due)`);
            if (r.start) out.push(`  start: ${r.start} -- before it, a matrix does not show it; --start none removes it`);
            if (r.course) out.push(`  course: ${r.course.map((p) => `${p.at} ${p.u} ${p.i} ${p.ease}`).join('; ')} -- urgency and importance move between these days by themselves; --course none removes it`);
            if (r.urgencyFrom) out.push(`  urgency: automatic, rising from ${r.urgencyFrom} to its due date${r.due ? '' : ' (no due date yet: none until one is set)'}; --urgency-from none sets it by hand`);
            if (r.description) out.push('Description:', ...r.description.split('\n').map((x) => (x ? `  ${x}` : '')));
            else out.push('No description yet: give one (what it is and why, 1-3 lines for a person) with binder edit ID --description "...".');
            if (!r.attached.length) out.push('Nothing attached yet: attach the sources it stands on (the message that asked, a mail, a file, a commit, a link) with binder attach ID KIND REF "title" -- rather than their text in the card.');
            for (const f of l.fields) if (r.fields[f.id] !== undefined && f.type !== 'relation' && f.type !== 'dates') out.push(`  ${f.name}: ${r.fields[f.id]}${r.cover === `field:${f.id}` ? ' (cover)' : ''}`);
            for (const f of l.fields) if (f.type === 'dates' && Array.isArray(r.fields[f.id]) && r.fields[f.id].length) out.push(`  ${f.name}: ${r.fields[f.id].map((d) => `${d.day} ${d.label}`).join('; ')}`);
            if (data.kin) {
                const k = data.kin;
                const row = (name, list, fn = kinLine) => (list.length ? [`  ${name}: ${list.map(fn).join(', ')}`] : []);
                const fam = [...row('parents', k.parents), ...row('partners', k.partners), ...row('children', k.children), ...row('brothers and sisters', k.siblings, (e) => `#${e.id} ${e.title}`),
                    ...row('linked', [...k.links, ...k.linkedFrom], (e) => `${e.label || 'linked'} #${e.id} ${e.title}`)];
                out.push(...(fam.length ? ['Family:', ...fam] : ['Family: no link yet (binder link LIST A parent|child|partner|other B).']));
            }
            { const lacks = matrixMissing(l, r); if (lacks) out.push(lacks); }
            if (r.notes.length) { out.push('Notes:'); r.notes.forEach((n, i) => out.push(`  ${i + 1}. ${day(n.at)} ${n.by.name}: ${n.text.replace(/\n/g, '\n    ')}${n.edited ? ' (edited)' : ''}`)); }
            if (r.attached.length) { out.push('Attached:'); for (const a of r.attached) out.push(`  ${a.kind} ${a.kind === 'record' ? `#${a.ref}` : a.ref}${a.title ? ` "${a.title}"` : ''}${r.cover === a.id ? ' (cover)' : ''}`); }
            out.push(`History: ${history.length} change${history.length === 1 ? '' : 's'}, the last ${history.length ? `${day(history.at(-1).at)} by ${history.at(-1).by.name}` : 'none'}.`);
            return out.join('\n');
        }
        case 'search': return data.length === 0 ? 'Nothing found.' : data.map((r) => `#${r.id} ${r.title} (${list(r.list)})`).join('\n');
        case 'add': return [`Added #${data.id}: ${data.title}.`, ...(data.sources ? [`Attached: ${data.sources}.`] : []), ...(data.missed ?? []).map((m) => `Not attached: ${m}`)].join('\n');
        case 'edit': return `Changed #${data.id}.`;
        case 'move': return `#${data.id} is now ${data.stateName}.`;
        case 'note': return 'Noted.';
        case 'edit-note': return 'The note is changed.';
        case 'attach': return 'Attached.';
        case 'link': {
            const { kind, a, b, link: e } = data;
            const w = linkWord(e ?? {});
            if (kind === 'partner') return `Linked: #${a.id} ${a.title} and #${b.id} ${b.title} are partners${w ? ` (${w})` : ''}.`;
            if (kind === 'sibling') return `Linked: #${a.id} ${a.title} and #${b.id} ${b.title} are brothers or sisters (parents not known).`;
            if (kind === 'other') return `Linked: #${a.id} ${a.title} is ${e.label} of #${b.id} ${b.title}${e.back ? `; ${b.title}'s side reads ${e.back}` : ''}.`;
            return `Linked: #${a.id} ${a.title} is ${kind === 'parent' ? 'a parent' : 'a child'} of #${b.id} ${b.title}${w ? ` (${w})` : ''}.`;
        }
        case 'me': return data.card ? `#${data.card.id} ${data.card.title} is you in ${data.list.title}.` : `No card is you in ${data.list.title}.`;
        case 'unlink': return `Unlinked #${data.a.id} ${data.a.title} and #${data.b.id} ${data.b.title}.`;
        case 'date': return `#${data.card.id} ${data.card.title}: ${data.dates.length ? data.dates.map((d) => `${d.day} ${d.label}`).join('; ') : 'no key date'}.`;
        case 'detach': return 'Taken off.';
        case 'archive': return data.archived ? `Archived #${data.id}.` : `Restored #${data.id}.`;
        case 'settings': case 'edit-settings': return `Lists an agent may make: ${data.agentLists}. Columns an agent may change: ${data.agentColumns ? 'yes' : 'no'}. Fields/type an agent may change: ${data.agentFields ? 'yes' : 'no'}.`;
        case 'columns': return `The columns are set: ${(data.states ?? []).map((x) => x.name).join(', ')}.`;
        case 'edit-list': return data.changed === 'view' ? `${data.title} now opens in its ${data.view} view.` : `The columns are set: ${(data.states ?? []).map((x) => x.name).join(', ')}.`;
        case 'field': return `The fields are set: ${(data.fields ?? []).map((x) => x.name).join(', ') || 'none'}.`;
        case 'retype': return `${data.title} is now a ${data.template} list (view: ${data.view}); its fields: ${data.fields.map((f) => f.name).join(', ') || 'none'}.`;
        case 'create-list': return `Made the list ${data.title} [${data.id}], yours to change: binder add ${data.id} "title".`;
        case 'archive-list': return data.archived ? `Archived the list ${data.title} [${data.id}]. A person can restore or delete it.` : `Restored the list ${data.title} [${data.id}].`;
        case 'order-lists': return 'The order of the binders is set.';
        case 'people': return data.length ? ['Who may carry a card (binder edit ID --owner ID):', ...data.map((p) => `  ${p.id}  ${p.name}${p.me ? ' -- the person you work for' : p.you ? ' -- yourself ("me")' : ''}`), '  me  yourself; none  nobody; or a name, for someone outside ("Sébastien")'].join('\n')
            : 'No roster here: "me" for yourself, "none" for nobody, or an id already on a card.';
        default: return 'Done.';
    }
}

export function keeper(dir, { sides = () => [], now = () => Date.now(), people = () => [] } = {}) {
    const store = openStore(dir, { now });
    const titleOf = (id) => store.lists({ id: 'keeper', kind: 'person' }).find((l) => l.id === id)?.title ?? id;
    /* ONE ASK, as `who`: { ok, text, data }. An agent's "me" is its own id. */
    const perform = (op, a = {}, who) => {
        try {
            const me = (list) => (Array.isArray(list) ? list.map((x) => (x === 'me' ? who.id : x)) : list);
            let data;
            switch (op) {
                case 'lists': data = store.lists(who); break;
                case 'show': data = store.list(a.list, who, { state: a.state, mine: a.mine, archived: a.archived, text: a.text, changedSince: a.changedSince, quietFor: a.quietFor }); break;
                case 'get': data = store.record(a.id, who); break;
                case 'search': data = store.search(a.text, who); break;
                case 'add': {
                    /* Its sources, attached at once (--attach, attach: []): each read and checked BEFORE the card is
                       added, so a source named wrong adds nothing; one the store still refuses is said, the card kept. */
                    const given = a.attach === undefined || a.attach === null ? [] : Array.isArray(a.attach) ? a.attach : [a.attach];
                    const sources = given.map((x) => { try { return attachOf(x); } catch (error) { throw new Refused(error.message); } });
                    for (const x of sources) {
                        if (x.kind === 'mail' && !isMailAttach(x.ref)) throw new Refused(`a mail is attached by its ref, as Tether gives it (mail:TARGET/MESSAGE-ID), or a .eml file path -- not ${oneLine(x.ref, 80)}; nothing was added`);
                        if (x.kind === 'link' && !/^https?:\/\//i.test(x.ref)) throw new Refused('a link starts with http:// or https://; nothing was added');
                    }
                    data = store.add(a.list, { title: a.title, description: a.description, state: a.state, fields: a.fields, owners: me(a.owners), due: a.due, remindBefore: a.remindBefore, note: a.note, start: a.start, urgencyFrom: a.urgencyFrom, course: a.course, repeat: a.repeat }, who);
                    if (sources.length) {
                        const missed = [];
                        for (const x of sources) { try { store.attach(data.id, x, who); } catch (error) { if (!(error instanceof Refused)) throw error; missed.push(`${oneLine(x.ref, 80)} (${error.message})`); } }
                        data = { ...data, sources: sources.length - missed.length, missed };
                    }
                    break;
                }
                case 'edit': data = store.edit(a.id, { title: a.title, description: a.description, fields: a.fields, owners: me(a.owners), due: a.due, remindBefore: a.remindBefore, repeat: a.repeat, cover: a.cover, urgencyFrom: a.urgencyFrom, course: a.course, start: a.start }, who); break;
                case 'move': { const r = store.move(a.id, a.state, who, { next: a.next }); data = { ...r, stateName: store.record(r.id, who).list.states.find((x) => x.id === r.state)?.name }; break; }
                case 'note': data = store.note(a.id, a.text, who); break;
                case 'attach': data = store.attach(a.id, { kind: a.kind, ref: a.ref, title: a.title }, who); break;
                case 'link': data = store.link(a.list, { from: a.from, kind: a.kind, to: a.to, detail: a.detail, since: a.since, until: a.until, label: a.label, back: a.back }, who); break;
                case 'unlink': data = store.unlink(a.list, { from: a.from, to: a.to }, who); break;
                case 'me': data = store.me(a.list, { card: a.card }, who); break;
                case 'date': data = store.date(a.list, { card: a.card, day: a.day, label: a.label, remove: !!a.remove }, who); break;
                case 'detach': data = store.detach(a.id, a.what, who); break;
                case 'archive': data = store.archive(a.id, !a.restore, who); break;
                /* A person's, from the page. */
                case 'approve': data = store.approve(a.id, a.yes !== false, who); break;
                case 'delete': data = store.delete(a.id, who); break;
                case 'edit-note': {
                    /* A note by its number, as "get" shows it, or by its id. */
                    const n = /^\d+$/.test(String(a.note ?? '')) ? store.record(a.id, who).record.notes[Number(a.note) - 1]?.id ?? `-${a.note}` : a.note;
                    data = store.editNote(a.id, n, a.text, who); break;
                }
                case 'create-list': data = store.createList({ template: a.template, title: a.title, lang: a.lang }, who); break;
                case 'edit-list': data = store.editList(a.list, { title: a.title, view: a.view, states: a.states, fields: a.fields }, who);
                    if (a.view !== undefined && a.title === undefined && a.states === undefined && a.fields === undefined) data = { ...data, changed: 'view' };
                    break;
                case 'retype': data = store.retype(a.list, { template: a.template, lang: a.lang }, who); break;
                case 'columns': {
                    /* Add or rename a column, keeping every other column (its id, its gate, its "done") as it is,
                       then edit the list with the whole set -- so the gate is never worked around. */
                    const match = (ref) => (x) => x.id === ref || String(x.name ?? x.title ?? '').toLowerCase() === String(ref ?? '').toLowerCase();
                    const l = store.lists(who).find(match(a.list));
                    if (!l) throw new Refused(`no list ${oneLine(a.list, 100) || '(none given)'}`);
                    const states = l.states.map((x) => ({ id: x.id, name: x.name, ...(x.gate ? { gate: true } : {}), ...(x.done ? { done: true } : {}) }));
                    if (a.rename) { const c = states.find(match(a.rename.from)); if (!c) throw new Refused(`no column "${a.rename.from}"`); c.name = oneLine(a.rename.to, 60); }
                    if (a.add) {
                        const name = oneLine(a.add, 60); if (!name) throw new Refused('a column needs a name');
                        let at = states.length;
                        if (a.after !== undefined) { const i = states.findIndex(match(a.after)); if (i >= 0) at = i + 1; }
                        else if (a.before !== undefined) { const i = states.findIndex(match(a.before)); if (i >= 0) at = i; }
                        states.splice(at, 0, { name });
                    }
                    data = store.editList(a.list, { states }, who);
                    break;
                }
                case 'field': {
                    /* Add or remove a field, keeping every other field, then edit the list with the whole set
                       (so the store's rules -- a person's, or an agent's when allowed -- apply to the change). */
                    const match = (ref) => (x) => x.id === ref || String(x.name ?? x.title ?? '').toLowerCase() === String(ref ?? '').toLowerCase();
                    const l = store.lists(who).find(match(a.list));
                    if (!l) throw new Refused(`no list ${oneLine(a.list, 100) || '(none given)'}`);
                    const fields = l.fields.map((x) => ({ id: x.id, name: x.name, type: x.type }));
                    if (a.add) { const name = oneLine(a.add.name, 60); if (!name) throw new Refused('a field needs a name'); fields.push({ name, type: a.add.type }); }
                    if (a.remove) { const i = fields.findIndex(match(a.remove)); if (i < 0) throw new Refused(`no field "${a.remove}"`); fields.splice(i, 1); }
                    data = store.editList(a.list, { fields }, who);
                    break;
                }
                case 'grant': data = store.grant(a.list, a.to, a.access ?? null, who); break;
                case 'archive-list': data = store.archiveList(a.list, a.archived !== false, who); break;
                case 'order-lists': data = store.orderLists(a.order, who); break;
                case 'delete-list': data = store.deleteList(a.list, who); break;
                case 'settings': data = store.settings(who); break;
                case 'edit-settings': data = store.editSettings({ agentLists: a.agentLists, agentColumns: a.agentColumns, agentFields: a.agentFields }, who); break;
                case 'people': data = people().map((p) => (p.id === who.id ? { ...p, you: true } : p)); break;
                case 'templates': data = Object.fromEntries(Object.entries(TEMPLATES).map(([k, t]) => [k, t.name])); break;
                default: return { ok: false, text: `there is no ${oneLine(op, 40)}` };
            }
            /* A card written on a matrix but not placed (or carried by nobody): said at once. */
            let more = '';
            if ((op === 'add' || op === 'edit') && data?.id) {
                try {
                    const d = store.record(data.id, who);
                    /* An agent's card with nothing attached: the nudge, the last line (16-12). */
                    const via = a.via === 'mcp' ? 'mcp' : 'cli';
                    more = op === 'add' ? addNudges(d, who, via).join('\n') : matrixMissing(d.list, d.record, via);
                } catch { /* said without it */ }
            }
            return { ok: true, text: [say(op, data, titleOf, op === 'show' ? people().filter((p) => p.id !== who.id) : []), more].filter(Boolean).join('\n'), data };
        } catch (error) {
            if (error instanceof Refused) return { ok: false, text: error.message };
            throw error;
        }
    };
    /* What each folder asked and was not answered yet. Answered asks are known by the answers file. */
    const pumped = new Map();
    const trimmedTo = new Map();
    const rotate = (side) => {
        const answersFile = join(side.dir, 'answers.jsonl');
        try {
            const a = lstatSync(answersFile, { throwIfNoEntry: false });
            /* Past ROTATE_BYTES, and twice what it kept the last time: a last hour bigger than that is not written again each turn. */
            if (a?.isFile() && a.size > Math.max(ROTATE_BYTES, 2 * (trimmedTo.get(side.dir) ?? 0))) {
                const kept = lines(answersFile).filter((x) => now() - Date.parse(x.at) < KEEP_MS);
                const tmp = `${answersFile}.new`;
                rmSync(tmp, { force: true });
                writeFileSync(tmp, kept.map((x) => `${JSON.stringify(x)}\n`).join(''), { flag: 'wx' });
                renameSync(tmp, answersFile);
                trimmedTo.set(side.dir, lstatSync(answersFile).size);
                pumped.delete(side.dir);
            }
        } catch { /* tried again next turn */ }
        const asksFile = join(side.dir, 'asks.jsonl'); const aside = `${asksFile}.old`;
        try {
            const o = lstatSync(aside, { throwIfNoEntry: false });
            if (o && now() - o.mtimeMs > OLD_MS) { rmSync(aside, { force: true }); pumped.delete(side.dir); }
            else if (!o) {
                const q = lstatSync(asksFile, { throwIfNoEntry: false });
                if (q?.isFile() && q.size > ROTATE_BYTES) { renameSync(asksFile, aside); pumped.delete(side.dir); }
            }
        } catch { /* tried again next turn */ }
    };
    const pump = () => {
        let n = 0;
        for (const side of sides()) {
            /* Only what was added since the last turn (18-11): the answered asks and those still open, kept up to date. */
            rotate(side);
            const answers = lines(join(side.dir, 'answers.jsonl'));
            const asks = lines(join(side.dir, 'asks.jsonl'));
            const asideRows = lines(join(side.dir, 'asks.jsonl.old'));
            let st = pumped.get(side.dir);
            if (!st || answers.length < st.answers || asks.length < st.asks || asideRows.length < st.aside) { st = { answers: 0, asks: 0, aside: 0, answered: new Set(), open: new Map() }; pumped.set(side.dir, st); }
            for (let i = st.answers; i < answers.length; i++) { st.answered.add(answers[i].ask); st.open.delete(answers[i].ask); }
            st.answers = answers.length;
            const take = (q) => { if (typeof q.id === 'string' && !st.answered.has(q.id) && now() - Date.parse(q.at) < KEEP_MS) st.open.set(q.id, q); };
            for (let i = st.aside; i < asideRows.length; i++) take(asideRows[i]);
            for (let i = st.asks; i < asks.length; i++) take(asks[i]);
            st.aside = asideRows.length; st.asks = asks.length;
            const answered = st.answered;
            for (const q of [...st.open.values()]) {
                st.open.delete(q.id);
                if (typeof q.id !== 'string' || answered.has(q.id)) continue;
                const late = !(now() - Date.parse(q.at) < TOO_LATE_MS);
                /* One ask that breaks is answered so, and never holds up the ones after it (nor the other
                   folders): a stuck queue looked like "nobody keeps this binder". */
                let answer;
                try {
                    answer = late ? { ok: false, text: 'too late: this ask waited too long and was not done' }
                        : perform(oneLine(q.op, 40), q.args && typeof q.args === 'object' ? q.args : {}, side.who);
                } catch (error) { answer = { ok: false, text: `this could not be done (${oneLine(error?.message ?? error, 160)}); nothing was changed` }; }
                mkdirSync(side.dir, { recursive: true });
                appendFileSync(join(side.dir, 'answers.jsonl'), `${JSON.stringify({ ask: q.id, at: new Date(now()).toISOString(), ok: answer.ok, text: answer.text })}\n`);
                answered.add(q.id); n++;
            }
        }
        return n;
    };
    return { store, pump, act: perform, due: () => store.due() };
}
