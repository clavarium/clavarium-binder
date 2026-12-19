#!/usr/bin/env node
/* THE COMMAND: Binder's verbs for any agent or script that can run a command.
 * It asks through the same folder as the MCP server (server/binder.mjs), and
 * prints the keeper's answer. `binder serve` IS a keeper: the binder and its
 * page, for use without an application.
 *
 *   binder VERB --help: that verb's help, the same text as its MCP tool (server/binder.mjs, VERBS)
 */
import { readFileSync, realpathSync, openSync, closeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { askOp, findFolder, FOLDER, VERSION, VERBS, ALIASES, DIGEST, SOURCE_RULE, attachOf } from '../server/binder.mjs';

/* A usage line, then what it does: on one line when it fits, else below it; its notes below. */
const PAD = 37;
const line = (usage, what) => (usage.length < PAD ? `  ${usage.padEnd(PAD)}${what}` : `  ${usage}\n  ${''.padEnd(PAD)}${what}`);
const shown = (v) => [...v.usage.slice(0, -1).map((u) => `  ${u}`), line(v.usage.at(-1), v.short), ...(v.notes ?? []).map((n) => `  ${''.padEnd(PAD)}${n}`)].join('\n');
export const HELP = `binder: the lists you were given, and their records.

${Object.values(VERBS).map(shown).join('\n')}

Each verb has its own help: binder VERB --help, or binder help VERB (it never acts). binder --version: which binder.
ID: a record's number, 12 or #12. DATE: 2026-11-04, or "2026-11-04 09:00".
--remind-before DAYS reminds the owners that many days before the due time (e.g. 1, 3, 7); none removes it.
--owner A,B: A carries the card, B is its reinforcement; on a matrix, delegabilite is B's share (0-100, 5 at least).
--start DATE: before that day, a matrix does not show it (a card for later); none removes it.
--urgency-from DATE makes its urgency automatic: rising from that date to its due date (a matrix shows it); none: set by hand.
--course "2026-11-16 70 70 ease-in; 2026-11-30 95 80 linear" gives urgency and importance at a few dates (2 to 4); the matrix moves the card between them by itself (linear, ease-in, ease-out, ease-in-out, steps). none removes it.
A list (--owner, --field): comma-separated, or the option given again. --name=value is the same as --name value.
A description is for a person: short and clear, what it is and why, 1 to 3 lines
(Markdown-ish: "- " lists, **bold**, links). --description "" removes it.
${SOURCE_RULE}
An option binder does not know is refused. A title that starts with "-": put -- before it.
You never approve: a person ticks what may go on. Talking with them stays in the chat.
The folder used is --dir FOLDER, else $BINDER_DIR, else the nearest ${FOLDER} folder from here up.
binder ${VERSION}`;

/* One verb's help: its usage lines, then the same text its MCP tool gives. */
export const helpOf = (verb) => {
    const v = VERBS[ALIASES[verb] ?? verb];
    return `${v.usage.join('\n')}\n${v.also ? `${v.also}\n` : ''}${(v.notes ?? []).map((n) => `${n}\n`).join('')}\n${v.text}\n`;
};
const usage = (verb) => `Usage: ${VERBS[verb].usage.join(', or ')}. More: binder ${verb} --help.`;

/* THE DIGEST, ONCE A SESSION: the first plain "binder" since the machine started says what binder can do.
   The mark is a file in the temporary folder, by the binder folder and the boot (so a restart says it again);
   never in the binder folder, whose files are the protocol's. Only the one that makes the mark says it. */
export function firstOfSession(folder) {
    let boot = '';
    try { boot = readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch { /* none: by the folder alone */ }
    const mark = join(tmpdir(), `binder-said-${createHash('sha256').update(`${folder}\n${boot}`).digest('hex').slice(0, 16)}`);
    try { closeSync(openSync(mark, 'wx')); return true; } catch { return false; }
}

/* THE WORDS OF A COMMAND LINE: options by name (only those the verb takes; --name=value also), the rest in
   order. A value option is given once; a list option ('list') may come again, each kept. Anything else that
   looks like an option is refused: until 0.1.67-next.1, "binder add L t --owners me" added the card with no
   owner, and said nothing. After --, all is words. */
const OPTION = /^--?[A-Za-z][A-Za-z0-9-]*(=|$)/;
const near = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const keep = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = keep; } } return d[b.length]; };
function words(verb, said, rest) {
    const known = VERBS[verb].options;
    const flags = {}, plain = [];
    for (let i = 0; i < rest.length; i++) {
        const w = rest[i];
        if (w === '--') { plain.push(...rest.slice(i + 1)); break; }
        if (!OPTION.test(w)) { plain.push(w); continue; }
        const eq = w.indexOf('=');
        const [name, inline] = eq > 0 ? [w.slice(0, eq), w.slice(eq + 1)] : [w, undefined];
        const kind = Object.hasOwn(known, name) ? known[name] : undefined;
        if (!kind) {
            if (VERBS[verb].elsewhere?.[name]) throw new Error(`binder ${said} does not know ${name}: ${VERBS[verb].elsewhere[name]}`);
            const guess = Object.keys(known).find((k) => near(name, k) <= 2);
            const knows = Object.keys(known).length ? `it knows ${Object.keys(known).join(', ')}` : 'it takes no option';
            throw new Error(`${said === 'lists' ? 'binder alone' : `binder ${said}`} does not know ${name}${guess ? `; did you mean ${guess}?` : ` (${knows})`}`);
        }
        const key = name.slice(2);
        if (kind === 'flag') { if (inline !== undefined) throw new Error(`${name} takes no value`); flags[key] = true; continue; }
        const value = inline ?? rest[++i];
        if (value === undefined) throw new Error(`${name} needs a value`);
        if (kind === 'list') { (flags[key] ??= []).push(value); continue; }
        if (Object.hasOwn(flags, key)) throw new Error(`${name} is given twice`);
        flags[key] = value;
    }
    return { flags, plain };
}
/* --field name=value, again for each, or several in one: a comma starts another only where a name= follows
   (a value may hold commas: "Paris, France"). */
const FIELD_SPLIT = /,(?=\s*[\p{L}_][\p{L}\p{N} _-]*=)/u;
const verbOf = (word) => (Object.hasOwn(VERBS, word) ? word : Object.hasOwn(ALIASES, word) ? ALIASES[word] : null);

/* A command line, read: [op, args] or a refusal. */
export function read(argv) {
    const [first, ...after] = argv;
    const said = first === undefined || OPTION.test(first) ? 'lists' : first;
    const rest = said === first ? after : argv;
    const verb = verbOf(said);
    if (!verb) {
        const guess = [...Object.keys(VERBS), ...Object.keys(ALIASES)].find((k) => near(said, k) <= 1);
        return { refused: `Unknown: ${said}.${guess ? ` Did you mean ${guess}?` : ''} Run "binder --help".` };
    }
    let flags, plain;
    try { ({ flags, plain } = words(verb, said, rest)); } catch (error) { return { refused: `${error.message}${error.message.endsWith('?') ? '' : '.'} ${usage(verb)}` }; }
    const fields = {};
    for (const one of flags.field ?? []) {
        for (const v of one.split(FIELD_SPLIT)) { const at = v.indexOf('='); if (at < 1) return { refused: `--field takes name=value. ${usage(verb)}` }; fields[v.slice(0, at).trim()] = v.slice(at + 1); }
    }
    if (flags['changed-since'] !== undefined && flags.since !== undefined) return { refused: `--since and --changed-since are the same: give one. ${usage(verb)}` };
    const owner = flags.owner === undefined ? undefined : flags.owner.join(',');
    const owners = owner === undefined ? undefined : owner === 'none' ? [] : owner.split(',').map((x) => x.trim()).filter(Boolean);
    const due = flags.due === 'none' ? '' : flags.due;
    const remind = flags['remind-before'] === undefined ? {} : { remindBefore: flags['remind-before'] === 'none' ? '' : flags['remind-before'] };
    const has = Object.keys(fields).length ? { fields } : {};
    let attach;
    try { attach = flags.attach === undefined ? {} : { attach: flags.attach.map(attachOf) }; } catch (error) { return { refused: `${error.message}. ${usage(verb)}` }; }
    switch (said === 'list' ? 'show' : said === 'new-list' ? 'new' : said) {
        case 'lists': return plain.length ? { refused: `binder alone lists; it takes nothing else ("${plain.join(' ')}"). ${usage('lists')}` } : ['lists', {}];
        case 'people': return ['people', {}];
        case 'show': return plain[0] ? ['show', { list: plain[0], state: flags.state, mine: !!flags.mine, archived: !!flags.archived, changedSince: flags['changed-since'] ?? flags.since, quietFor: flags['quiet-for'] }] : { refused: 'say which list: binder show LIST' };
        case 'get': return plain[0] ? ['get', { id: plain[0] }] : { refused: 'say which record: binder get ID' };
        case 'search': return plain.length ? ['search', { text: plain.join(' ') }] : { refused: 'say what to look for' };
        case 'add': return plain.length >= 2 ? ['add', { list: plain[0], title: plain.slice(1).join(' '), state: flags.state, due, owners, note: flags.note, description: flags.description, ...remind, ...has, ...(flags.start === undefined ? {} : { start: flags.start }), ...(flags['urgency-from'] === undefined ? {} : { urgencyFrom: flags['urgency-from'] }), ...(flags.course === undefined ? {} : { course: flags.course }), ...(flags.repeat === undefined ? {} : { repeat: flags.repeat }), ...attach }] : { refused: 'binder add LIST "title"' };
        case 'edit': return plain[0] ? ['edit', { id: plain[0], title: flags.title, description: flags.description, due, owners, ...remind, ...(flags.repeat === undefined ? {} : { repeat: flags.repeat }), ...(flags.cover === undefined ? {} : { cover: flags.cover === 'none' ? '' : flags.cover }), ...(flags['urgency-from'] === undefined ? {} : { urgencyFrom: flags['urgency-from'] === 'none' ? '' : flags['urgency-from'] }), ...(flags.course === undefined ? {} : { course: flags.course }), ...(flags.start === undefined ? {} : { start: flags.start === 'none' ? '' : flags.start }), ...has }] : { refused: 'say which record: binder edit ID' };
        case 'move': return plain.length === 2 ? ['move', { id: plain[0], state: plain[1], next: flags.next }] : { refused: 'binder move ID STATE' };
        case 'note':
            /* A note of one's own taken back, by its number as "binder get" shows it (a double, a mistake). */
            if (flags.delete !== undefined) return plain[0] ? ['edit-note', { id: plain[0], note: flags.delete, text: '' }] : { refused: 'binder note ID --delete N' };
            return plain.length >= 2 ? ['note', { id: plain[0], text: plain.slice(1).join(' ') }] : { refused: 'binder note ID "text"' };
        case 'attach': return plain.length >= 3 ? ['attach', { id: plain[0], kind: plain[1], ref: plain[2], title: plain.slice(3).join(' ') }] : { refused: 'binder attach ID KIND REF ["title"]' };
        case 'detach': return plain.length === 2 ? ['detach', { id: plain[0], what: plain[1] }] : { refused: 'binder detach ID WHAT' };
        case 'archive': return plain[0] ? ['archive', { id: plain[0], restore: false }] : { refused: 'binder archive ID' };
        case 'restore': return plain[0] ? ['archive', { id: plain[0], restore: true }] : { refused: 'binder restore ID' };
        case 'new': return plain[0] ? ['create-list', { template: plain[0], title: plain.slice(1).join(' ') || undefined }] : { refused: 'binder new TEMPLATE ["title"]' };
        case 'retype': return plain[0] && plain[1] ? ['retype', { list: plain[0], template: plain[1], ...(flags.lang ? { lang: flags.lang } : {}) }] : { refused: 'binder retype LIST TEMPLATE  (a person only; keeps every record)' };
        case 'archive-list': case 'restore-list': return plain[0] ? ['archive-list', { list: plain[0], archived: said === 'archive-list' }] : { refused: `binder ${said} LIST` };
        case 'columns': {
            const [list, action, ...more] = plain;
            if (!list || !action) return { refused: 'binder columns LIST add "Name" [--after STATE|--before STATE] | binder columns LIST rename "Old" "New"' };
            if (action === 'add') return more.length ? ['columns', { list, add: more.join(' '), ...(flags.after ? { after: flags.after } : {}), ...(flags.before ? { before: flags.before } : {}) }] : { refused: 'binder columns LIST add "Name"' };
            if (action === 'rename') return more.length >= 2 ? ['columns', { list, rename: { from: more[0], to: more.slice(1).join(' ') } }] : { refused: 'binder columns LIST rename "Old" "New"' };
            return { refused: 'binder columns LIST add "Name" | rename "Old" "New"' };
        }
        case 'field': {
            const TYPES = ['text', 'number', 'date', 'link', 'photo', 'relation', 'dates'];
            const [list, action, ...more] = plain;
            if (!list || !action) return { refused: `binder field LIST add NOM [TYPE] | binder field LIST remove NOM  (TYPE: ${TYPES.join(', ')})` };
            if (action === 'add') {
                if (!more.length) return { refused: `binder field LIST add NOM [TYPE]  (TYPE: ${TYPES.join(', ')}, text by default)` };
                const last = more[more.length - 1];
                const type = TYPES.includes(last) ? last : 'text';
                const name = (TYPES.includes(last) ? more.slice(0, -1) : more).join(' ');
                return name ? ['field', { list, add: { name, type } }] : { refused: 'binder field LIST add NOM [TYPE]' };
            }
            if (action === 'remove') return more.length ? ['field', { list, remove: more.join(' ') }] : { refused: 'binder field LIST remove NOM' };
            return { refused: 'binder field LIST add NOM [TYPE] | binder field LIST remove NOM' };
        }
        case 'view': return plain.length === 2 ? ['edit-list', { list: plain[0], view: plain[1] }] : { refused: 'binder view LIST VIEW  (list, columns, cards, matrix, tree)' };
        case 'link': {
            const [list, a, kind, ...b] = plain;
            return list && a && kind && b.length ? ['link', { list, from: a, kind, to: b.join(' '), detail: flags.detail, since: flags.from, until: flags.to, label: flags.label, back: flags.back }] : { refused: `binder link LIST A KIND B  (A is B's KIND: parent, child, partner, sibling, other --label L). ${usage('link')}` };
        }
        case 'unlink': return plain.length === 3 ? ['unlink', { list: plain[0], from: plain[1], to: plain[2] }] : { refused: 'binder unlink LIST A B' };
        case 'date': {
            const [list, card, day, ...label] = plain;
            if (!list || !card || !day) return { refused: 'binder date LIST A DAY "label"  |  binder date LIST A DAY --remove' };
            if (!flags.remove && !label.length) return { refused: 'say what the date is: binder date LIST A DAY "Baptism"' };
            return ['date', { list, card, day, label: label.join(' '), remove: !!flags.remove }];
        }
        case 'serve': return ['serve', { argv: rest }];
        default: return { refused: 'not understood' };
    }
}

/* Runs one command line. Resolves with { code, out, err }: nothing is printed here. `digest`: say what binder
   can do after a plain "binder" (the command does, once a session: firstOfSession). */
export async function run(argv, { env = process.env, cwd = process.cwd(), wait, digest = () => false } = {}) {
    const args = [...argv];
    let dir;
    const end = () => (args.indexOf('--') < 0 ? args.length : args.indexOf('--'));
    const at = args.indexOf('--dir');
    if (at >= 0 && at < end()) { dir = args[at + 1]; if (!dir) return { code: 64, out: '', err: '--dir needs a folder.\n' }; args.splice(at, 2); }
    /* HELP NEVER ACTS: --help or -h anywhere before --, "binder help", "binder help VERB". */
    const [first] = args;
    if (first === '--help' || first === '-h' || first === 'help') {
        const of = first === 'help' ? verbOf(args[1] ?? '') : null;
        return { code: 0, out: of ? helpOf(args[1]) : `${HELP}\n`, err: '' };
    }
    if (first === '--version') return { code: 0, out: `${VERSION}\n`, err: '' };
    const before = args.slice(0, end());
    if (before.includes('--help') || before.includes('-h')) {
        const of = first === undefined || OPTION.test(first) ? 'lists' : first;
        return verbOf(of) ? { code: 0, out: helpOf(of), err: '' } : { code: 64, out: '', err: `Unknown: ${of}. Run "binder --help".\n` };
    }
    const what = read(args);
    if (what.refused) return { code: 64, out: '', err: `${what.refused}\n` };
    if (what[0] === 'serve') return { code: 64, out: '', err: 'binder serve runs as a command of its own.\n' };
    const folder = findFolder({ dir, env, from: cwd });
    if (!folder) return { code: 2, out: '', err: `No ${FOLDER} folder here or above. Run it from your work folder, or give --dir FOLDER.\n` };
    const r = await askOp(folder, what[0], what[1], wait ? { wait } : {});
    if (r.ok) return { code: 0, out: `${r.text}\n${what[0] === 'lists' && digest(folder) ? `\n${DIGEST}\n` : ''}`, err: '' };
    return { code: r.nokeeper ? 3 : 1, out: '', err: `Not done: ${r.text}\n` };
}

const main = (() => { try { return realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (main) {
    const argv = process.argv.slice(2);
    /* binder serve: its options checked as any verb's (an unknown one refused), its help never serves. */
    const what = argv[0] === 'serve' && !argv.includes('--help') && !argv.includes('-h') ? read(argv) : null;
    if (what?.refused) { process.stderr.write(`${what.refused}\n`); process.exitCode = 64; }
    else if (what) {
        const { serveBinder } = await import('../host/binder-serve.mjs');
        await serveBinder(argv.slice(1).flatMap((w) => (/^--[a-z-]+=/.test(w) ? [w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)] : [w])));
    } else {
        const r = await run(argv, { digest: firstOfSession });
        if (r.out) process.stdout.write(r.out);
        if (r.err) process.stderr.write(r.err);
        process.exitCode = r.code;
    }
}
