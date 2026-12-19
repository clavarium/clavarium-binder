#!/usr/bin/env node
/* THE ASKING SIDE OF BINDER: how an agent, or a script, reads and changes the
 * lists it was given. One file, no dependency.
 *
 *   a command    `binder`, `binder show LIST`, `binder add LIST "title"`...
 *                (bin/binder.mjs imports this file)
 *   MCP          `node binder.mjs [--dir FOLDER]`: the same verbs as tools,
 *                over standard input and output (JSON-RPC 2.0, one message per line)
 *
 * IT ASKS, IT NEVER WRITES THE BINDER. The binder is held by its keeper (binder
 * serve, or the application that runs Binder), out of the agent's reach: what
 * an agent could write, it could rewrite. Here, the agent's own folder:
 *
 *   asks.jsonl      the agent's: what it asks, one line each
 *   answers.jsonl   the keeper's: the answer to each ask, by its id
 *
 * The keeper says who asks by the folder the ask came from: an agent cannot
 * speak as another one, nor as a person. See docs/protocol.md.
 */
import { appendFileSync, readFileSync, mkdirSync, statSync, lstatSync, realpathSync, openSync, readSync, closeSync, constants } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';

export const VERSION = '0.1.74-next.1';
export const FOLDER = '.binder';
/* How long an ask waits for its answer. The keeper answers within a second or two. */
export const WAIT_MS = 45_000;
export const NO_KEEPER = 'No answer: nobody keeps this binder right now -- its application is restarting (try again in a minute) or not running. Nothing was changed.';

const parsed = (line) => { try { const j = JSON.parse(line); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch { return null; } };
/* A JSON-lines file, its objects. READ ONCE, THEN ONLY WHAT WAS ADDED (18-11: the keeper read every folder's asks
   and answers whole each second, and each ask read the answers whole 6 times a second: grown over weeks, that held
   the owner's server): per file, where it was read up to; grown, only its new bytes; replaced or shrunk, read again
   whole. The list given is the one kept: read it, never change it. Never through a link. */
export const LINES_KEPT = 512;
const kept = new Map();
export function lines(file) {
    let info;
    try { info = lstatSync(file); } catch { kept.delete(file); return []; }
    if (info.isSymbolicLink() || !info.isFile()) { kept.delete(file); return []; }
    let k = kept.get(file);
    if (k && (k.ino !== info.ino || k.dev !== info.dev || info.size < k.offset)) k = undefined;
    if (k && info.size === k.size && info.mtimeMs === k.mtimeMs) return k.rows;
    if (!k) k = { ino: info.ino, dev: info.dev, offset: 0, rows: [], size: 0, mtimeMs: 0 };
    try {
        const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        try {
            const want = info.size - k.offset;
            const buf = Buffer.alloc(Math.max(0, want));
            let got = 0;
            while (got < want) { const n = readSync(fd, buf, got, want - got, k.offset + got); if (n <= 0) break; got += n; }
            const end = buf.subarray(0, got).lastIndexOf(0x0a);
            if (end >= 0) {
                for (const line of buf.subarray(0, end).toString('utf8').split('\n')) { if (!line) continue; const j = parsed(line); if (j) k.rows.push(j); }
                k.offset += end + 1;
            }
            k.size = k.offset + (end >= 0 ? got - end - 1 : got); k.mtimeMs = info.mtimeMs;
        } finally { closeSync(fd); }
    } catch { kept.delete(file); return []; }
    kept.delete(file); kept.set(file, k);
    if (kept.size > LINES_KEPT) kept.delete(kept.keys().next().value);
    return k.rows;
}
const isFolder = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };

/* The folder: `dir`, else $BINDER_DIR, else the nearest .binder from `from` up. */
export function findFolder({ dir, env = process.env, from = process.cwd() } = {}) {
    if (dir) return resolve(from, dir);
    if (env.BINDER_DIR) return resolve(from, env.BINDER_DIR);
    for (let at = resolve(from); ; at = dirname(at)) {
        if (isFolder(join(at, FOLDER))) return join(at, FOLDER);
        if (dirname(at) === at) return null;
    }
}

/* One ask, and its answer: { ok, text, data? }. */
export async function ask(dir, op, args = {}, { wait = WAIT_MS, every = 150 } = {}) {
    mkdirSync(dir, { recursive: true });
    const id = randomUUID();
    appendFileSync(join(dir, 'asks.jsonl'), `${JSON.stringify({ id, at: new Date().toISOString(), op, args })}\n`);
    const until = Date.now() + wait;
    for (;;) {
        const answer = lines(join(dir, 'answers.jsonl')).find((a) => a.ask === id);
        if (answer) return { ok: answer.ok === true, text: String(answer.text ?? ''), ...(answer.data !== undefined ? { data: answer.data } : {}) };
        if (Date.now() >= until) return { ok: false, text: NO_KEEPER, nokeeper: true };
        await new Promise((r) => setTimeout(r, every));
    }
}

/* AN ADD WITH ITS SOURCES, whatever keeper answers: one that attaches them says "Attached: N." (0.1.71-next.3 on);
   an older one drops them, so they are attached here, one ask each, to the card it says it added. */
export async function askOp(dir, op, args = {}, options = {}) {
    const r = await ask(dir, op, args, options);
    if (op !== 'add' || !r.ok || !Array.isArray(args.attach) || !args.attach.length || /^(Attached|Not attached)/m.test(r.text)) return r;
    const id = /^Added #(\d+)/.exec(r.text)?.[1];
    if (!id) return r;
    const said = [];
    for (const one of args.attach) {
        let s; try { s = attachOf(one); } catch (error) { said.push(`Not attached: ${error.message}`); continue; }
        const a = await ask(dir, 'attach', { id, ...s }, options);
        said.push(a.ok ? `Attached: ${s.kind} ${s.ref}.` : `Not attached: ${s.ref} (${a.text})`);
    }
    return { ...r, text: [r.text, ...said].join('\n') };
}

/* ---- ONE HELP PER VERB ----
   Each verb's text is said twice, never written twice: it is the MCP tool's description, and, under its
   usage lines, what `binder VERB --help` prints (13-12: the two had drifted; an option the command took, such
   as --lang, and a verb, columns, were nowhere in the help). `options`: every option the command takes for that
   verb -- 'value', 'flag' (no value), or 'list' (given again, or comma-separated: each is kept); anything else
   that looks like an option is refused (bin/binder.mjs), and a test checks each one is in its help. `short`:
   its line in `binder --help`; `elsewhere`: an option said where it belongs; `notes`: lines under it there, and in its own help; `also`: a line more in its own
   help. `tool`: its MCP tool, when it has one. */
const TEMPLATE_NAMES = 'batches, development, customers, people, priorities, roadmap, simple';
/* THE SOURCE OF A CARD (16-12: cards made from a mail, a file or an event came without it): one rule, said in
   binder --help, add, edit, note, attach, the matrix's guide; and again by the keeper after an add with nothing attached. */
export const SOURCE_RULE = 'A card born of a mail, a file or an event carries it: attach it when you make the card (add --attach REF, or attach). A mail: --attach "mail:work-mail/CAF12%40example.org | Quote · Ann · 4 Nov"; an event: --attach "event:evt-9f3 | Workshop · 10 Nov 14:00"; a file: --attach /work/quotes/quote-ann.pdf.';
/* A CARD IN TIME (16-12: matrix cards came as fixed points with no date, often wrongly): when each date fits, with
   its option. Said in add, edit and the matrix's guide (host/binder-host.mjs); the keeper nudges a dateless matrix add. */
export const TIME_RULE = 'On a priorities matrix a card\'s point can live in time; choose what fits: a start, when it cannot begin before a day or work begins then (--start 2027-05-12; the matrix hides it until then); a due, for a real deadline (--due 2026-12-20); urgency that rises by itself as the due nears (--due 2026-12-20 --urgency-from 2026-12-01); a course, urgency and importance planned over days (--course "2026-12-01 40 60 linear; due-3 90 80 ease-in"); a recurring task (--repeat 7). A fixed point (urgence and importance, no date) only for a standing priority with no date.';
export const ATTACH_KINDS = ['message', 'file', 'asset', 'branch', 'commit', 'link', 'record', 'mail', 'event'];
/* WHAT --attach (or add's attach) NAMES: "REF" or "REF | title"; or { kind, ref, title }. Its kind, when not given,
   read from the ref: a mail's Tether ref (mail:...) or a .eml file, a link (https://...), a record (#12), a path (/...,
   ./..., ~/...); any other, by its kind first: event:ID, file:PATH, commit:REPO:SHA, branch:REPO:NAME... A refusal
   is thrown as a text. */
export function attachOf(v) {
    let kind, ref, title;
    if (v && typeof v === 'object' && !Array.isArray(v)) ({ kind, ref, title } = v);
    else { const text = String(v ?? ''); const bar = text.indexOf(' | '); ref = bar < 0 ? text : text.slice(0, bar); title = bar < 0 ? undefined : text.slice(bar + 3); }
    ref = String(ref ?? '').trim(); title = title === undefined || title === null ? '' : String(title).trim();
    if (!ref) throw new Error('--attach needs what to attach (a mail ref, event:ID, a file path...)');
    if (kind !== undefined && kind !== null && kind !== '') {
        if (!ATTACH_KINDS.includes(kind)) throw new Error(`attach one of: ${ATTACH_KINDS.join(', ')}`);
        return { kind, ref, title };
    }
    if (/^mail:/i.test(ref) || /\.eml$/i.test(ref)) return { kind: 'mail', ref, title };
    const said = /^([a-z]+):(.+)$/.exec(ref);
    if (said && ATTACH_KINDS.includes(said[1]) && said[1] !== 'mail') return { kind: said[1], ref: said[2], title };
    if (/^https?:\/\//i.test(ref)) return { kind: 'link', ref, title };
    if (/^#\d+$/.test(ref)) return { kind: 'record', ref, title };
    if (/^(\/|\.\.?\/|~\/)/.test(ref)) return { kind: 'file', ref, title };
    throw new Error(`--attach ${ref}: say its kind first (event:ID, file:PATH, commit:REPO:SHA...; a mail's ref starts with mail:)`);
}
const FIELD_TYPES = 'text, number, date, link, photo, relation, dates';
export const VERBS = {
    lists: {
        usage: ['binder'], also: 'binder lists is the same.',
        short: 'your lists',
        text: 'The lists you were given, with how many records each holds and whether you may change them.',
        options: {}, tool: 'lists',
    },
    show: {
        usage: ['binder show LIST [--state S] [--mine] [--archived] [--changed-since YYYY-MM-DD] [--quiet-for DAYS]'],
        also: 'binder list LIST is the same; --since DAY is the same as --changed-since DAY.',
        short: 'the records of a list, by state',
        text: 'The records of a list, by state. Filter by state, only yours, by activity (changed since a day, or open and quiet for so many days).',
        options: { '--state': 'value', '--mine': 'flag', '--archived': 'flag', '--changed-since': 'value', '--since': 'value', '--quiet-for': 'value' }, tool: 'show',
    },
    get: {
        usage: ['binder get ID'],
        short: 'one record: fields, notes, what is attached, its history',
        text: 'One record whole: its fields, notes, what is attached, its history.',
        options: {}, tool: 'get',
    },
    search: {
        usage: ['binder search "text"'],
        short: 'in every list you can see',
        text: 'Records whose title, notes or fields hold a text, in every list you can see.',
        options: {}, tool: 'search',
    },
    people: {
        usage: ['binder people'],
        short: 'who may carry a record (--owner ID): the person you work for, others, conversations',
        text: 'Who may carry a record (its owner), by id: the person you work for, the other people, the conversations. "me" is yourself.',
        options: {}, tool: 'people',
    },
    add: {
        usage: ['binder add LIST "title" [--description "text"] [--state S] [--due DATE] [--remind-before DAYS] [--owner me] [--note "text"] [--field name=value] [--start DATE] [--urgency-from DATE] [--course "DAY U I EASE; ..."] [--repeat on|DAYS] [--attach REF]'],
        also: '--owner A,B or --owner A --owner B; --field a=1 --field b=2, or --field a=1,b=2; --attach again for each source.',
        short: 'add a record, with a description a person reads at a glance, and its source attached',
        notes: ['--attach REF or "REF | title": a mail\'s ref (mail:...), event:ID, a file path (/work/...), a link, #12; again for each'],
        text: `Add a record to a list (in its first state unless you say), with a short title and a description a person understands at a glance. ${SOURCE_RULE} You cannot add it approved: a person ticks it. On a priorities matrix, give its fields urgence and importance (0-100; also charge, delegabilite) and its owner -- "show" tells what each means. ${TIME_RULE}`,
        options: { '--description': 'value', '--state': 'value', '--due': 'value', '--remind-before': 'value', '--owner': 'list', '--note': 'value', '--field': 'list', '--start': 'value', '--urgency-from': 'value', '--course': 'value', '--repeat': 'value', '--attach': 'list' }, tool: 'add',
    },
    edit: {
        usage: ['binder edit ID [--title "t"] [--description "text"] [--due DATE|none] [--remind-before DAYS|none] [--repeat on|DAYS|none] [--urgency-from DATE|none] [--course "DAY U I EASE; ..."|none] [--start DATE|none] [--owner me|ID|me,ID|NAME|none] [--field name=value] [--cover PICTURE|none]'],
        also: '--owner A,B or --owner A --owner B; --field a=1 --field b=2, or --field a=1,b=2.',
        short: 'change a record',
        notes: ['--cover: the picture the card is shown by: one attached (its ref), or a photo field'],
        text: `Change a record: title, description, fields, owners, due date, lead reminder, recurrence, cover picture (empty to remove it). A card updated from a mail, a file or an event: attach that source too (attach). ${SOURCE_RULE} ${TIME_RULE}`,
        elsewhere: { '--state': 'a record changes state with binder move ID STATE' },
        options: { '--title': 'value', '--description': 'value', '--due': 'value', '--remind-before': 'value', '--repeat': 'value', '--urgency-from': 'value', '--course': 'value', '--start': 'value', '--owner': 'list', '--field': 'list', '--cover': 'value' }, tool: 'edit',
    },
    move: {
        usage: ['binder move ID STATE [--next DATE]'],
        short: 'past a gate, only what a person approved; a recurrent record reopens on done',
        text: 'Put a record in another state of its list. Past a gate (an approval), only once a person approved it. A recurrent record moved to a done state does not close: it reopens with its due shifted to the next occurrence (or to "next").',
        options: { '--next': 'value' }, tool: 'move',
    },
    note: {
        usage: ['binder note ID "text"', 'binder note ID --delete N'],
        short: 'a short note: a decision, a fact, a result; --delete N takes back note N of yours (its number in binder get)',
        text: 'Add a short note to a record: a decision, a fact, a result. Talking with the person stays in the chat. A note that comes from a mail, a file or an event: attach that source too (attach), never paste it. A note of yours given by mistake is taken back by its number (delete).',
        options: { '--delete': 'value' }, tool: 'note',
    },
    attach: {
        usage: ['binder attach ID KIND REF ["title"]'],
        short: 'KIND: message, file, asset, branch, commit, link, record, mail, event',
        notes: ['attach the sources a card stands on, generously; never copy their text into it', 'a mail: its Tether ref, binder attach 12 mail "mail:box/ID@example.com" "Quote · Ann · 4 Nov"', 'an event: binder attach 12 event evt-9f3 "Workshop · 10 Nov 14:00"; a file: binder attach 12 file /work/quotes/quote-ann.pdf'],
        text: `Attach something to a record: a message of the chat, a file, an asset, a branch, a commit, a link, another record, a mail or a calendar event (its Tether ref). Give a title the card shows (a mail's subject and date, an event's title and time). Attach every source a card stands on -- the message that asked, the mail, the file, the commit -- generously, rather than copying its text into the card: the card stays short, the person opens the source in a tap, and you find it again later. ${SOURCE_RULE}`,
        options: {}, tool: 'attach',
    },
    detach: {
        usage: ['binder detach ID WHAT'],
        short: 'take back something attached (its ref or its id, as binder get shows it)',
        text: 'Take back something attached to a record.',
        options: {}, tool: 'detach',
    },
    archive: {
        usage: ['binder archive ID', 'binder restore ID'],
        short: 'a record out of its list, or back',
        text: 'Archive a record (it leaves the list; found again with archived), or restore it.',
        options: {}, tool: 'archive',
    },
    new: {
        usage: ['binder new TEMPLATE ["title"]'], also: 'binder new-list is the same.',
        short: 'a list of your own, when none you were given fits',
        notes: [`TEMPLATE: ${TEMPLATE_NAMES}`],
        text: `Make a list from a template (${TEMPLATE_NAMES}) when none you were given fits: it is given to you alone, and the person sees it. Batches: the work you propose; the person ticks what you may start.`,
        options: {}, tool: 'new-list',
    },
    retype: {
        usage: ['binder retype LIST TEMPLATE [--lang en|fr]'],
        short: 'give an existing list another type (its view + fields), keeping every record',
        text: 'Change a list\'s type: apply a template\'s view and add its missing fields (e.g. make a list a "priorities" matrix), keeping every record and what the list already has -- it never removes anything. Allowed only where a person turned on "fields an agent may change".',
        options: { '--lang': 'value' }, tool: 'retype',
    },
    'archive-list': {
        usage: ['binder archive-list LIST', 'binder restore-list LIST'],
        short: 'a list you made out of your tabs, or back',
        text: 'Archive a list you made (it leaves your tabs; a person still sees it and can restore or delete it), or restore it. You cannot delete a list; only a person does. Archived lists do not count against your few-lists limit.',
        options: {}, tool: 'archive-list',
    },
    columns: {
        usage: ['binder columns LIST add "Name" [--after STATE|--before STATE]', 'binder columns LIST rename "Old" "New"'],
        short: 'add or rename a column (a state) of a list; never removes one',
        text: 'Add a column (a state) to a list, at the end or after or before another, or rename one; every other column stays as it is, its gate too. An agent never removes a column. Allowed where a person left "columns an agent may change" on.',
        options: { '--after': 'value', '--before': 'value' }, tool: 'columns',
    },
    field: {
        usage: ['binder field LIST add NOM [TYPE]', 'binder field LIST remove NOM'],
        short: 'add a field to a list, or remove one (a person only)',
        notes: [`TYPE: ${FIELD_TYPES}; text by default`],
        text: `Add a field to a list (${FIELD_TYPES}; text by default), keeping every other field. Removing one is a person's. Allowed only where a person turned on "fields an agent may change".`,
        options: {}, tool: 'field',
    },
    view: {
        usage: ['binder view LIST VIEW'],
        short: 'the view a list opens in: list, columns, cards, matrix, tree (relations, a People list)',
        text: 'Set the view a list opens in, for everyone: list, columns, cards, matrix (a priorities list), tree (a People list: its family tree and its circles of relations). Nothing else changes.',
        options: {}, tool: 'view',
    },
    link: {
        usage: ['binder link LIST A KIND B [--detail D] [--from DAY] [--to DAY] [--label L] [--back L]'],
        short: 'family: A is B\'s parent, child, partner, sibling, or other (--label friend); A and B by number or name',
        notes: ['--detail: adoptive|step for a parent; married|civil|partner for a partner. --from/--to: a partner\'s wedding, divorce', 'other: --label godparent (--back godchild, what B\'s side reads); a name for several cards is refused with their numbers: ask which one'],
        text: 'Link two cards of a People list, "A is B\'s KIND": parent (child is the same, the other way), partner, sibling (a brother or sister whose parents are not known: else give them their parents), or other with a short label (friend, godparent, guardian; --back for the other side, godchild). A card by its number (#12) or its name; a name for several cards is refused with the candidates (number, name, born): ask the person which one, then give the number; a name for none: add the card first. Linked again, the same two: its detail and dates change. --detail: biological, adoptive or step for a parent; married, civil or partner for a partner, with --from and --to (a wedding, a divorce). Days: 1921-03-04, 1921-03, 1921, about 1850, before 1900, after 1850. Children and brothers and sisters are read from the parents; sibling is only for those whose parents are not in the list. The page draws the family as a tree.',
        options: { '--detail': 'value', '--from': 'value', '--to': 'value', '--label': 'value', '--back': 'value' }, tool: 'link',
    },
    unlink: {
        usage: ['binder unlink LIST A B'],
        short: 'take off every link between two cards (by number or name)',
        text: 'Take off every link between two cards of a list (parent, partner, sibling, other), both ways.',
        options: {}, tool: 'unlink',
    },
    date: {
        usage: ['binder date LIST A DAY "label"', 'binder date LIST A DAY --remove'],
        short: 'a key date on a card (a baptism, a wedding, a move), or --remove it',
        text: 'Add a key date to a card of a People list (a baptism, a move, a diploma): a day (1956-06-02, 1956, about 1850, before 1900) and a few words; again for each. --remove takes one off by its day (and its words when two share a day). Born and died are fields (binder edit ID --field born=1921); a wedding goes on the partner link (link --from).',
        options: { '--remove': 'flag' }, tool: 'date',
    },
    serve: {
        usage: ['binder serve [--store DIR] [--port N] [--side FOLDER=NAME] [--lang en|fr]'],
        short: 'keep a binder yourself, with its page (no application)',
        text: 'Keep a binder yourself, and show its page on this machine (127.0.0.1 only). --store: where it is kept (out of the agents\' reach); --side, again for each: an agent\'s folder and its name.',
        options: { '--store': 'value', '--port': 'value', '--side': 'list', '--lang': 'value' },
    },
};
/* Other words for a verb (rules 6 and 7 of the common convention): the verb named as the MCP tool is, or as
   the other tools say it. The documented word stays the one shown first. */
export const ALIASES = { list: 'show', 'new-list': 'new', restore: 'archive', 'restore-list': 'archive-list' };
/* What binder can do, in three lines: said once by the first plain "binder" (bin/binder.mjs). */
export const DIGEST = `About binder: lists kept with the person. A card: binder add LIST "title" --description "..." --attach SOURCE (the mail, file or event it comes from), then note, attach, move it.
Your own list: binder new TEMPLATE "name" (${TEMPLATE_NAMES}); past a gate, only what the person ticked.
Each verb has its own help: binder VERB --help. (Said once.)`;

/* ---- MCP ---- */
const S = (description) => ({ type: 'string', description });
const DESCRIBE = S('for a person, short and clear: what it is and why, 1 to 3 lines (Markdown-ish: "- " lists, **bold**, links); empty removes it. Never paste a source into it: attach the source (attach)');
/* A list, as an array or as a text with commas: both taken (rule 4). */
const LIST = (description) => ({ anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], description });
const tool = (verb, inputSchema) => ({ name: VERBS[verb].tool, description: VERBS[verb].text, inputSchema });
export const TOOLS = [
    tool('lists', { type: 'object', properties: {} }),
    tool('show', { type: 'object', properties: { list: S('its name or id'), state: S('a state of the list'), mine: { type: 'boolean' }, archived: { type: 'boolean' }, changedSince: S('only records changed on or after this day (YYYY-MM-DD): what moved since'), since: S('the same as changedSince'), quietFor: { type: 'integer', description: 'only records still open that have not changed in this many days: what has gone quiet' } }, required: ['list'] }),
    tool('people', { type: 'object', properties: {} }),
    tool('get', { type: 'object', properties: { id: S('the record number, as #12 or 12') }, required: ['id'] }),
    tool('search', { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }),
    tool('add', { type: 'object', properties: { list: S('its name or id'), title: { type: 'string' }, description: DESCRIBE, state: { type: 'string' }, due: S('2026-11-04 or 2026-11-04 09:00'), remindBefore: { type: 'integer', description: 'remind the owners this many days before the due time (e.g. 1, 3, 7)' }, owner: LIST('who carries it: the person\'s id (see people), "me" for yourself, or a conversation id; two (an array, or comma-separated): the carrier, then the reinforcement (its share is the field delegabilite)'), note: { type: 'string' }, fields: { type: 'object', description: '{ field name: value }' }, start: S('the day work can begin (2027-05-12): before it, a matrix does not show it'), urgencyFrom: S('automatic urgency: it rises on its own from this date (2026-12-01) to the due date (needs a due date)'), course: { description: 'In a matrix: urgency and importance planned at 2 to 4 dates: "2026-12-01 40 60 linear; due-3 90 80 ease-in" (day or due±N, urgency, importance, ease: linear, ease-in, ease-out, ease-in-out, steps); or an array of {at, u, i, ease}' }, repeat: S('recurrent (it never closes): "on" or a number of days (7, 14)'), attach: { type: 'array', items: { anyOf: [{ type: 'string' }, { type: 'object', properties: { kind: { type: 'string', enum: ATTACH_KINDS }, ref: { type: 'string' }, title: { type: 'string' } }, required: ['ref'] }] }, description: 'the sources it comes from, attached at once: "mail:work-mail/CAF12%40example.org | Quote · Ann · 4 Nov", "event:evt-9f3 | Workshop · 10 Nov 14:00", "/work/quotes/quote-ann.pdf"; or { kind, ref, title }' } }, required: ['list', 'title'] }),
    tool('edit', { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, description: DESCRIBE, due: { type: 'string' }, remindBefore: { type: 'integer', description: 'remind the owners this many days before the due time (e.g. 1, 3, 7); 0 removes it' }, repeat: S('make it recurrent (it never closes): "on" (no fixed rhythm), a number of days (e.g. 7, 14), or "none" to clear'), owner: LIST('who carries it: the person\'s id (see people), "me" for yourself, a conversation id; two (an array, or comma-separated), for a carrier and who could take part of it ("person:x,conversation:y"); empty for nobody'), fields: { type: 'object' }, cover: S('the picture the card is shown by, when it has several: a picture attached (its ref) or a photo field; empty to remove it'), urgencyFrom: S('automatic urgency: it rises on its own from this date (2026-11-04) to the due date, as a matrix shows it (needs a due date); "none" for an urgency set by hand'), start: S('the day it starts (2027-05-12): before it, a matrix does not show it; "none" removes it'), course: { description: 'In a matrix: urgency and importance at a few dates (2 to 4), the point moving between them by itself each day. Text: "2026-11-16 70 70 ease-in; 2026-11-30 95 80 linear" (day, urgency, importance, how it goes to the next: linear, ease-in, ease-out, ease-in-out, steps); a day is fixed or tied to the due date: "due-7 60 70 linear; due 95 90 linear" (days before or after it; it follows the due date when it moves). Or an array of {at, u, i, ease}. "none" removes it.' } }, required: ['id'] }),
    tool('move', { type: 'object', properties: { id: { type: 'string' }, state: { type: 'string' }, next: S('for a recurrent record rolled over: its next due day (YYYY-MM-DD), instead of the rhythm') }, required: ['id', 'state'] }),
    tool('note', { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' }, delete: { type: 'integer', description: 'instead of a text: take back note N of yours (its number in get)' } }, required: ['id'] }),
    tool('attach', { type: 'object', properties: { id: { type: 'string' }, kind: { type: 'string', enum: ATTACH_KINDS }, ref: S('what it is: a path, a URL, repository:branch, repository:sha, a message id, a record number, a mail\'s Tether ref (mail:TARGET/MESSAGE-ID, the "ref:" line Tether gives) or a .eml path, an event id'), title: S('what the card shows for it: a mail\'s subject + sender + date, an event\'s title + date') }, required: ['id', 'kind', 'ref'] }),
    tool('detach', { type: 'object', properties: { id: { type: 'string' }, what: S('what get shows of it: its ref or its id') }, required: ['id', 'what'] }),
    tool('new', { type: 'object', properties: { template: S(TEMPLATE_NAMES), title: S('its name; the template\'s by default') }, required: ['template'] }),
    tool('archive-list', { type: 'object', properties: { list: S('its name or id'), restore: { type: 'boolean' } }, required: ['list'] }),
    tool('retype', { type: 'object', properties: { list: S('its name or id'), template: S(TEMPLATE_NAMES), lang: S('en or fr, for the names of the fields added') }, required: ['list', 'template'] }),
    tool('archive', { type: 'object', properties: { id: { type: 'string' }, restore: { type: 'boolean' } }, required: ['id'] }),
    tool('columns', { type: 'object', properties: { list: S('its name or id'), add: S('the name of a column to add'), after: S('with add: the column it comes after'), before: S('with add: the column it comes before'), rename: S('the column to rename (its name)'), to: S('with rename: its new name') }, required: ['list'] }),
    tool('view', { type: 'object', properties: { list: S('its name or id'), view: { type: 'string', enum: ['list', 'columns', 'cards', 'matrix', 'tree'] } }, required: ['list', 'view'] }),
    tool('link', { type: 'object', properties: { list: S('its name or id'), from: S('A: a card number (#12) or a name'), kind: { type: 'string', enum: ['parent', 'child', 'partner', 'sibling', 'other'], description: 'A is B\'s KIND' }, to: S('B: a card number or a name'), detail: S('a parent: biological, adoptive, step; a partner: married, civil, partner; "none" clears'), from_day: S('a partner link: since (a wedding): 1985-06-01, 1985, about 1985'), to_day: S('a partner link: until (a divorce, a death)'), label: S('kind other: what A is to B, a few words (friend, godparent)'), back: S('kind other: what B is to A, when it differs (godchild)') }, required: ['list', 'from', 'kind', 'to'] }),
    tool('unlink', { type: 'object', properties: { list: S('its name or id'), from: S('a card number or a name'), to: S('a card number or a name') }, required: ['list', 'from', 'to'] }),
    tool('date', { type: 'object', properties: { list: S('its name or id'), card: S('a card number or a name'), day: S('1956-06-02, 1956-06, 1956, about 1850, before 1900'), label: S('what happened, a few words (Baptism, Moved to Lyon)'), remove: { type: 'boolean', description: 'take the date of that day off instead' } }, required: ['list', 'card', 'day'] }),
    tool('field', { type: 'object', properties: { list: S('its name or id'), add: S('the name of a field to add'), type: { type: 'string', enum: FIELD_TYPES.split(', '), description: 'with add; text by default' }, remove: S('the name of a field to remove (a person only)') }, required: ['list'] }),
];
/* A list given as an array or as a text with commas (rule 4): its items; "" or [] for none. */
export const listOf = (v) => (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim()).filter(Boolean);
/* A tool's arguments as the keeper reads them. Also by the names the command uses (new, restore, restore-list),
   never listed: the tools list keeps one name each. */
export function asked(name, a = {}) {
    const owners = a.owner === undefined ? undefined : listOf(a.owner);
    switch (name) {
        case 'lists': return ['lists', {}];
        case 'people': return ['people', {}];
        case 'show': return ['show', { list: a.list, state: a.state, mine: !!a.mine, archived: !!a.archived, changedSince: a.changedSince ?? a.since, quietFor: a.quietFor }];
        case 'get': return ['get', { id: a.id }];
        case 'search': return ['search', { text: a.text }];
        case 'add': return ['add', { list: a.list, title: a.title, description: a.description, state: a.state, due: a.due, remindBefore: a.remindBefore, owners, note: a.note, fields: a.fields, start: a.start, urgencyFrom: a.urgencyFrom, course: a.course, repeat: a.repeat, via: 'mcp', ...(a.attach === undefined || a.attach === null ? {} : { attach: Array.isArray(a.attach) ? a.attach : [a.attach] }) }];
        case 'edit': return ['edit', { id: a.id, title: a.title, description: a.description, due: a.due, remindBefore: a.remindBefore, repeat: a.repeat, owners, fields: a.fields, cover: a.cover, urgencyFrom: a.urgencyFrom, course: a.course, start: a.start, via: 'mcp' }];
        case 'move': return ['move', { id: a.id, state: a.state, next: a.next }];
        case 'note': return a.delete !== undefined && a.delete !== null ? ['edit-note', { id: a.id, note: String(a.delete), text: '' }] : ['note', { id: a.id, text: a.text }];
        case 'attach': return ['attach', { id: a.id, kind: a.kind, ref: a.ref, title: a.title }];
        case 'view': return ['edit-list', { list: a.list, view: a.view }];
        case 'link': return ['link', { list: a.list, from: a.from, kind: a.kind, to: a.to, detail: a.detail, since: a.from_day ?? a.since, until: a.to_day ?? a.until, label: a.label, back: a.back }];
        case 'unlink': return ['unlink', { list: a.list, from: a.from, to: a.to }];
        case 'date': return ['date', { list: a.list, card: a.card, day: a.day, label: a.label, remove: !!a.remove }];
        case 'detach': return ['detach', { id: a.id, what: a.what }];
        case 'archive': return ['archive', { id: a.id, restore: !!a.restore }];
        case 'restore': return ['archive', { id: a.id, restore: true }];
        case 'new-list': case 'new': return ['create-list', { template: a.template, title: a.title }];
        case 'archive-list': return ['archive-list', { list: a.list, archived: !a.restore }];
        case 'restore-list': return ['archive-list', { list: a.list, archived: false }];
        case 'retype': return ['retype', { list: a.list, template: a.template, lang: a.lang }];
        case 'columns': return ['columns', { list: a.list, ...(a.add !== undefined ? { add: a.add } : {}), ...(a.after !== undefined ? { after: a.after } : {}), ...(a.before !== undefined ? { before: a.before } : {}), ...(a.rename !== undefined ? { rename: { from: a.rename, to: a.to } } : {}) }];
        case 'field': return ['field', { list: a.list, ...(a.add !== undefined ? { add: { name: a.add, type: a.type ?? 'text' } } : {}), ...(a.remove !== undefined ? { remove: a.remove } : {}) }];
        default: return null;
    }
}
export function serve(dir, { input = process.stdin, output = process.stdout, wait } = {}) {
    const reply = (id, result, error) => output.write(`${JSON.stringify({ jsonrpc: '2.0', id, ...(error ? { error } : { result }) })}\n`);
    const rl = createInterface({ input });
    rl.on('line', async (line) => {
        const m = parsed(line);
        if (!m || m.id === undefined) return;
        if (m.method === 'initialize') return reply(m.id, { protocolVersion: m.params?.protocolVersion ?? '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'binder', version: VERSION } });
        if (m.method === 'tools/list') return reply(m.id, { tools: TOOLS });
        if (m.method === 'ping') return reply(m.id, {});
        if (m.method === 'tools/call') {
            const { name, arguments: a = {} } = m.params ?? {};
            const what = asked(name, a);
            if (!what) return reply(m.id, undefined, { code: -32601, message: `no tool ${name}` });
            const r = await askOp(dir, what[0], what[1], wait ? { wait } : {});
            return reply(m.id, { content: [{ type: 'text', text: r.ok ? r.text : `Not done: ${r.text}` }], ...(r.ok ? {} : { isError: true }) });
        }
        return reply(m.id, undefined, { code: -32601, message: `no method ${m.method}` });
    });
    return rl;
}

const HERE = fileURLToPath(import.meta.url);
const main = (() => { try { return realpathSync(process.argv[1] ?? '') === realpathSync(HERE); } catch { return false; } })();
if (main) {
    const at = process.argv.indexOf('--dir');
    const dir = findFolder({ dir: at >= 0 ? process.argv[at + 1] : undefined });
    if (!dir) { process.stderr.write(`No ${FOLDER} folder: give --dir FOLDER.\n`); process.exit(2); }
    /* Under a relay (02-11): a new version installed is taken up between two requests, the session never
       restarted. --child: the server itself, as the relay starts it. */
    if (process.argv.includes('--child') || process.env.BINDER_NO_RELAY === '1' || process.env.MCP_RELAYED === '1') serve(dir);
    else void import('./relay.mjs').then(({ relay }) => relay({ args: [HERE, ...process.argv.slice(2), '--child'], packageJson: join(dirname(HERE), '..', 'package.json') })).catch(() => serve(dir));
}
