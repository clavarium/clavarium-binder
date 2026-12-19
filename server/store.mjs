/* THE STORE: the binder itself, as its keeper holds it. Lists of records,
 * kept by people and by agents, each with an id.
 *
 * ONE WRITER. Only the keeper writes the store (binder serve, or the
 * application that runs Binder): an agent asks, through its own folder
 * (server/binder.mjs), and never touches what is kept. What an agent can
 * write, it could rewrite; so it writes nothing here.
 *
 *   state.json   what every list and record is NOW, rewritten whole (by a rename) after each change
 *   log.jsonl    every change, one per line: who, what, when -- the history
 *
 * A record deleted is deleted: its lines in the log are emptied down to who and
 * when, and one line says it was deleted, and by whom.
 *
 * WHO is { id, kind, name }: kind "person" or "agent". A person may do
 * anything. An agent reads or writes a list only where it was given access, and
 * never approves: a record reaches a gate state (or one after it) only once a
 * person approved it. An agent may make a list from a template (as many as a
 * person set, 5 unless they said): it is given that list alone, to change, and
 * a person sees it as any.
 *
 * SETTINGS: the store's own, a person's alone to change, in the history too.
 *   agentLists    lists an agent may have made and not archived (0 to 50; 0: none)
 *   agentColumns  whether an agent may change a list's columns/states (on by default)
 *   agentFields   whether an agent may change a list's fields and type/view (off by default; a list it made itself is always its own to shape)
 */
import { readFileSync, writeFileSync, appendFileSync, renameSync, mkdirSync, existsSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { seed, TEMPLATES, VIEWS, FIELD_TYPES } from './templates.mjs';
import { lines } from './binder.mjs';

export const TITLE_MAX = 200;
/* Lists an agent may have made and not archived: 5 until a person sets it (settings.agentLists), 0 to 50. */
export const AGENT_LISTS_DEFAULT = 5;
export const AGENT_LISTS_TOP = 50;
/* Whether an agent may change a list's columns (its states): true until a person turns it off
   (settings.agentColumns). Even on, an agent never touches the gate -- the person's approval
   boundary -- nor removes a column: it only adds and renames, so a gate can never be worked around. */
export const AGENT_COLUMNS_DEFAULT = true;
/* Whether an agent may change a list's FIELDS and VIEW, and convert its type (retype):
   off until a person turns it on (settings.agentFields). Off by default -- reshaping a
   list is a person's by default, authorised per instance. Even on, an agent only adds and
   renames fields (never removes one or changes a type), never renames the list, and never
   ticks a gate: those stay the person's. */
export const AGENT_FIELDS_DEFAULT = false;
/* The default, by its former name. */
export const AGENT_LISTS_MAX = AGENT_LISTS_DEFAULT;
export const NOTE_MAX = 2000;
/* A record's description: a few lines for a person, what it is and why (Markdown-ish: paragraphs, "- " lists, **bold**, links). */
export const DESCRIPTION_MAX = 4000;
export const FIELD_MAX = 1000;
export const REF_MAX = 1000;
/* A MAIL ATTACHED is its reference, as Tether gives it (mail:TARGET/MESSAGE-ID[?in=FOLDER&uid=N]: it opens the
   mail again wherever it is moved), or a mail file (.eml). A bare id (a uid, kept by older cards) is still
   shown and opened where it can be, never taken any more: it names another mail once that one is moved. */
export const MAIL_REF = /^mail:[^/\s?#]{1,100}\/[^?\s#]{1,1000}(\?[^\s#]*)?$/;
export const isMailAttach = (ref) => MAIL_REF.test(String(ref ?? '')) || /\.eml$/i.test(String(ref ?? ''));
export const LISTS_MAX = 200;
export const RECORDS_MAX = 5000;
export const NOTES_MAX = 500;
export const ATTACHED_MAX = 200;
export const STATES_MAX = 12;
export const FIELDS_MAX = 20;
export const OWNERS_MAX = 10;
export const ATTACH_KINDS = ['message', 'file', 'asset', 'branch', 'commit', 'link', 'record', 'mail', 'event'];
/* A file attached that is a picture, by its name (the screen has the same rule). */
export const isPicture = (ref) => /\.(jpe?g|png|webp|gif)$/i.test(String(ref ?? '').split(/[?#]/)[0]);

const NOT_SHOWN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]/gu;
export const oneLine = (text, max) => String(text ?? '').replace(/\r/g, '').replace(NOT_SHOWN, '').replace(/\s+/g, ' ').trim().slice(0, max);
export const block = (text, max) => String(text ?? '').replace(/\r/g, '').replace(NOT_SHOWN, '').replace(/[ \t]+\n/g, '\n').trim().slice(0, max);
/* A text kept whole: refused when longer than kept, never cut in the middle of a sentence,
   so whoever wrote it (an agent above all) is told and shortens it. Nothing is changed meanwhile. */
const whole = (clean, what, max) => {
    if (clean.length > max) no(`${what} is ${clean.length} characters; ${max} at most -- nothing was changed: shorten it and try again`);
    return clean;
};
const key = (text) => oneLine(text, 40).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export class Refused extends Error {}
const no = (why) => { throw new Refused(why); };

/* An agent changing a list's columns (its states) may ADD new ones and RENAME existing ones, but
   never remove a column, never add/remove/move the gate, and never move an existing column across
   the gate. So the gate -- the person's approval boundary -- can never be worked around. Throws
   (Refused) when a proposed set of states would break any of that. `have` is the list's states now. */
function agentColumnsOk(have, proposed) {
    if (!Array.isArray(proposed) || proposed.length < 1) no('say the columns');
    const idOf = (st) => oneLine(st?.id, 40) || key(oneLine(st?.name, 60)) || 'state';
    const propIds = proposed.map(idOf);
    const propSet = new Set(propIds);
    for (const st of have) if (!propSet.has(st.id)) no('an agent adds or renames columns, it does not remove one -- ask a person');
    proposed.forEach((st, i) => {
        const existing = have.find((h) => h.id === propIds[i]);
        if (existing) { if (!!st?.gate !== !!existing.gate || !!st?.done !== !!existing.done) no('an agent does not change a column\'s gate or its "done" -- ask a person'); }
        else if (st?.gate || st?.done) no('an agent does not add a gate or a "done" column -- ask a person');
    });
    const gate = have.find((x) => x.gate);
    if (gate) {
        const gatePos = propIds.indexOf(gate.id);
        const haveGatePos = have.findIndex((x) => x.id === gate.id);
        for (const st of have) {
            if (st.id === gate.id) continue;
            const wasBefore = have.findIndex((x) => x.id === st.id) < haveGatePos;
            if (wasBefore !== (propIds.indexOf(st.id) < gatePos)) no('an agent does not move a column across the gate -- ask a person');
        }
    }
}

/* Whether an agent's proposed fields keep every field the list has (by id) and
   leave an existing field's type alone: like the columns, an agent adds and
   renames fields, it does not remove one or change its type -- a person does
   (so no record's data is dropped or reinterpreted under it). */
function agentFieldsOk(have, proposed) {
    if (!Array.isArray(proposed)) no('say the fields');
    const idOf = (f) => oneLine(f?.id, 40) || key(oneLine(f?.name, 60)) || 'field';
    const propIds = proposed.map(idOf);
    const propSet = new Set(propIds);
    for (const f of have) if (!propSet.has(f.id)) no('an agent adds or renames fields, it does not remove one -- ask a person');
    proposed.forEach((f, i) => {
        const existing = have.find((h) => h.id === propIds[i]);
        if (existing && f?.type !== existing.type) no('an agent does not change a field\'s type -- ask a person');
    });
}

/* A due date: "2026-11-04" or "2026-11-04 09:00", kept as written (the keeper's clock reads it). */
const DUE = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/;
export const dueAt = (due) => { const t = Date.parse(due.length === 10 ? `${due}T09:00:00` : due.replace(' ', 'T')); return Number.isFinite(t) ? t : null; };

/* ---- FAMILY (18-12): links between the cards of one list, and a card's key dates ----
 * A link is kept on a card, by the other card's number (never its name: a card renamed keeps its links),
 * in a field of type "relation": [{ id, detail?, from?, to?, label? }]. Two fields have a meaning:
 *   parents   its parents; detail biological | adoptive | step (unsaid: plain)
 *   partners  its partners, kept on both cards alike; detail married | civil | partner, from/to (a wedding, a divorce)
 *   siblings  its brothers and sisters whose parents are not known (19-12), kept on both cards alike
 * Any other relation field holds free links with a short label (godparent, guardian): shown on the card, never in
 * the tree. Children and brothers and sisters are read from the parents; only siblings of unknown parents are kept. */
export const DAY_PART = /^\d{4}(-\d{2}(-\d{2})?)?$/;
export const PARENT_DETAILS = Object.freeze(['biological', 'adoptive', 'step']);
export const PARTNER_DETAILS = Object.freeze(['married', 'civil', 'partner']);
export const LINK_KINDS = Object.freeze(['parent', 'child', 'partner', 'sibling', 'other']);
export const LINKS_MAX = 50;
export const DATES_MAX = 50;
const strip = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
/* The kind of a link as said in words, in English or in French: "mother" is a parent, "épouse" a partner. */
const KIND_WORDS = { parent: ['parent', 'parents', 'father', 'mother', 'dad', 'mum', 'mom', 'pere', 'mere'], child: ['child', 'children', 'son', 'daughter', 'enfant', 'fils', 'fille'],
    partner: ['partner', 'partners', 'spouse', 'husband', 'wife', 'conjoint', 'conjointe', 'epoux', 'epouse', 'mari', 'femme', 'compagnon', 'compagne'],
    sibling: ['sibling', 'siblings', 'brother', 'sister', 'brothers', 'sisters', 'frere', 'freres', 'soeur', 'sœur', 'soeurs', 'sœurs', 'fratrie'], other: ['other', 'autre'] };
export const kindOf = (word) => { const w0 = strip(word); return Object.keys(KIND_WORDS).find((k) => KIND_WORDS[k].includes(w0)) ?? null; };
const DETAIL_WORDS = { biological: ['biological', 'biologique', 'birth'], adoptive: ['adoptive', 'adopted', 'adoptif', 'adoptive', 'adopte'], step: ['step', 'stepparent', 'beau-parent', 'beau', 'belle'],
    married: ['married', 'marie', 'mariee', 'maries', 'mariage', 'wedding'], civil: ['civil', 'pacs', 'pacse', 'civil-union', 'union'], partner: ['partner', 'compagnon', 'concubin', 'unmarried'] };
export const detailOf = (word, kind) => {
    if (word === undefined || word === null || word === '' || word === 'none') return undefined;
    const allowed = kind === 'parent' || kind === 'child' ? PARENT_DETAILS : kind === 'partner' ? PARTNER_DETAILS : [];
    const w0 = strip(word); const d = allowed.find((k) => DETAIL_WORDS[k].includes(w0) || k === w0);
    if (!d) no(allowed.length ? `a ${kind === 'child' ? 'parent' : kind} link is ${allowed.join(', ')} (or said nothing of)` : 'this link takes a label, not a detail');
    return d;
};
/* A day as genealogy knows it: 1985-06-01, 1985-06 or 1985, maybe approximate -- "about 1850", "before 1900",
   "after 1850" (GEDCOM's ABT, BEF, AFT; said in French too: vers, avant, après; ~ < > for short). Kept in English
   words, shown in the page's language. */
const APPROX = [['about', ['about', 'abt', 'circa', 'ca', 'c.', 'vers', 'env', 'env.', 'environ', '~']], ['before', ['before', 'bef', 'avant', 'av.', '<']], ['after', ['after', 'aft', 'apres', 'ap.', '>']]];
export function dayPart(v) {
    const t = oneLine(v, 30);
    if (DAY_PART.test(t)) return t;
    const m = /^(\S+?)\s*(\d{4}(?:-\d{2}(?:-\d{2})?)?)$/.exec(t);
    if (!m) return null;
    const w0 = strip(m[1]); const a = APPROX.find(([, ws]) => ws.includes(w0));
    return a ? `${a[0]} ${m[2]}` : null;
}
const dayOf = (v, what) => { const d = dayPart(v); if (!d) no(`${what}: a day, 1985-06-01 (or 1985-06, 1985, about 1850, before 1900)`); return d; };
/* Links as given: an array of numbers or of { id, detail, from, to, label }, or a text "12, 15" ("#12 adoptive; #15"). */
export function relOf(given) {
    if (given === null || given === undefined || given === '' || given === 'none') return [];
    const items = Array.isArray(given) ? given : String(given).split(/[;,]/).map((t) => t.trim()).filter(Boolean);
    return items.map((x) => {
        if (x && typeof x === 'object') return { id: String(x.id ?? '').replace(/^#/, '').trim(), ...(x.detail ? { detail: String(x.detail) } : {}), ...(x.from ? { from: x.from } : {}), ...(x.to ? { to: x.to } : {}), ...(x.label ? { label: x.label } : {}), ...(x.back ? { back: x.back } : {}) };
        const [id, ...rest] = String(x).trim().split(/\s+/);
        const days = rest.filter((t) => DAY_PART.test(t)); const words = rest.filter((t) => !DAY_PART.test(t));
        return { id: String(id).replace(/^#/, ''), ...(words.length ? { word: words.join(' ') } : {}), ...(days[0] ? { from: days[0] } : {}), ...(days[1] ? { to: days[1] } : {}) };
    });
}
/* Key dates as given: an array of { day, label }, or a text "1956-06-02 Wedding; 1990 Moved to Lyon". */
export function datesOf(given) {
    if (given === null || given === undefined || given === '' || given === 'none') return [];
    const items = Array.isArray(given) ? given : String(given).split(';').map((t) => t.trim()).filter(Boolean).map((t) => { const [day, ...rest] = t.split(/\s+/); return { day, label: rest.join(' ') }; });
    if (items.length > DATES_MAX) no(`${DATES_MAX} dates at most`);
    return items.map((x) => ({ day: dayOf(x?.day, 'a key date'), label: whole(oneLine(x?.label, Infinity), 'what a date says', 80) || no('a key date says what it is: "1956-06-02 Wedding"') }))
        .sort((a, b) => dayKey(a.day).localeCompare(dayKey(b.day)));
}
/* A day's place in time, its "about" or "before" aside. */
export const dayKey = (d) => String(d ?? '').replace(/^[a-z]+ /, '');

const isPerson = (who) => who?.kind === 'person';
const whoOf = (who) => {
    if (!who || typeof who !== 'object') no('nobody said who they are');
    const w = { id: oneLine(who.id, 100), kind: who.kind === 'person' ? 'person' : 'agent', name: oneLine(who.name, 80) || oneLine(who.id, 80) };
    if (!w.id) no('nobody said who they are');
    return w;
};

const empty = () => ({ v: 1, next: 1, lists: {}, records: {} });

/* A COURSE (#267): 1 to 4 points -- a day, urgency and importance (0-100), and how it goes to the next
   (a CSS easing name). Given as an array, or as text: "2026-11-02 30 60 linear; 2026-11-16 70 70 ease-in".
   A point's day is fixed (2026-11-16) or tied to the card's due date (due, due-7, due+3: days before or
   after it), following it when the due date moves; both may be mixed on one card. */
export const EASES = Object.freeze(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'steps']);
export const COURSE_MAX = 4;
const TIED = /^due([+-]\d{1,3})?$/;
/* The day a point stands on: its own, or its due date's moved by so many days; null without a due date. */
export function courseDay(at, due) {
    const m = TIED.exec(String(at ?? ''));
    if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(String(at ?? '')) ? at : null;
    const d = String(due ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    return new Date(Date.parse(`${d}T12:00:00Z`) + Number(m[1] ?? 0) * 86_400_000).toISOString().slice(0, 10);
}
export const courseTied = (course) => Array.isArray(course) && course.some((p) => TIED.test(String(p?.at ?? '')));
export function courseOf(given) {
    if (given === null || given === '' || given === 'none') return [];
    const items = Array.isArray(given) ? given : String(given).split(';').map((t) => t.trim()).filter(Boolean).map((t) => { const [at, u, i, ease] = t.split(/\s+/); return { at, u, i, ease }; });
    if (items.length > COURSE_MAX) no(`a course has ${COURSE_MAX} points at most`);
    const out = items.map((p) => {
        const raw = String(p?.at ?? p?.date ?? '').replace(/\s+/g, '');
        const at = TIED.test(raw) ? raw.replace(/^due[+-]0+$/, 'due') : raw.slice(0, 10);
        if (!TIED.test(at) && (!/^\d{4}-\d{2}-\d{2}$/.test(at) || !Number.isFinite(Date.parse(at)))) no('a point of a course: a day, 2026-11-16, or one tied to the due date: due, due-7, due+3');
        const u = Number(p?.u ?? p?.urgency ?? p?.urgence); const i = Number(p?.i ?? p?.importance);
        if (![u, i].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) no('a point of a course: urgency and importance from 0 to 100');
        const ease = String(p?.ease ?? 'linear');
        if (!EASES.includes(ease)) no(`how it goes to the next point: ${EASES.join(', ')}`);
        return { at, u: Math.round(u), i: Math.round(i), ease };
    }).sort((a, b) => { const ta = TIED.test(a.at), tb = TIED.test(b.at); if (ta !== tb) return ta ? 1 : -1;
        return ta ? Number(TIED.exec(a.at)[1] ?? 0) - Number(TIED.exec(b.at)[1] ?? 0) : a.at.localeCompare(b.at); });
    if (new Set(out.map((p) => p.at)).size !== out.length) no('two points of a course on the same day');
    return out;
}
const EASE_OF = { linear: (t) => t, 'ease-in': (t) => t * t, 'ease-out': (t) => 1 - (1 - t) ** 2, 'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2), steps: (t) => (t < 1 ? 0 : 1) };
/* Its points on their days, in time; a point tied to a due date the card lacks is left out. */
export const courseDays = (course, due) => (Array.isArray(course) ? course : []).map((p) => ({ ...p, day: courseDay(p.at, due) })).filter((p) => p.day).sort((a, b) => a.day.localeCompare(b.day));
/* Where a course stands on a day: before its first point, the first; after its last, the last. */
export function courseAt(course, now = Date.now(), due = null) {
    const p = courseDays(course, due);
    if (!p.length) return null;
    const t = typeof now === 'number' ? now : Date.parse(now);
    const day = (s) => Date.parse(`${s}T00:00:00`);
    if (t <= day(p[0].day)) return { u: p[0].u, i: p[0].i };
    if (t >= day(p.at(-1).day)) return { u: p.at(-1).u, i: p.at(-1).i };
    for (let k = 0; k < p.length - 1; k++) {
        const a = p[k], b = p[k + 1];
        if (t <= day(b.day)) { const span = day(b.day) - day(a.day); const f = span > 0 ? (EASE_OF[a.ease] ?? EASE_OF.linear)((t - day(a.day)) / span) : 1; return { u: Math.round(a.u + (b.u - a.u) * f), i: Math.round(a.i + (b.i - a.i) * f) }; }
    }
    return null;
}

export function openStore(dir, { now = () => Date.now() } = {}) {
    mkdirSync(dir, { recursive: true });
    const STATE = join(dir, 'state.json');
    const LOG = join(dir, 'log.jsonl');
    const read = () => {
        try { if (lstatSync(STATE).isSymbolicLink()) return empty(); } catch { return empty(); }
        try { const s = JSON.parse(readFileSync(STATE, 'utf8')); return s && s.v === 1 ? s : empty(); } catch { return empty(); }
    };
    let s = read();
    const save = () => { const tmp = `${STATE}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(s)); renameSync(tmp, STATE); };
    const stamp = () => new Date(now()).toISOString();
    const listeners = new Set();
    const log = (by, op, what) => {
        const line = { at: stamp(), by, op, ...what };
        appendFileSync(LOG, `${JSON.stringify(line)}\n`);
        for (const fn of listeners) { try { fn(line); } catch { /* a listener's fault is its own */ } }
        return line;
    };
    /* Read once, then only what was added (18-11: read whole at every card opened; it only grows). Read it, never change it. */
    const logLines = () => lines(LOG);

    /* ---- reading, as `who` may ---- */
    const access = (list, who) => (isPerson(who) ? 'write' : list.access?.[who.id] ?? null);
    /* ADD ONLY (13-12, a list of reports): an agent adds records and sees only those it added -- never another's, never
       a change to one. A person sees them all. */
    const seesRecord = (list, r, who) => access(list, who) !== 'add' || r.by === who.id;
    const listOf = (given, who, need = 'read') => {
        const g = oneLine(given, 100);
        const list = s.lists[g] ?? Object.values(s.lists).find((l) => l.title.toLowerCase() === g.toLowerCase() && !l.archived);
        if (!list || !access(list, who)) no(`no list ${g || '(none given)'} that you can see`);
        if (need === 'add' && access(list, who) === 'add') return list;
        if ((need === 'write' || need === 'add') && access(list, who) !== 'write') no(access(list, who) === 'add' ? `you may only add to the list ${list.title}` : `you can read the list ${list.title}, not change it`);
        return list;
    };
    const recordOf = (given, who, need = 'read') => {
        const id = String(given ?? '').replace(/^#/, '').trim();
        const r = s.records[id];
        if (!r) no(`no record #${id || '?'}`);
        const list = s.lists[r.list];
        if (!list || !access(list, who) || !seesRecord(list, r, who)) no(`no record #${id}`);
        if (need === 'write' && access(list, who) !== 'write') no(access(list, who) === 'add' ? `you may only add to the list ${list.title}` : `you can read the list ${list.title}, not change it`);
        return { r, list };
    };
    const stateOf = (list, given) => {
        const g = oneLine(given, 60);
        const st = list.states.find((x) => x.id === g) ?? list.states.find((x) => x.name.toLowerCase() === g.toLowerCase());
        if (!st) no(`the list ${list.title} has no state "${g}" (it has: ${list.states.map((x) => x.name).join(', ')})`);
        return st;
    };
    const gateIndex = (list) => list.states.findIndex((x) => x.gate);
    const past = (list, stateId) => { const g = gateIndex(list); return g >= 0 && list.states.findIndex((x) => x.id === stateId) >= g; };

    /* What a list looks like to `who`. */
    /* `me`: the card that is the person reading (theirs alone: never who the others are). */
    const shownList = (l, who) => ({ id: l.id, title: l.title, template: l.template, view: l.view, states: l.states, fields: l.fields, access: access(l, who),
        ...(l.me?.[who?.id] && s.records[l.me[who.id]] ? { me: l.me[who.id] } : {}),
        ...(isPerson(who) ? { grants: l.access ?? {} } : {}), ...(l.archived ? { archived: true } : {}),
        count: Object.values(s.records).filter((r) => r.list === l.id && !r.archived && seesRecord(l, r, who)).length });

    /* Whether a record's title, description or notes hold `q` (lower case). */
    /* The store's settings, as they are now (a store from before them has the defaults). */
    const settingsNow = () => ({ agentLists: Number.isInteger(s.settings?.agentLists) ? s.settings.agentLists : AGENT_LISTS_DEFAULT, agentColumns: typeof s.settings?.agentColumns === 'boolean' ? s.settings.agentColumns : AGENT_COLUMNS_DEFAULT, agentFields: typeof s.settings?.agentFields === 'boolean' ? s.settings.agentFields : AGENT_FIELDS_DEFAULT });

    const said = (r, q) => r.title.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q) || r.notes.some((n) => n.text.toLowerCase().includes(q));

    const api = {
        dir,
        onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        reload() { s = read(); },
        /* Every list `who` can see. */
        lists(who) { const w = whoOf(who); return Object.values(s.lists).filter((l) => access(l, w)).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9)).map((l) => shownList(l, w)); },
        /* A person sets the order of the binders (the tabs), by their ids; any not named keep
           following, in their present order. Only a person: an agent does not reorder a page. */
        orderLists(ids, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person sets the order of the binders');
            if (!Array.isArray(ids)) no('say the order, a list of binder ids');
            let i = 0;
            for (const id of ids) { const l = s.lists[String(id)]; if (l) l.order = i++; }
            save();
            return Object.values(s.lists).filter((l) => access(l, w)).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9)).map((l) => shownList(l, w));
        },
        list(given, who, { state, mine, archived = false, text, changedSince, quietFor } = {}) {
            const w = whoOf(who);
            const list = listOf(given, w);
            const st = state ? stateOf(list, state) : null;
            const q = oneLine(text, 100).toLowerCase();
            /* By activity: changedSince keeps what moved on or after a day; quietFor
             * keeps what is still open and has not moved in that many days (stale). */
            const sinceT = changedSince ? Date.parse(String(changedSince).length === 10 ? `${changedSince}T00:00:00` : String(changedSince).replace(' ', 'T')) : null;
            const quietMs = Number.isFinite(Number(quietFor)) && Number(quietFor) > 0 ? Number(quietFor) * 86400000 : null;
            const done = list.states.find((x) => x.done);
            const movedAt = (r) => Date.parse(r.changed ?? r.created ?? '');
            const records = Object.values(s.records).filter((r) => r.list === list.id && !!r.archived === !!archived && seesRecord(list, r, w)
                && (!st || r.state === st.id) && (!mine || r.owners.includes(w.id))
                && (!q || said(r, q))
                && (sinceT === null || !Number.isFinite(sinceT) || movedAt(r) >= sinceT)
                && (quietMs === null || ((!done || r.state !== done.id) && Date.now() - movedAt(r) >= quietMs)));
            const order = new Map(list.states.map((x, i) => [x.id, i]));
            records.sort((a, b) => (order.get(a.state) - order.get(b.state)) || (a.n - b.n));
            return { list: shownList(list, w), records };
        },
        record(given, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w);
            const history = logLines().filter((x) => x.record === r.id).map(({ at, by, op, change }) => ({ at, by, op, ...(change ? { change } : {}) }));
            return { record: r, list: shownList(list, w), history, ...(hasFamily(list) ? { kin: kinOf(list, r) } : {}) };
        },
        search(text, who) {
            const w = whoOf(who);
            const q = oneLine(text, 100).toLowerCase();
            if (!q) no('say what to look for');
            return Object.values(s.records).filter((r) => { const l = s.lists[r.list]; return l && !l.archived && access(l, w) && seesRecord(l, r, w)
                && (said(r, q) || Object.values(r.fields).some((v) => (Array.isArray(v) ? v.map((x) => x?.label ?? '').join(' ') : String(v)).toLowerCase().includes(q))); })
                .slice(0, 50);
        },
        /* Records whose moment came, and not said yet. Two kinds, each said once:
         *   { kind: 'due-soon', when, days, record, card, list }  the lead reminder, remindBefore days ahead
         *   { kind: 'due',      when,       record, card, list }  at the due time
         * A changed due (or remindBefore) re-arms the one it changed: the key it is
         * remembered by moves, so its moment is said afresh. */
        due() {
            const t = now();
            const out = [];
            let dirty = false;
            for (const r of Object.values(s.records)) {
                if (!r.due || r.archived) continue;
                const at = dueAt(r.due);
                const list = s.lists[r.list];
                if (at === null || !list || list.archived || list.states.find((x) => x.id === r.state)?.done) continue;
                /* Lead: remindBefore days before the due time, and only while the due is still ahead. */
                if (r.remindBefore) {
                    const key = `${r.due}~${r.remindBefore}`;
                    const lead = at - r.remindBefore * 86_400_000;
                    if (r.toldBefore !== key && lead <= t && t < at) {
                        r.toldBefore = key; dirty = true;
                        out.push({ kind: 'due-soon', when: lead, days: r.remindBefore, record: r, card: r, list });
                    }
                }
                /* At the due time. */
                if (r.told !== r.due && at <= t) {
                    r.told = r.due; dirty = true;
                    out.push({ kind: 'due', when: at, record: r, card: r, list });
                }
            }
            if (dirty) save();
            return out;
        },

        /* ---- lists: a person's; an agent makes one too, from a template, given to itself alone ---- */
        createList({ template = 'simple', title, lang = 'en' } = {}, who) {
            const w = whoOf(who);
            if (Object.keys(s.lists).length >= LISTS_MAX) no(`${LISTS_MAX} lists at most`);
            if (!isPerson(w)) {
                if (!Object.hasOwn(TEMPLATES, String(template))) no(`a list is made from a template: ${Object.keys(TEMPLATES).join(', ')}`);
                const most = settingsNow().agentLists;
                if (most === 0) no('a person set 0 lists an agent may make: use one you were given');
                if (Object.values(s.lists).filter((l) => l.by === w.id && !l.archived).length >= most) no(`${most} lists made by you at most, as a person set: use one of yours`);
            }
            const base = seed(template, lang);
            const name = whole(oneLine(title, Infinity), 'a title', TITLE_MAX) || base.title;
            let id = key(name) || 'list';
            for (let i = 2; s.lists[id]; i++) id = `${key(name) || 'list'}-${i}`;
            s.lists[id] = { id, ...base, title: name, access: isPerson(w) ? {} : { [w.id]: 'write' }, created: stamp(), by: w.id };
            save(); log(w, 'create-list', { list: id, change: { title: name, template } });
            return s.lists[id];
        },
        editList(given, { title, view, states, fields } = {}, who) {
            const w = whoOf(who);
            if (!isPerson(w)) {
                /* An agent changes a list only as a person allows, and never the title or the gate.
                   States: when agentColumns is on (adds/renames, never the gate). Fields and view:
                   when agentFields is on (adds/renames fields, never removes one or changes a type). */
                const set = settingsNow();
                if (title !== undefined) no('an agent does not rename a list -- ask a person');
                /* A list it made itself (15-11, its owner's ask): its fields and view are its own to shape, as a
                   person's -- still only added and renamed, never removed or retyped (agentFieldsOk). */
                const mine = (() => { try { return listOf(given, w, 'write').by === w.id; } catch { return false; } })();
                /* The view a list opens in is not its shape (18-12): an agent sets it where it may write (binder view). */
                if ((fields !== undefined || view !== undefined) && !set.agentFields && !mine) no('a person has not allowed an agent to change the fields or the view -- reserved to a person, who may allow it (Clavarium: Settings > Binders, "fields an agent may change"); ask them, or ask them to add it');
                if (states !== undefined && !set.agentColumns) no('a person turned off the columns an agent may change');
                if (title === undefined && view === undefined && fields === undefined && states === undefined) no('say what to change');
            }
            const list = listOf(given, w, 'write');
            if (!isPerson(w)) {
                if (states !== undefined) agentColumnsOk(list.states, states);
                if (fields !== undefined) agentFieldsOk(list.fields, fields);
            }
            const change = {};
            if (title !== undefined) { const t = whole(oneLine(title, Infinity), 'a title', TITLE_MAX); if (!t) no('a list needs a title'); list.title = change.title = t; }
            if (view !== undefined) { if (!VIEWS.includes(view)) no(`a view is one of: ${VIEWS.join(', ')}`);
                if (view === 'tree' && list.template !== 'people') no(`the tree is a People list's view (binder retype ${list.id} people first)`);
                list.view = change.view = view; }
            if (states !== undefined) {
                if (!Array.isArray(states) || states.length < 1 || states.length > STATES_MAX) no(`a list has 1 to ${STATES_MAX} states`);
                const next = []; const seen = new Set();
                for (const st of states) {
                    const name = whole(oneLine(st?.name, Infinity), 'a state name', 60); if (!name) no('a state needs a name');
                    let id = oneLine(st?.id, 40) || key(name) || 'state';
                    for (let i = 2; seen.has(id); i++) id = `${key(name)}-${i}`;
                    seen.add(id); next.push({ id, name, ...(st.gate ? { gate: true } : {}), ...(st.done ? { done: true } : {}) });
                }
                if (next.filter((x) => x.gate).length > 1) no('one gate at most');
                /* A record in a state that goes moves to the first state. */
                for (const r of Object.values(s.records)) if (r.list === list.id && !seen.has(r.state)) r.state = next[0].id;
                list.states = change.states = next;
            }
            if (fields !== undefined) {
                if (!Array.isArray(fields) || fields.length > FIELDS_MAX) no(`${FIELDS_MAX} fields at most`);
                const seen = new Set();
                list.fields = change.fields = fields.map((f) => {
                    const name = whole(oneLine(f?.name, Infinity), 'a field name', 60); if (!name) no('a field needs a name');
                    if (!FIELD_TYPES.includes(f.type)) no(`a field is one of: ${FIELD_TYPES.join(', ')}`);
                    /* Links and key dates live in People lists alone, for now (18-12): any other list stays as it was. */
                    if ((f.type === 'relation' || f.type === 'dates') && list.template !== 'people') no(`a ${f.type} field is for a People list (binder retype ${list.id} people first)`);
                    let id = oneLine(f?.id, 40) || key(name) || 'field';
                    for (let i = 2; seen.has(id); i++) id = `${key(name)}-${i}`;
                    seen.add(id); return { id, name, type: f.type };
                });
            }
            save(); log(w, 'edit-list', { list: list.id, change });
            return list;
        },
        /* Give an existing list another type's shape, keeping every record: take the
         * template's view and add any of its fields the list does not already have
         * (by id) -- e.g. make a list a "priorities" matrix by adding its four score
         * fields and opening in the matrix. States, fields already there, and record
         * data are left untouched; a person's, like any change to a list's shape. */
        retype(given, { template, lang = 'en' } = {}, who) {
            const w = whoOf(who);
            /* A list it made itself (15-11): its own to retype. */
            const mine = (() => { try { return listOf(given, w, 'write').by === w.id; } catch { return false; } })();
            if (!isPerson(w) && !settingsNow().agentFields && !mine) no('a person has not allowed an agent to change a list type');
            const list = listOf(given, w, 'write');
            const base = seed(template, lang);
            const have = new Set(list.fields.map((f) => f.id));
            const added = base.fields.filter((f) => !have.has(f.id));
            if (list.fields.length + added.length > FIELDS_MAX) no(`that would pass ${FIELDS_MAX} fields; remove some first`);
            const change = { template, view: base.view };
            list.view = base.view;
            if (added.length) { list.fields = [...list.fields, ...added]; change.fields = list.fields; }
            list.template = template;
            save(); log(w, 'retype', { list: list.id, change });
            return list;
        },
        /* access: "read", "write", "add" (adds, sees only its own), or null to take it back. */
        grant(given, whoId, level, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person gives access');
            const list = listOf(given, w);
            const id = oneLine(whoId, 100); if (!id) no('say to whom');
            if (level !== null && level !== 'read' && level !== 'write' && level !== 'add') no('access is read, write, add, or none');
            list.access ??= {};
            if (level === null) delete list.access[id]; else list.access[id] = level;
            save(); log(w, 'grant', { list: list.id, change: { to: id, access: level } });
            return list;
        },
        archiveList(given, archived, who) {
            const w = whoOf(who);
            const list = listOf(given, w, 'write');
            /* A person archives any list; an agent only one it made itself (reversible, unlike delete). */
            if (!isPerson(w) && list.by !== w.id) no('only a person archives a list you did not make');
            if (archived) list.archived = true; else delete list.archived;
            save(); log(w, archived ? 'archive-list' : 'restore-list', { list: list.id });
            return list;
        },
        deleteList(given, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person deletes a list');
            const list = listOf(given, w);
            for (const r of Object.values(s.records)) if (r.list === list.id) forget(r.id);
            delete s.lists[list.id];
            save(); log(w, 'delete-list', { list: list.id });
            return true;
        },

        /* ---- the store's settings: anyone reads them, a person changes them ---- */
        settings(who) { whoOf(who); return settingsNow(); },
        editSettings({ agentLists, agentColumns, agentFields } = {}, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person changes the settings');
            const bool = (v, what) => (v === true || v === 'true' ? true : v === false || v === 'false' ? false : no(what));
            const change = {};
            if (agentLists !== undefined) {
                const n = typeof agentLists === 'string' && agentLists.trim() !== '' ? Number(agentLists) : agentLists;
                if (!Number.isInteger(n) || n < 0 || n > AGENT_LISTS_TOP) no(`lists an agent may make: a whole number from 0 to ${AGENT_LISTS_TOP}`);
                change.agentLists = n;
            }
            if (agentColumns !== undefined) change.agentColumns = bool(agentColumns, 'columns an agent may change: true or false');
            if (agentFields !== undefined) change.agentFields = bool(agentFields, 'fields an agent may change: true or false');
            if (!Object.keys(change).length) return settingsNow();
            s.settings = { ...s.settings, ...change };
            save(); log(w, 'edit-settings', { change });
            return settingsNow();
        },

        /* ---- records ---- */
        add(given, { title, description, state, fields, owners, due, remindBefore, note, start, urgencyFrom, course, repeat } = {}, who) {
            const w = whoOf(who);
            const list = listOf(given, w, 'add');
            const t = whole(oneLine(title, Infinity), 'a title', TITLE_MAX); if (!t) no('a record needs a title');
            if (Object.values(s.records).filter((r) => r.list === list.id).length >= RECORDS_MAX) no(`${RECORDS_MAX} records in a list at most`);
            const adds = access(list, w) === 'add';
            if (adds && (owners || state)) no(`you may only add to the list ${list.title}: a title, a description, its fields, a note`);
            const st = state ? stateOf(list, state) : list.states[0];
            const approved = isPerson(w) && past(list, st.id);
            if (!approved && past(list, st.id)) no(`only a person approves: add it as ${list.states[0].name}`);
            if (owners) shareCheck(list, ownersOf(owners), fields);
            /* ITS DATES AT ONCE (16-12, as edit takes them): each read before the card is made, so one given wrong adds nothing. */
            const dueAt0 = due ? dueOf(due) : undefined;
            const startDay = start === undefined || start === null || start === '' || start === 'none' ? undefined : startOf(start);
            const fromDay = urgencyFrom === undefined || urgencyFrom === null || urgencyFrom === '' || urgencyFrom === 'none' ? undefined : urgencyFromOf(urgencyFrom);
            const c = course === undefined || course === null || course === '' || course === 'none' ? [] : courseOf(course);
            if (c.length >= 2 && courseTied(c) && !dueAt0) no('a point of a course tied to the due date needs a due date');
            const rhythm = repeat === undefined || repeat === null || repeat === '' || repeat === 'none' || repeat === false || repeat === 0 ? undefined : repeatOf(repeat);
            const id = String(s.next++);
            const d = descriptionOf(description);
            const r = { id, n: Number(id), list: list.id, title: t, ...(d ? { description: d } : {}), state: st.id, fields: {}, owners: [], notes: [], attached: [], created: stamp(), by: w.id, changed: stamp(), ...(approved ? { approved: true } : {}) };
            s.records[id] = r;
            const firstFields = fields ? setFields(list, r, fields) : null;
            if (owners) r.owners = ownersOf(owners);
            const raised = shareRaise(list, r);
            if (dueAt0) r.due = dueAt0;
            if (startDay) r.start = startDay;
            if (fromDay) r.urgencyFrom = fromDay;
            if (c.length >= 2) r.course = c;
            if (rhythm !== undefined) r.repeat = rhythm;
            if (remindBefore !== undefined && remindBefore !== null && remindBefore !== '') { const b = remindBeforeOf(remindBefore); if (b) r.remindBefore = b; }
            if (note) r.notes.push({ id: randomUUID(), at: stamp(), by: w, text: noteOf(note) });
            /* Its first scores too: the history is where its path on a matrix starts (#167). */
            save(); log(w, 'add', { record: id, list: list.id, change: { title: t, ...(d ? { description: d } : {}), state: st.id, ...(firstFields && Object.keys(firstFields).length || raised ? { fields: { ...firstFields, ...raised } } : {}) } });
            return r;
        },
        /* COVER: the one picture a card is shown by, when it has several. It is a
         * picture attached (its id; given by id, the start of it, or its ref) or a
         * photo field set ("field:ID"; given by the field's id or name). Empty
         * clears it. Without one, a card is shown by its photo field set, else by
         * its only picture attached. */
        edit(given, { title, description, fields, owners, due, remindBefore, cover, repeat, urgencyFrom, course, start } = {}, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            shareCheck(list, owners !== undefined ? ownersOf(owners) : r.owners, fields);
            { const c = course === undefined ? r.course : courseOf(course); const d = due === undefined ? r.due : due;
              if (Array.isArray(c) && c.length >= 2 && courseTied(c) && (d === null || d === '' || d === undefined)) no('a point of a course tied to the due date needs a due date'); }
            const change = {};
            if (repeat !== undefined) { if (repeat === null || repeat === '' || repeat === 'none' || repeat === false || repeat === 0) { delete r.repeat; change.repeat = null; } else r.repeat = change.repeat = repeatOf(repeat); }
            if (title !== undefined) { const t = whole(oneLine(title, Infinity), 'a title', TITLE_MAX); if (!t) no('a record needs a title'); r.title = change.title = t; }
            if (description !== undefined) { const d = descriptionOf(description); if (d) r.description = change.description = d; else { delete r.description; change.description = null; } }
            if (fields !== undefined) change.fields = setFields(list, r, fields);
            if (owners !== undefined) r.owners = change.owners = ownersOf(owners);
            { const raised = shareRaise(list, r); if (raised) change.fields = { ...change.fields, ...raised }; }
            if (due !== undefined) { if (due === null || due === '') { delete r.due; change.due = null; } else r.due = change.due = dueOf(due); }
            if (remindBefore !== undefined) { if (remindBefore === null || remindBefore === '' || remindBefore === 0) { delete r.remindBefore; change.remindBefore = null; } else r.remindBefore = change.remindBefore = remindBeforeOf(remindBefore); }
            /* Its urgency, automatic (#168): rising on its own from this date to its due date, as a
               matrix reads it; absent, its urgency is the one set by hand. Never both. */
            if (urgencyFrom !== undefined) {
                if (urgencyFrom === null || urgencyFrom === '' || urgencyFrom === 'none') { delete r.urgencyFrom; change.urgencyFrom = null; }
                else r.urgencyFrom = change.urgencyFrom = urgencyFromOf(urgencyFrom);
            }
            /* ITS START (02-11): a day before which a matrix does not show it (a card for in six months); absent,
               shown at once. */
            if (start !== undefined) {
                if (start === null || start === '' || start === 'none') { delete r.start; change.start = null; }
                else r.start = change.start = startOf(start);
            }
            /* ITS COURSE (#267): urgency and importance at a few dates, the matrix moving it between them
               (CSS easing names). Empty or one point: no course, its fields as set. */
            if (course !== undefined) {
                const c = courseOf(course);
                if (c.length >= 2) r.course = change.course = c; else { delete r.course; change.course = null; }
            }
            if (cover !== undefined) { const c = coverOf(list, r, cover); if (c) r.cover = change.cover = c; else { delete r.cover; change.cover = null; } }
            r.changed = stamp();
            save(); log(w, 'edit', { record: r.id, list: list.id, change });
            return r;
        },
        move(given, state, who, { next } = {}) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            const st = stateOf(list, state);
            /* A recurrent record never closes: a move to a done state rolls it over --
             * back to the first open state, its due shifted to the next occurrence
             * (by its rhythm, or to --next, or left as is when it has no rhythm). */
            if (st.done && r.repeat) {
                const open = list.states.find((x) => !x.done) ?? list.states[0];
                const from = r.state; r.state = open.id;
                const change = { from, to: open.id, recurred: true };
                if (next !== undefined && next !== null && next !== '') r.due = change.due = dueOf(next);
                else if (typeof r.repeat === 'number') r.due = change.due = addDays(r.due ?? today(), r.repeat);
                delete r.told; delete r.toldBefore;
                r.changed = stamp();
                save(); log(w, 'move', { record: r.id, list: list.id, change });
                return r;
            }
            if (past(list, st.id)) {
                if (isPerson(w)) r.approved = true;
                else if (!r.approved) no(`only a person approves: it stays ${list.states.find((x) => x.id === r.state)?.name}, until they tick it`);
            } else if (isPerson(w) && gateIndex(list) >= 0) delete r.approved;
            const from = r.state; r.state = st.id; r.changed = stamp();
            save(); log(w, 'move', { record: r.id, list: list.id, change: { from, to: st.id } });
            return r;
        },
        /* A person's tick: approved goes to the gate state; taken back goes to the first state. */
        approve(given, yes, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person approves');
            const { list } = recordOf(given, w, 'write');
            const g = gateIndex(list);
            const target = g >= 0 ? list.states[g] : list.states.find((x) => x.done) ?? list.states.at(-1);
            return api.move(given, yes ? target.id : list.states[0].id, w);
        },
        note(given, text, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            if (r.notes.length >= NOTES_MAX) no(`${NOTES_MAX} notes on a record at most`);
            const n = { id: randomUUID(), at: stamp(), by: w, text: noteOf(text) };
            r.notes.push(n); r.changed = stamp();
            save(); log(w, 'note', { record: r.id, list: list.id, change: { note: n.id } });
            return n;
        },
        /* A note is changed by whoever wrote it; the record's history says it was. */
        editNote(given, noteId, text, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            const n = r.notes.find((x) => x.id === noteId || x.id.startsWith(String(noteId ?? '-')));
            if (!n) no('no such note');
            if (n.by.id !== w.id) no('a note is changed by whoever wrote it');
            if (text === null || text === '') r.notes = r.notes.filter((x) => x !== n);
            else { n.text = noteOf(text); n.edited = stamp(); }
            r.changed = stamp();
            save(); log(w, text ? 'edit-note' : 'remove-note', { record: r.id, list: list.id, change: { note: n.id } });
            return r;
        },
        attach(given, { kind, ref, title } = {}, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            if (!ATTACH_KINDS.includes(kind)) no(`attach one of: ${ATTACH_KINDS.join(', ')}`);
            let asked = oneLine(ref, Infinity);
            /* A mail's reference too long with its hints: its hints go, the mail it names stays the same. */
            if (kind === 'mail' && MAIL_REF.test(asked) && asked.length > REF_MAX) asked = asked.split('?')[0];
            const what = whole(asked, 'what is attached (its ref)', REF_MAX); if (!what) no('say what to attach');
            if (kind === 'mail' && !isMailAttach(what)) no('a mail is attached by its ref, as Tether gives it (mail:TARGET/MESSAGE-ID, the "ref:" line of mail list, search or read), or a .eml file path -- not its number');
            if (kind === 'record') { const other = recordOf(what, w); if (other.r.id === r.id) no('a record is not attached to itself'); }
            if (kind === 'link' && !/^https?:\/\//i.test(what)) no('a link starts with http:// or https://');
            if (r.attached.length >= ATTACHED_MAX) no(`${ATTACHED_MAX} things attached at most`);
            if (r.attached.some((a) => a.kind === kind && a.ref === what)) no('that is attached already');
            const a = { id: randomUUID(), kind, ref: kind === 'record' ? what.replace(/^#/, '') : what, title: whole(oneLine(title, Infinity), 'a title', TITLE_MAX), at: stamp(), by: w.id };
            r.attached.push(a); r.changed = stamp();
            save(); log(w, 'attach', { record: r.id, list: list.id, change: { kind, ref: a.ref } });
            return a;
        },
        detach(given, attachedId, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            const a = r.attached.find((x) => x.id === attachedId || x.id.startsWith(String(attachedId ?? '-')) || x.ref === attachedId);
            if (!a) no('nothing like that is attached');
            r.attached = r.attached.filter((x) => x !== a); r.changed = stamp();
            if (r.cover === a.id) delete r.cover;
            save(); log(w, 'detach', { record: r.id, list: list.id, change: { kind: a.kind, ref: a.ref } });
            return r;
        },
        archive(given, archived, who) {
            const w = whoOf(who);
            const { r, list } = recordOf(given, w, 'write');
            if (archived) r.archived = true; else delete r.archived;
            r.changed = stamp();
            save(); log(w, archived ? 'archive' : 'restore', { record: r.id, list: list.id });
            return r;
        },
        /* Deleted is deleted: what the log said of it is emptied too. A person's. */
        delete(given, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person deletes; archive it instead');
            const { r, list } = recordOf(given, w, 'write');
            forget(r.id);
            save(); log(w, 'delete', { record: r.id, list: list.id });
            return true;
        },
    };

    /* ---- family ---- */
    const relFields = (list) => (list.fields ?? []).filter((f) => f.type === 'relation');
    const hasFamily = (list) => relFields(list).length > 0;
    const roleOf = (f) => (f.id === 'parents' ? 'parent' : f.id === 'partners' ? 'partner' : f.id === 'siblings' ? 'sibling' : 'other');
    /* A partner's or a sibling's link is kept on both cards alike. */
    const mutual = (role) => role === 'partner' || role === 'sibling';
    const linksOf = (r, fid) => (Array.isArray(r?.fields?.[fid]) ? r.fields[fid] : []);
    /* Whether `id` is `of` or one of its descendants (a parent never is: no card its own ancestor). */
    const below = (of, id) => {
        const seen = new Set([of]); const todo = [of];
        while (todo.length) { const c = todo.pop(); if (c === id) return true;
            for (const x of Object.values(s.records)) if (!seen.has(x.id) && linksOf(x, 'parents').some((p) => p.id === c)) { seen.add(x.id); todo.push(x.id); } }
        return false;
    };
    /* A relation field set whole on a card: each link checked (a card of the same list, not itself, no loop of
       parents), a partner's link kept on both cards alike. */
    function relSet(list, r, f, given) {
        const role = roleOf(f);
        const out = []; const seen = new Set();
        if (given.length > LINKS_MAX) no(`${LINKS_MAX} links at most`);
        for (const g of given) {
            const id = oneLine(g.id, 20);
            const o = s.records[id];
            if (!o || o.list !== list.id) no(`no card #${id || '?'} in ${list.title}: a link joins two cards of the same list`);
            if (id === r.id) no('a card is not linked to itself');
            if (seen.has(id)) continue; seen.add(id);
            const e = { id };
            const kind = role === 'other' ? 'other' : role;
            const detail = g.detail !== undefined ? detailOf(g.detail, kind) : role !== 'other' && g.word ? detailOf(g.word, kind) : undefined;
            if (detail) e.detail = detail;
            if (role === 'partner') { if (g.from) e.from = dayOf(g.from, 'from'); if (g.to) e.to = dayOf(g.to, 'to'); }
            if (role === 'other') { const label = whole(oneLine(g.label ?? g.word, Infinity), 'a link\'s label', 40); if (label) e.label = label;
                const back = whole(oneLine(g.back, Infinity), 'a link\'s other label', 40); if (back && back !== label) e.back = back; }
            if (role === 'parent' && below(r.id, id)) no(`#${id} ${o.title} cannot be a parent of #${r.id} ${r.title}: it is already below it in the family`);
            out.push(e);
        }
        const before = linksOf(r, f.id).map((x) => x.id);
        if (out.length) r.fields[f.id] = out; else delete r.fields[f.id];
        if (mutual(role)) {
            for (const id of before) if (!seen.has(id)) { const o = s.records[id]; if (o) { const k = linksOf(o, f.id).filter((x) => x.id !== r.id); if (k.length) o.fields[f.id] = k; else delete o.fields[f.id]; o.changed = stamp(); } }
            for (const e of out) { const o = s.records[e.id]; const k = linksOf(o, f.id).filter((x) => x.id !== r.id); o.fields[f.id] = [...k, { ...e, id: r.id }]; o.changed = stamp(); }
        }
    }
    /* A card of a list, by its number (#12, 12) or by its name; a name for several cards, or for none, is refused
       with what to do: the candidates (number, name, born) to choose from, or add it first. */
    function cardIn(list, given, w) {
        const g = oneLine(given, TITLE_MAX);
        if (!g) no('say which card: its number (#12) or its name');
        if (/^#?\d+$/.test(g)) { const { r, list: l } = recordOf(g, w); if (l.id !== list.id) no(`#${r.id} is not in ${list.title}: a link joins two cards of the same list`); return r; }
        const here = Object.values(s.records).filter((r) => r.list === list.id && !r.archived && seesRecord(list, r, w));
        const q = strip(g);
        let found = here.filter((r) => strip(r.title) === q);
        if (!found.length) found = here.filter((r) => strip(r.title).includes(q));
        const bornF = list.fields.find((f) => f.id === 'born');
        const said = (r) => `#${r.id} ${r.title}${bornF && r.fields[bornF.id] ? ` (${bornF.name.toLowerCase()} ${r.fields[bornF.id]})` : ''}`;
        if (found.length > 1) no(`"${g}" is several cards in ${list.title}: ${found.slice(0, 10).map(said).join('; ')} -- ask the person which one, then give its number`);
        if (!found.length) no(`no card "${g}" in ${list.title}: add it first (binder add ${list.id} "${g}"), then link it`);
        return found[0];
    }
    /* The field a kind of link is kept in; on a People list made before family links, added at once. */
    function familyField(list, fid, w) {
        const f = list.fields.find((x) => x.id === fid);
        if (f) { if (f.type !== (fid === 'dates' ? 'dates' : 'relation')) no(`${list.title} has a field "${f.name}" that is not for links: a person changes it`); return f; }
        if (list.template !== 'people') no(`${list.title} has no field for this: a person adds one (binder field ${list.id} add NAME ${fid === 'dates' ? 'dates' : 'relation'})`);
        if (list.fields.length >= FIELDS_MAX) no(`${FIELDS_MAX} fields at most`);
        const fr = list.states.some((x) => x.name === 'Ouvert') || list.fields.some((x) => x.name === 'Naissance');
        const made = seed('people', fr ? 'fr' : 'en').fields.find((x) => x.id === fid);
        list.fields.push(made);
        log(w, 'edit-list', { list: list.id, change: { fields: list.fields } });
        return made;
    }
    const brief = (r) => ({ id: r.id, title: r.title });
    /* What a card's family is: its links with names, its children and its brothers and sisters, read. */
    function kinOf(list, r) {
        const by = (id) => s.records[id];
        const named = (e) => { const o = by(e.id); return o ? { ...e, title: o.title } : null; };
        const others = relFields(list).filter((f) => roleOf(f) === 'other');
        const mine = linksOf(r, 'parents').map((e) => e.id);
        const peers = Object.values(s.records).filter((x) => x.list === list.id && !x.archived && x.id !== r.id);
        return {
            parents: linksOf(r, 'parents').map(named).filter(Boolean),
            partners: linksOf(r, 'partners').map(named).filter(Boolean),
            children: peers.filter((x) => linksOf(x, 'parents').some((p) => p.id === r.id)).map((x) => ({ ...brief(x), ...(linksOf(x, 'parents').find((p) => p.id === r.id).detail ? { detail: linksOf(x, 'parents').find((p) => p.id === r.id).detail } : {}) })),
            siblings: [...(mine.length ? peers.filter((x) => linksOf(x, 'parents').some((p) => mine.includes(p.id))).map(brief) : []),
                ...linksOf(r, 'siblings').map(named).filter(Boolean).map((e) => ({ ...brief(e), kept: true }))].filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i),
            /* A free link reads, from the card that holds it, its other label (godchild) when it has one, else its label (friend). */
            links: others.flatMap((f) => linksOf(r, f.id).map(named).filter(Boolean).map((e) => ({ id: e.id, title: e.title, label: e.back ?? e.label ?? '', own: e.label ?? '', ...(e.back ? { back: e.back } : {}), field: f.id }))),
            linkedFrom: others.flatMap((f) => peers.filter((x) => linksOf(x, f.id).some((e) => e.id === r.id)).map((x) => ({ ...brief(x), field: f.id, label: linksOf(x, f.id).find((e) => e.id === r.id).label ?? '', ...(linksOf(x, f.id).find((e) => e.id === r.id).back ? { back: linksOf(x, f.id).find((e) => e.id === r.id).back } : {}) }))),
        };
    }
    Object.assign(api, {
        /* A LINK, said as "A is B's KIND": binder link Family "Jean" parent "Marie" (Jean is Marie's parent).
           Linked again, the same two cards: its detail and dates are changed. */
        link(given, { from: a, kind: k, to: b, detail, since, until, label, back } = {}, who) {
            const w = whoOf(who);
            const list = listOf(given, w, 'write');
            const kind = kindOf(k); if (!kind) no(`a link is one of: parent, child, partner, sibling, other (A is B's parent: binder link LIST A parent B)`);
            const A = cardIn(list, a, w); const B = cardIn(list, b, w);
            if (A.id === B.id) no('a card is not linked to itself');
            const fid = kind === 'parent' || kind === 'child' ? 'parents' : kind === 'partner' ? 'partners' : kind === 'sibling' ? 'siblings' : 'links';
            const f = kind === 'other' ? (relFields(list).find((x) => roleOf(x) === 'other') ?? familyField(list, 'links', w)) : familyField(list, fid, w);
            if (kind === 'other' && !oneLine(label, 40)) no('another link says what it is, in a few words: --label godparent');
            const [holder, target] = kind === 'parent' ? [B, A] : kind === 'child' ? [A, B] : [A, B];
            const have = linksOf(holder, f.id).filter((e) => e.id !== target.id);
            const old = linksOf(holder, f.id).find((e) => e.id === target.id) ?? {};
            const e = { ...old, id: target.id };
            if (detail !== undefined) { if (detail === '' || detail === 'none') delete e.detail; else e.detail = detail; }
            if (since !== undefined) { if (since === '' || since === 'none') delete e.from; else e.from = since; }
            if (until !== undefined) { if (until === '' || until === 'none') delete e.to; else e.to = until; }
            if (label !== undefined) e.label = label;
            if (back !== undefined) { if (back === '' || back === 'none') delete e.back; else e.back = back; }
            if (kind !== 'partner' && (since || until)) no('dates go on a partner link (--from, --to); a card\'s own dates: binder date');
            relSet(list, holder, f, [...have, e]);
            holder.changed = stamp();
            const kept = linksOf(holder, f.id).find((x) => x.id === target.id);
            save(); log(w, 'link', { record: holder.id, list: list.id, change: { kind: roleOf(f) === 'other' ? 'other' : roleOf(f), with: target.id, ...kept } });
            return { kind, a: brief(A), b: brief(B), link: kept };
        },
        /* Every link between two cards taken off, both ways. */
        unlink(given, { from: a, to: b } = {}, who) {
            const w = whoOf(who);
            const list = listOf(given, w, 'write');
            const A = cardIn(list, a, w); const B = cardIn(list, b, w);
            let n = 0;
            for (const [x, y] of [[A, B], [B, A]]) for (const f of relFields(list)) {
                const v = linksOf(x, f.id); if (!v.some((e) => e.id === y.id)) continue;
                relSet(list, x, f, v.filter((e) => e.id !== y.id)); x.changed = stamp(); n++;
            }
            if (!n) no(`#${A.id} ${A.title} and #${B.id} ${B.title} are not linked`);
            save(); log(w, 'unlink', { record: A.id, list: list.id, change: { with: B.id } });
            return { a: brief(A), b: brief(B) };
        },
        /* WHO I AM in a People list (19-12): a person says which card is them (none: taken back). Theirs alone, reading
           is enough; the tree opens on it and marks it "Me" for them -- never for the others. */
        me(given, { card } = {}, who) {
            const w = whoOf(who);
            if (!isPerson(w)) no('only a person says which card is them');
            const list = listOf(given, w);
            if (!hasFamily(list)) no(`${list.title} is not a list of people`);
            const r = card ? cardIn(list, card, w) : null;
            const me = { ...(list.me ?? {}) };
            if (r) me[w.id] = r.id; else delete me[w.id];
            if (Object.keys(me).length) list.me = me; else delete list.me;
            save(); log(w, 'me', { list: list.id, change: { card: r?.id ?? null } });
            return { list: { id: list.id, title: list.title }, card: r ? brief(r) : null };
        },
        /* A card's key date added (a baptism, a move), or taken off (remove: its day, and its label when two share it). */
        date(given, { card, day, label, remove = false } = {}, who) {
            const w = whoOf(who);
            const list = listOf(given, w, 'write');
            const r = cardIn(list, card, w);
            const f = list.fields.find((x) => x.type === 'dates') ?? familyField(list, 'dates', w);
            const have = Array.isArray(r.fields[f.id]) ? r.fields[f.id] : [];
            const d = dayOf(day, 'a key date');
            let next;
            if (remove) {
                const l0 = strip(label);
                next = have.filter((x) => !(x.day === d && (!l0 || strip(x.label) === l0)));
                if (next.length === have.length) no(`#${r.id} ${r.title} has no date ${d}${label ? ` "${label}"` : ''}`);
            } else next = [...have.filter((x) => !(x.day === d && strip(x.label) === strip(label))), { day: d, label }];
            const v = datesOf(next);
            if (v.length) r.fields[f.id] = v; else delete r.fields[f.id];
            r.changed = stamp();
            save(); log(w, 'edit', { record: r.id, list: list.id, change: { fields: { [f.id]: v.length ? v : null } } });
            return { card: brief(r), dates: v, removed: !!remove };
        },
    });

    function forget(id) {
        delete s.records[id];
        for (const r of Object.values(s.records)) r.attached = r.attached.filter((a) => !(a.kind === 'record' && a.ref === id));
        /* No one is a card that is no more. */
        for (const l of Object.values(s.lists)) if (l.me) { for (const [p, c] of Object.entries(l.me)) if (c === id) delete l.me[p]; if (!Object.keys(l.me).length) delete l.me; }
        /* Its links go with it: no card keeps a parent or a partner that is no more. */
        for (const r of Object.values(s.records)) for (const [k, v] of Object.entries(r.fields ?? {})) {
            if (!Array.isArray(v) || !v.some((x) => x?.id === id)) continue;
            const kept = v.filter((x) => x?.id !== id); if (kept.length) r.fields[k] = kept; else delete r.fields[k];
        }
        if (!existsSync(LOG)) return;
        const kept = logLines().map((x) => (x.record === id ? { at: x.at, by: x.by, op: x.op, record: id, list: x.list } : x));
        const tmp = `${LOG}.${process.pid}.tmp`;
        writeFileSync(tmp, kept.map((x) => `${JSON.stringify(x)}\n`).join(''));
        renameSync(tmp, LOG);
    }
    function setFields(list, r, given) {
        if (!given || typeof given !== 'object' || Array.isArray(given)) no('fields are given as { name: value }');
        const change = {};
        for (const [k, v] of Object.entries(given)) {
            const f = list.fields.find((x) => x.id === k) ?? list.fields.find((x) => x.name.toLowerCase() === String(k).toLowerCase());
            if (!f) no(`the list ${list.title} has no field "${k}"${list.fields.length ? ` (it has: ${list.fields.map((x) => x.name).join(', ')})` : ''}`);
            if ((v === null || v === '') && f.type === 'relation') { relSet(list, r, f, []); change[f.id] = null; continue; }
            if (v === null || v === '') { delete r.fields[f.id]; change[f.id] = null; if (r.cover === `field:${f.id}`) delete r.cover; continue; }
            if (f.type === 'relation') { relSet(list, r, f, relOf(v)); change[f.id] = r.fields[f.id] ?? null; continue; }
            if (f.type === 'dates') { const d = datesOf(v); if (d.length) r.fields[f.id] = d; else delete r.fields[f.id]; change[f.id] = d.length ? d : null; continue; }
            const value = whole(oneLine(v, Infinity), f.name, FIELD_MAX);
            if (f.type === 'number' && !Number.isFinite(Number(value))) no(`${f.name} is a number`);
            /* A date: a day; a year or a month alone too (18-12: a birth known by its year). */
            if (f.type === 'date' && !dayPart(value)) no(`${f.name} is a date: 2026-11-04 (or 2026-11, 2026, about 1850, before 1900)`);
            if (f.type === 'link' && !/^https?:\/\//i.test(value)) no(`${f.name} is a link: https://...`);
            r.fields[f.id] = change[f.id] = f.type === 'number' ? Number(value) : f.type === 'date' ? dayPart(value) : value;
        }
        return change;
    }
    function coverOf(list, r, given) {
        if (given === null || given === '') return '';
        const g = oneLine(given, REF_MAX);
        const a = r.attached.find((x) => x.id === g) ?? r.attached.find((x) => x.ref === g) ?? (g.length >= 4 ? r.attached.find((x) => x.id.startsWith(g)) : undefined);
        if (a) { if (a.kind !== 'file' || !isPicture(a.ref)) no(`the cover is a picture: ${a.ref} is not one`); return a.id; }
        const name = g.replace(/^field:/, '');
        const f = list.fields.find((x) => x.id === name) ?? list.fields.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (f) { if (f.type !== 'photo') no(`the cover is a picture: ${f.name} is not a photo field`); if (!r.fields[f.id]) no(`${f.name} is empty`); return `field:${f.id}`; }
        return no('the cover is a picture attached (its id, or what it is) or a photo field');
    }
    /* TWO ON A CARD (#177): the second owner's share -- the field "delegabilite", on a list that
       has it -- is 5 at least: what they take of mine, or where I come in on theirs, is never
       nothing. A lower one is refused (before anything changes); naming a second owner raises a
       share left unsaid or lower to 5. */
    const SHARE_MIN = 5;
    function shareField(list) { return list.fields.find((f) => f.id === 'delegabilite' && f.type === 'number') ?? null; }
    function shareGiven(list, fields) {
        const f = shareField(list); if (!f || !fields || typeof fields !== 'object') return undefined;
        const k = Object.keys(fields).find((x) => x === f.id || x.toLowerCase() === String(f.name).toLowerCase());
        return k === undefined ? undefined : fields[k];
    }
    function shareCheck(list, owners, fields) {
        const v = shareGiven(list, fields);
        if (owners.length >= 2 && v !== undefined && v !== null && v !== '' && Number(v) < SHARE_MIN) no(`two on a card: the first carries it, the second is its reinforcement; ${shareField(list).name} is the reinforcement's share, ${SHARE_MIN} at least (a reinforcement with no share would not be on the card) -- nothing was changed`);
    }
    function shareRaise(list, r) {
        const f = shareField(list);
        if (!f || r.owners.length < 2 || (typeof r.fields[f.id] === 'number' && r.fields[f.id] >= SHARE_MIN)) return null;
        r.fields[f.id] = SHARE_MIN; return { [f.id]: SHARE_MIN };
    }
    function ownersOf(given) {
        const list = (Array.isArray(given) ? given : [given]).map((x) => oneLine(x, 100)).filter(Boolean);
        if (list.length > OWNERS_MAX) no(`${OWNERS_MAX} owners at most`);
        return [...new Set(list)];
    }
    function startOf(given) { const day = oneLine(given, 20).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day))) no('start: a day, 2027-05-12'); return day; }
    function urgencyFromOf(given) { const day = oneLine(given, 20); if (!DUE.test(day) || dueAt(day) === null) no('urgency from: a date, 2026-11-04 (or 2026-11-04 09:00)'); return day; }
    function dueOf(given) {
        const d = oneLine(given, 20);
        if (!DUE.test(d) || dueAt(d) === null) no('a due date is 2026-11-04, or 2026-11-04 09:00');
        return d;
    }
    /* A lead time: a whole number of days before the due time (e.g. 1, 3, 7). */
    function remindBeforeOf(given) {
        const n = typeof given === 'number' ? given : Number(String(given).trim());
        if (!Number.isInteger(n) || n < 1 || n > 3650) no('remind before: a whole number of days (e.g. 1, 3, 7)');
        return n;
    }
    /* A recurrence: `true` (recurrent, no fixed rhythm) or a whole number of days
     * (e.g. 7, 14). Empty / none / 0 clears it. */
    function repeatOf(given) {
        if (given === true || given === 'on' || given === 'yes') return true;
        const n = typeof given === 'number' ? given : Number(String(given).trim());
        if (Number.isInteger(n) && n >= 1 && n <= 3650) return n;
        no('recurrence: on (no fixed rhythm), a number of days (e.g. 7, 14), or none');
    }
    const today = () => new Date(now()).toISOString().slice(0, 10);
    /* A due date shifted by n days, keeping its time of day if it had one. Done on
     * the UTC date parts, so no hour or daylight shift moves the day. */
    function addDays(due, n) {
        const date = String(due).slice(0, 10); const time = String(due).length > 10 ? String(due).slice(11) : null;
        const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
        const shifted = d.toISOString().slice(0, 10);
        return time ? `${shifted} ${time}` : shifted;
    }
    function descriptionOf(text) {
        if (text === undefined || text === null) return '';
        if (typeof text !== 'string') no('a description is a text');
        const d = block(text, Infinity).replace(/\n{3,}/g, '\n\n');
        if (d.length > DESCRIPTION_MAX) no(`a description is ${DESCRIPTION_MAX} characters at most (this one is ${d.length})`);
        return d;
    }
    function noteOf(text) { const t = whole(block(text, Infinity), 'a note', NOTE_MAX); if (!t) no('a note needs a text'); return t; }

    return api;
}

export { TEMPLATES };
