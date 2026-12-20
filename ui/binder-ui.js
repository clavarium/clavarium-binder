/* BINDER'S SCREEN: the lists, their records, a record whole. Binder draws it;
 * the page that holds it (an application, or `binder serve`) gives it a place,
 * its words, and one function to reach the keeper.
 *
 *   const b = mount(element, {
 *       call: (op, args) => Promise<{ ok, text, data }>,   the keeper, as this person
 *       words,                       the dictionary (ui/texts/en.json): what a person reads
 *       lang,                        the language new lists are made in
 *       people: () => [{ id, name, kind }],   who may own a record, or be given a list
 *       picture: (value) => url|null,          a photo field's value, as a picture to show
 *       openAttached: (a) => void,             a thing attached opened by the page (a message, a file...)
 *       place: { list, card },                 where it opens (an address kept by the page, after a reload)
 *       onPlace: (place) => void,              where it is now, each time a person goes elsewhere in it
 *       onBack: (place) => boolean,            its "‹" pressed: true when the page takes it (its own Back), else it goes up itself
 *   });
 *   b.refresh();   something changed: read again
 *   b.open(id, { from });   a record shown whole, in its list (resolves false when it is not in a list shown);
 *                           `from`: what its "‹" names (where the person came from, on the page)
 *   b.go(place);   shown there, said to no one (the page's Back): { list, card } (no card: the list)
 *   b.back();      one level up (a card, a binder's settings: its list); false when at the top
 *   b.place;       { list, card, page: 'list' | 'card' | 'settings', from }
 *   b.destroy();
 *
 * Built element by element: nothing a record holds is ever read as HTML.
 */

export const KEYS = Object.freeze(['centred-on', 'parents-of', 'children-of', 'more-people', 'unlinked', 'date-hint', 'relations', 'layout-family', 'layout-circle', 'zoom-in', 'zoom-out', 'zoom-fit', 'centre-on', 'tree-list', 'with', 'legend-step', 'legend-ended', 'legend-again', 'legend-sibling', 'legend-married', 'legend-civil', 'legend-lines', 'friends-group', 'me-tag', 'is-me', 'not-me', 'me-private', 'tree-style', 'style-compact', 'style-detailed', 'style-try', 'style-no', 'compact-offer', 'not-placed', 'not-placed-hint', 'tree-empty', 'show-links', 'partner', 'parents', 'children', 'siblings', 'family', 'linked-people', 'none-yet', 'unlink', 'kind', 'since', 'search-person', 'choose-person', 'link-label', 'lbl-friend', 'lbl-godparent', 'lbl-colleague', 'lbl-neighbour', 'lbl-guardian', 'lbl-godchild', 'lbl-ward', 'd-biological', 'd-adoptive', 'd-step', 'd-married', 'd-civil', 'd-partner', 'key-dates', 'date', 'date-what', 'remove', 'born', 'died', 'wedding', 'union', 'union-end', 'about', 'before', 'after', 'about-short', 'before-short', 'after-short',
    'lists', 'binder', 'new-list', 'new-item', 'no-lists', 'template', 'create', 'cancel', 'title', 'list', 'columns', 'cards', 'back',
    'state', 'owners', 'due', 'notes', 'add-note', 'discuss', 'comment', 'suggested', 'archive-it', 'done-archive', 'drop-archive', 'attached', 'attach', 'history', 'archive', 'restore', 'delete', 'delete-sure', 'approved', 'settings',
    'states', 'fields', 'access', 'read', 'write', 'none', 'save', 'empty', 'archived', 'show-archived', 'gate', 'done', 'add-state', 'add-field',
    'kind-message', 'kind-file', 'kind-asset', 'kind-branch', 'kind-commit', 'kind-link', 'kind-record', 'kind-mail', 'kind-event', 'what', 'name', 'type', 'saved', 'edited', 'by', 'mine', 'all',
    'delete-list', 'delete-list-sure', 'archive-list', 'no-records', 'none-archived', 'none-mine', 'search', 'description', 'edit', 'more', 'approve', 'add', 'ok',
    'add-what', 'owner', 'attachment', 'tools', 'cover', 'agent-lists', 'agent-columns', 'agent-fields', 'remind-before', 'no-remind', 'days',
    'op-add', 'op-edit', 'op-move', 'op-note', 'op-edit-note', 'op-remove-note', 'op-attach', 'op-detach', 'op-archive', 'op-restore', 'op-delete',
    'matrix', 'to-place', 'q-do', 'q-plan', 'q-delegate', 'q-later', 'legend-size', 'legend-colour', 'recurrent', 'retype', 'retype-hint', 'retype-apply', 'no-repeat', 'repeat-free', 'open-card', 'fullscreen', 'fullscreen-exit',
    'legend-me', 'legend-none', 'delegability', 'shortcuts', 'mx-all', 'mx-mine', 'mx-deleg', 'all-hidden', 'urgency', 'urgency-hand', 'urgency-auto', 'urgency-from', 'auto', 'mx-move', 'mx-moved', 'mx-moved-hand', 'undo', 'my-share', 'nobody-yet', 'delegable-to', 'late', 'due-soon', 'to-handle', 'pick-point', 'lvl-low', 'lvl-mid', 'lvl-high', 'q-do-why', 'q-plan-why', 'q-delegate-why', 'q-later-why', 'start', 'soon', 'mail-old', 'mail-ref-hint',
    'binders-in-all', 'binders-n', 'binders-all', 'binders-recent', 'binders-find', 'binders-none', 'close', 'cards-n', 'cards-1', 'binders-found', 'binders-found-1']);
const KINDS = ['message', 'file', 'asset', 'branch', 'commit', 'link', 'record', 'mail', 'event'];
const ICON = { message: '💬', file: '📄', asset: '🗄', branch: '⑂', commit: '◉', link: '🔗', record: '▣', mail: '📧', event: '📅' };
const TYPES = ['text', 'number', 'date', 'link', 'photo'];
/* A view's sign beside its word: one line of views on a phone (19-12). */
const VIEW_ICON = { list: '☰', columns: '▥', cards: '▦', matrix: '⊞', tree: '⚭' };
const DESCRIPTION_MAX = 4000;

/* WHAT A CARD SHOWS: what is set, and nothing about what is empty. These rules
 * know no template: only a list's states and fields, and a record's values. */

/* A file that is a picture, by its name: what a screen may put forward. */
/* A mail attached by its reference (mail:TARGET/MESSAGE-ID) or as a file (.eml); anything else is an old bare id. */
export const isMailRef = (ref) => /^mail:[^/\s?#]{1,100}\/[^?\s#]{1,1000}(\?[^\s#]*)?$/.test(String(ref ?? '')) || /\.eml$/i.test(String(ref ?? ''));
export const isPicture = (ref) => /\.(jpe?g|png|webp|gif)$/i.test(String(ref ?? '').split(/[?#]/)[0]);

/* A card's pictures: its photo fields set ("field:ID"), then its files attached
 * that are pictures (their id): [{ key, value }]. */
export function pictures(l, r) {
    const out = [];
    for (const f of l.fields ?? []) if (f.type === 'photo' && r.fields?.[f.id]) out.push({ key: `field:${f.id}`, value: r.fields[f.id] });
    for (const a of r.attached ?? []) if (a.kind === 'file' && isPicture(a.ref)) out.push({ key: a.id, value: a.ref });
    return out;
}
/* The one put forward: the cover a person or an agent chose; else a photo field
 * set (a picture put there on purpose); else the only picture attached; else none. */
export function coverOf(l, r) {
    const all = pictures(l, r);
    const attached = all.filter((p) => !p.key.startsWith('field:'));
    return all.find((p) => p.key === r.cover) ?? all.find((p) => p.key.startsWith('field:')) ?? (attached.length === 1 ? attached[0] : null);
}
/* It, as a picture to show, through the page's `picture` hook; else none. */
export function imageOf(l, r, picture = () => null) {
    const c = coverOf(l, r);
    return c ? picture(c.value) ?? null : null;
}

/* The fields set, as one short line: [{ id, text }]. A date or a number says its
 * field's name ("Naissance : 12 avril 1931": alone, a date or "3" says not what
 * it is); a text or a link says itself. Photos are shown, not said. Empty fields
 * are not there. */
export function facts(l, r, lang = 'en') {
    const out = [];
    const named = (name, text) => `${name}${String(lang).startsWith('fr') ? '\u202f: ' : ': '}${text}`;
    for (const f of l.fields ?? []) {
        const v = r.fields?.[f.id];
        if (v === undefined || v === null || v === '' || f.type === 'photo' || f.type === 'relation' || f.type === 'dates' || typeof v === 'object') continue;
        let text = String(v);
        if (f.type === 'date') {
            /* A whole day said in words; a year, a month or an approximate day as given, never a day made up (18-12). */
            const m = /^(?:(about|before|after) )?(.*)$/.exec(text);
            let d = m[2];
            if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { const t = Date.parse(`${d}T00:00:00`); if (Number.isFinite(t)) { try { d = new Date(t).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }); } catch { /* as typed */ } } }
            const near = String(lang).startsWith('fr') ? { about: 'vers', before: 'avant', after: 'après' } : { about: 'about', before: 'before', after: 'after' };
            text = named(f.name, m[1] ? `${near[m[1]]} ${d}` : d);
        } else if (f.type === 'number') {
            try { text = named(f.name, Number(v).toLocaleString(lang)); } catch { text = named(f.name, text); }
        } else if (f.type === 'link') {
            try { text = new URL(text).host.replace(/^www\./, ''); } catch { /* as typed */ }
        }
        out.push({ id: f.id, text });
    }
    return out;
}

/* Whether a card's state says anything. It says nothing when the card is in the
 * first state and that is the list's only state not done, with no gate: then
 * "open" is what every card is until it is done. Any other state is said. */
/* A clone dragged in the page (out of .binder): the binder's colours set on it, light or dark as the binder is. */
const THEMED = ['--binder-bg', '--binder-text', '--binder-dim', '--binder-line', '--binder-panel', '--binder-action', '--binder-radius'];
function themed(clone, from) {
    try { const cs = getComputedStyle(from); for (const v of THEMED) { const x = cs.getPropertyValue(v); if (x) clone.style.setProperty(v, x.trim()); } } catch { /* the defaults */ }
}
/* THE BINDERS TO CHOOSE FROM (19-12, the owner: 5, 10, 20 of them on a phone): the sheet the title or « All ▾ » opens.
   From 8 binders, a search and the three last opened (known ones only); then every binder, A to Z; a search keeps
   the names that have it, accents and case aside, and hides the recent part. */
const folded = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function binderChoices(lists, { recent = [], query = '', lang = 'en' } = {}) {
    const many = lists.length >= 8; const q = folded(query);
    const byId = new Map(lists.map((l) => [l.id, l]));
    const all = lists.filter((l) => !q || folded(l.title).includes(q)).sort((a, b) => String(a.title).localeCompare(String(b.title), lang, { sensitivity: 'base' }));
    return { search: many, recent: many && !q ? [...new Set(recent)].map((id) => byId.get(id)).filter(Boolean).slice(0, 3) : [], all };
}
/* A state's name as the binder view shows it, in the page's language (a list made in English says "Proposed";
   a French page says « Proposé »): for a host showing states outside the binder (a side panel). */
export const stateLabel = (st, words = {}) => (st ? words[`state:${st.name}`] ?? st.name : '');

export function stateShown(l, r) {
    const open = l.states.filter((s) => !s.done);
    if (open.length !== 1 || l.states.some((s) => s.gate)) return true;
    return r.state !== l.states[0]?.id;
}

/* THE MATRIX reads four number fields by their id: urgency (x) and importance
 * (y) place a card, effort (charge) sizes it, delegability tints it. A list
 * offers the matrix only once it carries the two axes. */
export const MATRIX_AXES = { x: 'urgence', y: 'importance', size: 'charge', tint: 'delegabilite' };
export const canMatrix = (l) => ['urgence', 'importance'].every((id) => (l.fields ?? []).some((f) => f.id === id && f.type === 'number'));
/* A field's value as a 0..100 score, or null when it is not a number. */
export function score(r, id) {
    const v = r.fields?.[id];
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
}
/* ITS URGENCY AS A MATRIX READS IT (#168): automatic -- 0 on its start date (urgencyFrom),
   100 at its due date, rising as the days pass, recomputed at each look -- when it has both;
   else the one set by hand. */
const when0 = (s) => Date.parse(String(s).replace(' ', 'T'));
/* ITS COURSE (#267): urgency and importance at a few dates; between two, as the CSS easing named goes.
   Before the first, the first; after the last, the last. (The same as the server's courseAt.) */
export const EASES = Object.freeze(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'steps']);
const EASE_OF = { linear: (t) => t, 'ease-in': (t) => t * t, 'ease-out': (t) => 1 - (1 - t) ** 2, 'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2), steps: (t) => (t < 1 ? 0 : 1) };
/* A point's day: its own, or tied to the card's due date (due, due-7, due+3), following it. (As the server's.) */
const TIED = /^due([+-]\d{1,3})?$/;
export function courseDay(at, due) {
    const m = TIED.exec(String(at ?? ''));
    if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(String(at ?? '')) ? at : null;
    const d = String(due ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    return new Date(Date.parse(`${d}T12:00:00Z`) + Number(m[1] ?? 0) * 86_400_000).toISOString().slice(0, 10);
}
export const courseDays = (course, due) => (Array.isArray(course) ? course : []).map((p) => ({ ...p, day: courseDay(p.at, due) })).filter((p) => p.day).sort((a, b) => a.day.localeCompare(b.day));
export function courseAt(course, now = Date.now(), due = null) {
    const p = courseDays(course, due);
    if (p.length < 2) return null;
    const day = (s) => Date.parse(`${s}T00:00:00`);
    if (now <= day(p[0].day)) return { u: p[0].u, i: p[0].i };
    if (now >= day(p.at(-1).day)) return { u: p.at(-1).u, i: p.at(-1).i };
    for (let k = 0; k < p.length - 1; k++) {
        const a = p[k], b = p[k + 1];
        if (now <= day(b.day)) { const span = day(b.day) - day(a.day); const f = span > 0 ? (EASE_OF[a.ease] ?? EASE_OF.linear)((now - day(a.day)) / span) : 1; return { u: Math.round(a.u + (b.u - a.u) * f), i: Math.round(a.i + (b.i - a.i) * f) }; }
    }
    return null;
}
/* ITS START (02-11): before that day, a matrix does not show it (a card for later). */
export const notYet = (r, now = Date.now()) => Boolean(r?.start) && Date.parse(`${String(r.start).slice(0, 10)}T00:00:00`) > now;
export function importanceOf(r, now = Date.now()) { const c = courseAt(r?.course, now, r?.due); return c ? c.i : score(r, MATRIX_AXES.y); }
export function urgencyOf(r, now = Date.now()) {
    { const c = courseAt(r?.course, now, r?.due); if (c) return c.u; }
    if (r?.urgencyFrom && r?.due) {
        const from = when0(r.urgencyFrom); const to = when0(r.due);
        if (Number.isFinite(from) && Number.isFinite(to)) {
            if (now >= to) return 100;
            if (to <= from || now <= from) return 0;
            return Math.round(((now - from) / (to - from)) * 100);
        }
    }
    return score(r, MATRIX_AXES.x);
}
export const urgencyAuto = (r) => Boolean((r?.urgencyFrom && r?.due) || courseAt(r?.course, Date.now(), r?.due));
/* ITS PATH ON THE MATRIX (#167): the places a card stood, oldest first, rebuilt from its
   history (each change of its scores is kept there, with the first ones), ending where it
   stands now. A place is kept only once both axes are known, and only when it moved. */
export function trailOf(history, r) {
    const { x: X, y: Y } = MATRIX_AXES;
    const pts = []; let px = null; let py = null;
    const push = (x, y) => { const last = pts.at(-1); if (x !== null && y !== null && (!last || last.x !== x || last.y !== y)) pts.push({ x, y }); };
    for (const e of history ?? []) {
        const f = e?.change?.fields;
        if (!f || typeof f !== 'object') continue;
        if (Object.hasOwn(f, X)) px = f[X] === null ? null : score({ fields: f }, X);
        if (Object.hasOwn(f, Y)) py = f[Y] === null ? null : score({ fields: f }, Y);
        push(px, py);
    }
    push(urgencyOf(r), importanceOf(r));
    return pts;
}
/* THE NAMES ON THE MATRIX, PLACED (point-feature labelling, as on a map): the points never
   move; each name tries places around its own point -- its side, the other, the diagonals,
   above, below -- then the same a little further out, where a hairline leads back to it. The
   first place inside the square that touches no point, no name already placed, no word of
   the square and whose line crosses none of them is kept; the bigger points choose first.
   A name with no room anywhere tries again narrower (its narrow size, on more lines).
   In pixels, y downwards: dots [{ x, y, r, w, h, left, narrow: { w, h } }] (centre, radius, its
   name's size, whether it would rather sit on the left), area { w, h }, walls [{ left, top, right, bottom }].
   Each answer: { x, y } (the name's top-left corner), lead (a line to draw), narrow, or null (no room). */
/* POINTS ON TOP OF EACH OTHER (02-11): points closer than they are wide are fanned out on a small circle
   around where they sit together, so each can be seen and taken; their true place is marked. Groups by
   chains of near points. -> [{ dx, dy }] per point (0, 0 for a point alone), and the groups' centres. */
export function spreadOf(points, { gap = 3 } = {}) {
    const n = points.length; const group = points.map((_, i) => i);
    const root = (i) => { while (group[i] !== i) { group[i] = group[group[i]]; i = group[i]; } return i; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = points[i]; const b = points[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) group[root(i)] = root(j);
    }
    const out = points.map(() => ({ dx: 0, dy: 0 })); const centres = [];
    const members = new Map();
    for (let i = 0; i < n; i++) { const k = root(i); if (!members.has(k)) members.set(k, []); members.get(k).push(i); }
    for (const list of members.values()) {
        if (list.length < 2) continue;
        const cx = list.reduce((t, i) => t + points[i].x, 0) / list.length; const cy = list.reduce((t, i) => t + points[i].y, 0) / list.length;
        const big = Math.max(...list.map((i) => points[i].r));
        /* On a circle wide enough that neighbours do not touch: chord between two of them >= 2 big + gap. */
        const radius = list.length === 2 ? big + gap / 2 : (2 * big + gap) / (2 * Math.sin(Math.PI / list.length));
        /* In a steady order (left to right, then top to bottom), from the top, clockwise. */
        const order = [...list].sort((a, b) => points[a].x - points[b].x || points[a].y - points[b].y);
        order.forEach((i, k) => {
            const angle = list.length === 2 ? (k ? 0 : Math.PI) : -Math.PI / 2 + (2 * Math.PI * k) / list.length;
            out[i] = { dx: cx + radius * Math.cos(angle) - points[i].x, dy: cy + radius * Math.sin(angle) - points[i].y };
        });
        centres.push({ x: cx, y: cy, count: list.length });
    }
    return { offsets: out, centres };
}

export function placeNames(dots, area, walls = [], { pad = 2, step = 12, rings = 6 } = {}) {
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const grow = (r, p) => ({ left: r.left - p, top: r.top - p, right: r.right + p, bottom: r.bottom + p });
    const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h });
    /* A segment against a box (Liang-Barsky): does the line pass through it? */
    const cross = (x1, y1, x2, y2, b) => {
        let t0 = 0; let t1 = 1; const dx = x2 - x1; const dy = y2 - y1;
        for (const [p, q] of [[-dx, x1 - b.left], [dx, b.right - x1], [-dy, y1 - b.top], [dy, b.bottom - y1]]) {
            if (p === 0) { if (q < 0) return false; continue; }
            const t = q / p;
            if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
        }
        return true;
    };
    /* Two lines that cross (not merely touch at an end). */
    const meet = (x1, y1, x2, y2, [x3, y3, x4, y4]) => {
        const d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
        if (d === 0) return false;
        const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d; const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
        return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
    };
    const near = (r, px, py) => ({ x: Math.max(r.left, Math.min(px, r.right)), y: Math.max(r.top, Math.min(py, r.bottom)) });
    const points = dots.map((d) => grow(rect(d.x - d.r, d.y - d.r, 2 * d.r, 2 * d.r), pad));
    /* One greedy pass in a given order; the passes in several orders are compared, and the one
       that leaves the fewest names out, then has them nearest their points, is kept. */
    const run = (order) => {
        const taken = [...walls]; const out = dots.map(() => null); const lines = []; let missing = 0; let total = 0;
        for (const i of order) {
            const d = dots[i]; let best = null;
            const sides = d.left ? ['W', 'E'] : ['E', 'W'];
            const diag = d.left ? ['NW', 'SW', 'NE', 'SE'] : ['NE', 'SE', 'NW', 'SW'];
            for (const narrow of [false, true]) {
                if (narrow && !d.narrow) continue;
                const { w, h } = narrow ? d.narrow : d;
                for (let k = 0; k < rings; k++) {
                    const g = d.r + 5 + k * step; const c = g * 0.72; const lift = h / 2 + 1;
                    /* Beside it (centred, then slid up or down), on the diagonals, then above and below
                       (centred, then flush with the point on either side). */
                    const at = { E: [d.x + g, d.y - h / 2], E1: [d.x + g, d.y - h / 2 - lift], E2: [d.x + g, d.y - h / 2 + lift],
                        W: [d.x - g - w, d.y - h / 2], W1: [d.x - g - w, d.y - h / 2 - lift], W2: [d.x - g - w, d.y - h / 2 + lift],
                        NE: [d.x + c, d.y - c - h], SE: [d.x + c, d.y + c], NW: [d.x - c - w, d.y - c - h], SW: [d.x - c - w, d.y + c],
                        N: [d.x - w / 2, d.y - g - h], N1: [d.x - d.r, d.y - g - h], N2: [d.x + d.r - w, d.y - g - h],
                        S: [d.x - w / 2, d.y + g], S1: [d.x - d.r, d.y + g], S2: [d.x + d.r - w, d.y + g] };
                    const tries = [...sides.flatMap((x) => [x, `${x}1`, `${x}2`]), ...diag, 'N', 'S', 'N1', 'S1', 'N2', 'S2'];
                    tries.forEach((s, n) => {
                        const [x, y] = at[s]; const r = rect(x, y, w, h);
                        if (r.left < pad || r.top < pad || r.right > area.w - pad || r.bottom > area.h - pad) return;
                        const box = grow(r, pad);
                        if (points.some((p) => hit(box, p)) || taken.some((t) => hit(box, t))) return;
                        /* Nearer is better; narrower, or a line crossing another, costs; a line through a point or a name is never drawn. */
                        /* A name nearer another point than its own reads as that one's: never there. */
                        const gap = (j) => { const q = near(r, dots[j].x, dots[j].y); return Math.hypot(q.x - dots[j].x, q.y - dots[j].y) - dots[j].r; };
                        const own = gap(i);
                        if (dots.some((_, j) => j !== i && gap(j) < own - 2)) return;
                        let cost = k * 12 + n * 0.4 + (narrow ? 10 : 0);
                        if (k > 0) {
                            const e = near(r, d.x, d.y);
                            if (points.some((p, j) => j !== i && cross(d.x, d.y, e.x, e.y, p))) return;
                            if (taken.some((t) => cross(d.x, d.y, e.x, e.y, t))) return;
                            if (lines.some((l) => meet(d.x, d.y, e.x, e.y, l))) cost += 90;
                            cost += Math.hypot(e.x - d.x, e.y - d.y) * 0.3;
                        }
                        if (!best || cost < best.cost) best = { cost, box, x, y, lead: k > 0, narrow, line: k > 0 ? [d.x, d.y, near(r, d.x, d.y)] : null };
                    });
                }
            }
            if (best) { taken.push(best.box); total += best.cost; if (best.line) { const [x0, y0, e] = best.line; lines.push([x0, y0, e.x, e.y]); } out[i] = { x: best.x, y: best.y, lead: best.lead, narrow: best.narrow }; } else missing++;
        }
        return { out, score: missing * 1000 + total };
    };
    const ids = dots.map((_, i) => i);
    const crowd = dots.map((d) => dots.filter((e) => Math.hypot(e.x - d.x, e.y - d.y) < 70).length);
    const orders = [(a, b) => dots[b].r - dots[a].r, (a, b) => crowd[b] - crowd[a] || dots[b].r - dots[a].r, (a, b) => dots[a].x - dots[b].x,
        (a, b) => dots[b].x - dots[a].x, (a, b) => dots[a].y - dots[b].y, (a, b) => dots[b].y - dots[a].y, (a, b) => crowd[a] - crowd[b]];
    /* And a few shuffles, from a fixed seed so the same cards always land the same way. */
    let seed = 7;
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const shuffles = Array.from({ length: 80 }, () => { const o = [...ids]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; });
    let best = null;
    for (const order of [...orders.map((by) => [...ids].sort(by)), ...shuffles]) { const r = run(order); if (!best || r.score < best.score) best = r; if (best.score === 0) break; }
    return best.out;
}
/* Changed in the last three days: a card wears a quiet halo, "something new". */
/* PAST ITS DUE (#181): a due day is over at its end; a due time, at that time. A card done is never late. */
const dueEnd = (r) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(r?.due ?? ''));
    if (!m) return null;
    return { end: m[4] ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : new Date(+m[1], +m[2] - 1, +m[3] + 1).getTime(), start: new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)).getTime() };
};
export function lateOf(r, doneState = null, now = Date.now()) {
    if (!r?.due || r.archived || (doneState && r.state === doneState)) return false;
    const d = dueEnd(r); return d !== null && now >= d.end;
}
/* CALLING (#181): from its reminder (so many days before its due) -- or, with none, from its due --
   a card calls; past its due it is late as well. */
export function callingOf(r, doneState = null, now = Date.now()) {
    if (!r?.due || r.archived || (doneState && r.state === doneState)) return false;
    const d = dueEnd(r); if (d === null) return false;
    const before = Number(r.remindBefore) > 0 ? Number(r.remindBefore) * 864e5 : 0;
    return now >= (before ? d.start - before : d.start);
}
const fresh = (r) => { const t = Date.parse(r.changed ?? ''); return Number.isFinite(t) && Date.now() - t < 3 * 864e5; };

/* A DESCRIPTION, READ: a few lines of Markdown-ish text, as blocks a screen can
 * draw element by element. Paragraphs (a blank line between), lists ("- " or
 * "* "), a list item that starts with [ ] or [x] (a box, ticked or not), **bold**,
 * links ([text](https://...) or a bare http(s) address).
 * Nothing else is understood: whatever else it holds stays text.
 *   [{ type: 'p', lines: [parts] }, { type: 'list', items: [parts], checks: [null | { on, line }] }]
 *   parts: [{ text }, { bold }, { link, text }]
 */
const INLINE = /\*\*([^*\n]+?)\*\*|\[([^\]\n]{1,300})\]\((https?:\/\/[^\s()<>]+)\)|(https?:\/\/[^\s<>"]+)/gi;
export function inline(text) {
    const out = [];
    let at = 0;
    for (const m of String(text ?? '').matchAll(INLINE)) {
        if (m.index > at) out.push({ text: text.slice(at, m.index) });
        if (m[1] !== undefined) out.push({ bold: m[1] });
        else if (m[2] !== undefined) out.push({ link: m[3], text: m[2] });
        else {
            const tail = /[.,;:!?)\]'»]+$/.exec(m[4])?.[0] ?? '';
            const url = m[4].slice(0, m[4].length - tail.length);
            out.push({ link: url, text: url });
            if (tail) out.push({ text: tail });
        }
        at = m.index + m[0].length;
    }
    if (at < String(text ?? '').length) out.push({ text: text.slice(at) });
    return out;
}
export function blocks(text) {
    const out = [];
    let para = null; let list = null;
    for (const [at, raw] of String(text ?? '').replace(/\r/g, '').split('\n').entries()) {
        const line = raw.trim();
        const item = /^[-*]\s+(.*)$/.exec(line);
        if (!line) { para = null; list = null; } else if (item) {
            para = null;
            if (!list) out.push(list = { type: 'list', items: [], checks: [] });
            const box = /^\[([ xX])\]\s+(.*)$/.exec(item[1]);
            list.items.push(inline(box ? box[2] : item[1]));
            list.checks.push(box ? { on: box[1] !== ' ', line: at } : null);
        } else {
            list = null;
            if (!para) out.push(para = { type: 'p', lines: [] });
            para.lines.push(inline(line));
        }
    }
    return out;
}
/* Its first line, as plain text: what a list shows under a title. */
export const firstLine = (text) => String(text ?? '').split('\n').map((l) => l.replace(/^\s*[-*]\s+/, '').replace(/\*\*/g, '').trim()).find(Boolean) ?? '';

function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'text') el.textContent = v;
        else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
}

/* A description's box ticked or unticked: the same text, that one line changed. */
export function toggled(text, line) {
    const lines = String(text ?? '').replace(/\r/g, '').split('\n');
    lines[line] = lines[line].replace(/^(\s*[-*]\s+)\[([ xX])\]/, (_, lead, mark) => `${lead}[${mark === ' ' ? 'x' : ' '}]`);
    return lines.join('\n');
}
/* A description drawn: text nodes, <strong>, and <a> whose address starts with http(s)://.
   `tick(text)`: given, its boxes can be ticked (the whole new text, to save); else they are only shown. */
export function rich(text, tick = null) {
    const parts = (ps) => ps.map((x) => (x.bold !== undefined ? h('strong', {}, x.bold)
        : x.link && /^https?:\/\//i.test(x.link) ? h('a', { href: x.link, target: '_blank', rel: 'noopener noreferrer' }, x.text) : x.text ?? ''));
    const item = (it, check) => {
        if (!check) return h('li', {}, parts(it));
        const box = h('input', { type: 'checkbox', class: 'binder-check-item', ...(check.on ? { checked: true } : {}), ...(tick ? {} : { disabled: true }),
            onchange: () => tick?.(toggled(text, check.line)) });
        return h('li', { class: 'binder-task', 'data-done': check.on ? 'true' : null }, h('label', {}, box, h('span', {}, parts(it))));
    };
    return h('div', { class: 'binder-rich' }, blocks(text).map((b) => (b.type === 'list'
        ? h('ul', b.checks.some(Boolean) ? { class: 'binder-tasks' } : {}, b.items.map((it, i) => item(it, b.checks[i])))
        : h('p', {}, b.lines.flatMap((l, i) => (i ? [h('br'), ...parts(l)] : parts(l)))))));
}


/* RELATIONS (18-12): the links between the cards of one list -- parents, partners, free links with a
 * label (friend, godparent) -- read from relation fields, by card number. Two layouts draw them:
 * "family", the generational tree (ancestors up, a couple side by side joined by a line, children
 * hanging from it), and "circle", one person in the middle with their links around. */
export const TREE = Object.freeze({ CW: 156, CH: 84, CG: 46, UG: 26, RG: 100, PAD: 24, TOP: 34 });
/* COMPACT (19-12, the owner's choice for big trees): small boxes, a name and its years, like a drawn chart. */
export const TREE_COMPACT = Object.freeze({ CW: 116, CH: 54, CG: 46, UG: 14, RG: 62, PAD: 16, TOP: 24, compact: true });
const relIds = (r, fid, has) => (Array.isArray(r?.fields?.[fid]) ? r.fields[fid].filter((e) => e && has(e.id)) : []);
/* Whether a list shows relations: a People list (18-12: the engine is generic, People alone uses it for now). */
export const canTree = (l) => l?.template === 'people';
/* Everything known of the links between `records`: by id, its parents, partners, children, other links. */
export function kinship(l, records) {
    const P = new Map(records.filter((r) => !r.archived).map((r) => [r.id, r]));
    const has = (id) => P.has(id);
    const others = (l?.fields ?? []).filter((f) => f.type === 'relation' && !['parents', 'partners', 'siblings'].includes(f.id)).map((f) => f.id);
    const k = new Map([...P.keys()].map((id) => [id, { parents: [], partners: [], children: [], links: [], sibs: [] }]));
    for (const [id, r] of P) {
        for (const e of relIds(r, 'parents', has)) { if (e.id === id || k.get(id).parents.some((x) => x.id === e.id)) continue; k.get(id).parents.push(e); k.get(e.id).children.push({ id, ...(e.detail ? { detail: e.detail } : {}) }); }
        for (const e of relIds(r, 'partners', has)) {
            if (e.id === id) continue;
            if (!k.get(id).partners.some((x) => x.id === e.id)) k.get(id).partners.push(e);
            if (!k.get(e.id).partners.some((x) => x.id === id)) k.get(e.id).partners.push({ ...e, id });
        }
        /* Brothers and sisters whose parents are not known: kept on both cards, read both ways all the same. */
        for (const e of relIds(r, 'siblings', has)) { if (e.id === id) continue;
            if (!k.get(id).sibs.includes(e.id)) k.get(id).sibs.push(e.id);
            if (!k.get(e.id).sibs.includes(id)) k.get(e.id).sibs.push(id); }
        for (const fid of others) for (const e of relIds(r, fid, has)) {
            if (e.id === id) continue;
            k.get(id).links.push({ id: e.id, label: e.back ?? e.label ?? '' });
            k.get(e.id).links.push({ id, label: e.label ?? '' });
        }
    }
    for (const [id, v] of k) v.siblings = [...new Set([...(v.parents.length ? v.parents.flatMap((p) => k.get(p.id).children.map((c) => c.id)) : []), ...v.sibs])].filter((x) => x !== id);
    return { P, k };
}
/* A year as a tree says it: 1921, c. 1850, bef. 1900 (the words given by the page); a whole date stays whole elsewhere. */
export function yearOf(v, words = {}) {
    const m = /^(?:(about|before|after) )?(\d{4})/.exec(String(v ?? ''));
    if (!m) return null;
    return m[1] ? `${words[`${m[1]}-short`] ?? m[1]} ${m[2]}` : m[2];
}
/* Birth and death, as genealogy writes them: "° 1921 – † 1998"; a death known without its birth "° ? – † 1917";
   nothing known, nothing written (19-12: a "° ?" on every card was noise). */
export function lifeOf(r, words = {}) {
    const b = yearOf(r.fields?.born, words); const d = yearOf(r.fields?.died, words);
    if (!b && !d && !r.fields?.born && !r.fields?.died) return '';
    return `° ${b ?? '?'}${d || r.fields?.died ? ` – † ${d ?? '?'}` : ''}`;
}
/* A family line's name: the birth name if given, else the last word of the name itself -- notes written in the
   title left out (after a comma, in brackets or quotes: "John Smith (mason)", "Ann « Granny »"); a name of one
   word (a first name, "Ann and Paul") gives none. */
export function familyName(r) { if (r.fields?.maiden) return String(r.fields.maiden).trim();
    /* A couple on one card ("Ann and Paul Smith"): the name after the last "and" is the one that counts. */
    const name = String(r.title).split(/[,(«"“\[]/)[0].split(/\s+(?:et|and|&)\s+/i).at(-1).trim().split(/\s+/).filter((x) => /^\p{Lu}[\p{L}'’-]+$/u.test(x) && x !== x.toUpperCase());
    return name.length >= 2 ? name.at(-1) : '';
}
/* THE FAMILY LAYOUT: a generation per row (a child one row below its parents, partners on one row),
   couples side by side, children under their parents in birth order. Positions in pixels, top left. */
const treeMemo = { key: null, value: null };
export function treeLayout(l, records, { focus = null, compact = false } = {}) {
    /* The same links, the same person in the middle: the same drawing, worked out once (the search below costs). */
    const key = JSON.stringify([focus, compact, (l?.fields ?? []).filter((f) => f.type === 'relation').map((f) => f.id),
        records.map((r) => [r.id, r.archived ? 1 : 0, r.fields?.born ?? '', r.fields?.parents ?? null, r.fields?.partners ?? null, (l?.fields ?? []).filter((f) => f.type === 'relation' && f.id !== 'parents' && f.id !== 'partners').map((f) => r.fields?.[f.id] ?? null)])]);
    if (treeMemo.key === key) return treeMemo.value;
    const value = layoutTree(l, records, focus, compact ? TREE_COMPACT : TREE);
    treeMemo.key = key; treeMemo.value = value;
    return value;
}
function layoutTree(l, records, focus, dims = TREE) {
    const { CW, CH, CG, UG, RG, PAD, TOP } = dims;
    const { P, k } = kinship(l, records);
    const linked = [...P.keys()].filter((id) => { const v = k.get(id); return v.parents.length || v.partners.length || v.children.length || v.sibs.length; });
    const unplaced = [...P.keys()].filter((id) => !linked.includes(id)).map((id) => P.get(id));
    const gen = new Map(linked.map((id) => [id, 0]));
    for (let it = 0, changed = true; changed && it < 4 * linked.length + 8; it++) {
        changed = false;
        const up = (id, g) => { if (gen.get(id) < g) { gen.set(id, g); changed = true; } };
        for (const id of linked) for (const p of k.get(id).parents) up(id, gen.get(p.id) + 1);
        for (const id of linked) for (const q of k.get(id).partners) { const g = Math.max(gen.get(id), gen.get(q.id)); up(id, g); up(q.id, g); }
        for (const id of linked) for (const q of k.get(id).sibs) { const g = Math.max(gen.get(id), gen.get(q)); up(id, g); up(q, g); }
        for (const id of linked) { const v = k.get(id); if (!v.parents.length && v.children.length) up(id, Math.min(...v.children.map((c) => gen.get(c.id))) - 1); }
    }
    const born = (id) => { const y = /(\d{4})/.exec(String(P.get(id).fields?.born ?? '')); return y ? Number(y[1]) : 1e4 + Number(id); };
    const rows = [];
    for (const id of linked) (rows[gen.get(id)] ??= []).push(id);
    /* DESCENDANTS UNDER THEIR PARENTS: a unit is a person and the partners beside them (the one with most partners
       in the middle); its children's blocks side by side under it, in birth order, the unit centred over them.
       Blocks never share a column: no two cards meet, no line crosses another family's (a couple of two families
       already in the tree stands under one of them, the other's line reaching it). */
    const unitOf = new Map(); const cx = new Map();
    const unitW = (u) => u.ids.length * CW + (u.ids.length - 1) * CG;
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    const moves = (a) => (a.length <= 5 ? perms(a) : a.flatMap((x, i) => a.map((_, j) => { if (i === j) return null; const b = a.filter((y) => y !== x); b.splice(j, 0, x); return b; })).filter(Boolean));
    let budget = Math.max(3000, Math.floor(2000000 / Math.max(1, linked.length)));
    /* One part of the tree, `S`, laid out on its own: `line`, the people whose lines weigh most; `pull`, people
       wanted at the right ('r') or left ('l') edge (where the next part meets them); `lead`, a unit's order fixed. */
    const arrange = (S, { line = new Set(), pull = null, lead = null } = {}) => {
        const placed = new Set();
        const par = (id) => k.get(id).parents.filter((p) => S.has(p.id));
        const kidsOf = (ids) => [...new Set(ids.flatMap((x) => k.get(x).children.map((c) => c.id)))].filter((c) => S.has(c));
        const build = (id) => {
            placed.add(id);
            let ids; let hub = id;
            if (lead && lead.includes(id)) { ids = lead.filter((x) => S.has(x) && !placed.has(x) || x === id); }
            else {
                /* A person married twice stands between their two partners: the unit is built from the one with most. */
                const free = (x) => k.get(x).partners.map((q) => q.id).filter((q) => S.has(q) && (q === id || !placed.has(q)) && gen.get(q) === gen.get(x));
                hub = [id, ...free(id).filter((q) => q !== id)].sort((a, b) => free(b).length - free(a).length)[0];
                const mates = [...new Set([...(hub === id ? [] : [id]), ...free(hub).filter((q) => q !== id)])].filter((q) => q !== hub);
                for (const q of mates) placed.add(q); placed.add(hub);
                const left = []; const right = [];
                mates.forEach((q, i) => (i % 2 ? left : right).push(q));
                ids = [...left.reverse(), hub, ...right];
            }
            for (const x of ids) placed.add(x);
            const u = { ids, kids: [], of: id };
            for (const x of ids) unitOf.set(x, u);
            const side = (c) => { const ps = k.get(c).parents.map((p) => p.id); const i = ids.findIndex((x) => x !== hub && ps.includes(x)); return i < 0 ? ids.indexOf(hub) : i; };
            for (const c of kidsOf(ids).sort((a, b) => side(a) - side(b) || born(a) - born(b))) if (!placed.has(c)) u.kids.push(build(c));
            return u;
        };
        const order = [...S].sort((a, b) => gen.get(a) - gen.get(b) || born(a) - born(b));
        const roots = [];
        if (lead) roots.push(build(lead.find((x) => S.has(x))));
        for (const id of order) if (!placed.has(id) && !par(id).length && !k.get(id).partners.some((q) => S.has(q.id) && par(q.id).length)) roots.push(build(id));
        for (const id of order) if (!placed.has(id)) roots.push(build(id));
        const blockW = new Map();
        const kidsW = (u) => u.kids.reduce((sum, c) => sum + blockW.get(c), 0) + Math.max(0, u.kids.length - 1) * UG;
        const measure = (u) => { for (const c of u.kids) measure(c); const wv = Math.max(unitW(u), kidsW(u)); blockW.set(u, wv); return wv; };
        const put = (u, x0) => {
            const wv = blockW.get(u); let x = x0 + (wv - kidsW(u)) / 2;
            for (const c of u.kids) { put(c, x); x += blockW.get(c) + UG; }
            const ux = u.align === 'l' ? x0 : u.align === 'r' ? x0 + wv - unitW(u) : x0 + (wv - unitW(u)) / 2;
            u.ids.forEach((id, i) => cx.set(id, ux + i * (CW + CG) + CW / 2));
        };
        for (const u of roots) measure(u);
        const width = roots.reduce((s2, u) => s2 + blockW.get(u), 0) + Math.max(0, roots.length - 1) * 2 * UG;
        const lay = (x0 = 0) => { let x = x0; for (const u of roots) { put(u, x); x += blockW.get(u) + 2 * UG; } };
        /* The order of the blocks, of brothers and sisters, the side of a partner, a couple over its children:
           the ones that make the lines shortest (couples, parents to children; `line` people's weigh most), a
           change kept only if strictly shorter, so a tree with nothing to gain keeps birth order. */
        const pairs = []; const seenP = new Set();
        for (const id of S) for (const q of k.get(id).partners) { if (!S.has(q.id)) continue; const key2 = [id, q.id].sort().join('|'); if (!seenP.has(key2)) { seenP.add(key2); pairs.push([id, q.id]); } }
        const kin2 = [...S].filter((id) => par(id).length).map((id) => [id, par(id).map((p) => p.id)]);
        /* Brothers and sisters of unknown parents: as near each other as a couple. */
        const sibP = [...S].flatMap((id) => k.get(id).sibs.filter((q) => S.has(q) && id < q).map((q) => [id, q]));
        const wt = (...ids) => (ids.every((id) => line.has(id)) ? Math.min(...ids.map((id) => (line instanceof Map ? line.get(id) : 12))) : 1);
        const pulled = pull ? pull.ids.filter((id) => S.has(id)) : [];
        const cost = () => { lay(); let s = 0;
            for (const [a, b] of pairs) s += 2 * wt(a, b) * Math.abs(cx.get(a) - cx.get(b));
            for (const [a, b] of sibP) s += Math.abs(cx.get(a) - cx.get(b));
            /* Half brothers and sisters kept together, each set under its own parents: interleaved, their lines would cross. */
            for (const u of mixed) { const keys = u.kids.map((c) => par(c.of).map((p) => p.id).sort().join('|'));
                s += 400 * (keys.filter((x, i) => i && x !== keys[i - 1]).length - (new Set(keys).size - 1)); }
            for (const [c, ps] of kin2) s += wt(c) * Math.abs(cx.get(c) - ps.reduce((m, p) => m + cx.get(p), 0) / ps.length);
            for (const id of pulled) s += 12 * (pull.side === 'r' ? width - cx.get(id) : cx.get(id));
            return s; };
        const units = []; const walk = (u) => { units.push(u); u.kids.forEach(walk); }; roots.forEach(walk);
        const mixed = units.filter((u) => new Set(u.kids.map((c) => par(c.of).map((p) => p.id).sort().join('|'))).size > 1);
        let cur = cost();
        const tryAll = (get, set, cands) => { const keep0 = get(); let keep = keep0;
            for (const c of cands) { if (budget-- <= 0) break; set(c); const s = cost(); if (s < cur - 0.5) { cur = s; keep = c; } }
            set(keep); return keep !== keep0; };
        /* A whole branch seen in a mirror: its order, its couples and its alignment reversed, all the way down. */
        const mirror = (u) => { u.ids.reverse(); u.kids.reverse(); u.align = u.align === 'l' ? 'r' : u.align === 'r' ? 'l' : u.align; u.kids.forEach(mirror); };
        const local = () => {
            for (let round = 0, better = true; better && round < 6 && budget > 0; round++) {
                better = false;
                if (roots.length > 1) better = tryAll(() => roots.slice(), (o) => roots.splice(0, roots.length, ...o), moves(roots)) || better;
                for (const u of units) {
                    if (u.kids.length > 1) better = tryAll(() => u.kids.slice(), (o) => u.kids.splice(0, u.kids.length, ...o), moves(u.kids)) || better;
                    if (u.ids.length > 1 && !(lead && u.ids.includes(lead[0]))) better = tryAll(() => u.ids.slice(), (o) => u.ids.splice(0, u.ids.length, ...o), [u.ids.slice().reverse()]) || better;
                    if (blockW.get(u) > unitW(u) + 1) better = tryAll(() => u.align ?? 'c', (al) => { u.align = al; }, ['l', 'r', 'c']) || better;
                    if (u.kids.length && !(lead && u.ids.includes(lead[0])) && budget-- > 0) { mirror(u); const s = cost(); if (s < cur - 0.5) { cur = s; better = true; } else mirror(u); }
                }
            }
        };
        /* A few fresh starts from shuffled orders (a fixed seed: the same tree is always drawn the same way); the best kept. */
        const snap = () => ({ roots: roots.slice(), u: units.map((u) => [u.kids.slice(), u.ids.slice(), u.align]) });
        const load = (Sn) => { roots.splice(0, roots.length, ...Sn.roots); units.forEach((u, i) => { u.kids.splice(0, u.kids.length, ...Sn.u[i][0]); u.ids.splice(0, u.ids.length, ...Sn.u[i][1]); u.align = Sn.u[i][2]; }); };
        local(); let top = cur; let topS = snap();
        let seed = 19; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
        const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } };
        for (let r = 0; r < 6 && budget > 0 && pairs.length + kin2.length + sibP.length > 2; r++) {
            load(topS); shuffle(roots); for (const u of units) { if (rnd() < 0.3) shuffle(u.kids); if (rnd() < 0.2 && !(lead && u.ids.includes(lead[0]))) mirror(u); }
            cur = cost(); local();
            if (cur < top - 0.5) { top = cur; topS = snap(); }
        }
        load(topS);
        return { width, lay };
    };
    /* A PARTNER'S FAMILY BESIDE THEIR OWN (19-12): with a person in the middle, the tree is three parts side by side,
       as a family chart is drawn: their own family on the left (their parents at its right edge), them, their
       partners and descendants in the middle, the family of the partner who has one on the right (that partner's
       parents at its left edge); the rest after. Parts never share a column. */
    const parts = [];
    let F = focus && gen.has(focus) ? focus : null;
    /* A person with no partner (a grandchild): the tree is drawn around their parents' couple. */
    if (F && !k.get(F).partners.length && k.get(F).parents.length) F = k.get(F).parents.map((p) => p.id).sort((a, b) => k.get(b).parents.length - k.get(a).parents.length)[0];
    if (F) {
        const fam = (id) => { const v = k.get(id); return [...[...v.parents, ...v.partners, ...v.children].map((e) => e.id), ...v.sibs]; };
        const mates = k.get(F).partners.map((e) => e.id);
        const withFam = mates.filter((q) => k.get(q).parents.length).sort((a, b) => k.get(b).children.length - k.get(a).children.length);
        const M = withFam[0] ?? null;
        /* The partners' other partners (a wife's second husband) stand on the far side of her. */
        const M2 = [...new Set(mates.flatMap((m) => k.get(m).partners.map((e) => e.id).filter((q) => q !== F && !mates.includes(q) && gen.get(q) === gen.get(m))))];
        const D = new Set([F, ...mates, ...M2]);
        /* Their descendants, and the partners of those (a grandchild's husband stands by her). */
        const down = (id) => { for (const c of k.get(id).children) if (!D.has(c.id)) { D.add(c.id); down(c.id);
            for (const q of k.get(c.id).partners) if (!D.has(q.id) && gen.get(q.id) === gen.get(c.id)) { D.add(q.id); down(q.id); } } };
        down(F); for (const q of [...mates, ...M2]) down(q);
        /* Every one else, by family: what a person reaches by parents, partners and children, the middle left out. */
        const comp = new Map();
        for (const id of linked) { if (D.has(id) || comp.has(id)) continue; const c = new Set([id]); const todo = [id];
            while (todo.length) { const x = todo.pop(); for (const y of fam(x)) if (!D.has(y) && !c.has(y)) { c.add(y); todo.push(y); } }
            for (const x of c) comp.set(x, c); }
        /* Their own family: their parents' -- or, parents unknown, their brothers' and sisters'. */
        const ownSide = k.get(F).parents.length ? k.get(F).parents.map((p) => p.id) : k.get(F).sibs;
        const ofF = ownSide.map((id) => comp.get(id)).find(Boolean) ?? null;
        const ofM0 = M ? k.get(M).parents.map((p) => comp.get(p.id)).find(Boolean) ?? null : null;
        const ofM = ofM0 && ofM0 !== ofF ? ofM0 : null;
        /* The person and their parents weigh most, the forebears above them less: parents beside their child first. */
        const up = (id, s = new Map(), d = 0) => { if (!s.has(id)) { s.set(id, d <= 1 ? 12 : 3); for (const p of k.get(id).parents) up(p.id, s, d + 1); } return s; };
        if (ofF) parts.push(arrange(ofF, { line: up(F), pull: { ids: ownSide, side: 'r' } }));
        const others = mates.filter((q) => q !== M);
        /* In the middle, the person faces their own family; the partner with one faces theirs. */
        parts.push(arrange(D, { line: new Set([F, ...mates]), lead: ofM ? [...others, F, M, ...M2] : [F, ...mates, ...M2],
            pull: ofF && !ofM ? { ids: [F], side: 'l' } : !ofF && ofM ? { ids: [M], side: 'r' } : null }));
        if (ofM) parts.push(arrange(ofM, { line: up(M), pull: { ids: k.get(M).parents.map((p) => p.id), side: 'l' } }));
        const rest = new Set(linked.filter((id) => !D.has(id) && comp.get(id) !== ofF && comp.get(id) !== ofM));
        if (rest.size) parts.push(arrange(rest));
    } else parts.push(arrange(new Set(linked)));
    { let x0 = PAD + 8; for (const p of parts) { p.lay(x0); x0 += p.width + 3 * UG; } }
    const rowY = (g) => TOP + g * (CH + RG);
    const people = linked.map((id) => ({ id, r: P.get(id), g: gen.get(id), x: cx.get(id) - CW / 2, y: rowY(gen.get(id)) }));
    const at = new Map(people.map((p) => [p.id, p]));
    const couples = []; const pairSeen = new Set();
    /* A REMARRIAGE (19-12): a union of someone who had one before -- the first by its day; undated, an ended one
       came first; else the one given first. */
    const yr = (d) => Number(/(\d{4})/.exec(String(d ?? ''))?.[1] ?? NaN);
    const later = (id, q) => { const v = k.get(id).partners; if (v.length < 2) return false;
        const rank = (e, i) => [Number.isFinite(yr(e.from)) ? yr(e.from) : e.to ? -1e5 + (Number.isFinite(yr(e.to)) ? yr(e.to) : 0) : 1e5, i];
        const first = v.map((e, i) => [e, rank(e, i)]).sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1])[0][0];
        return first.id !== q; };
    for (const id of linked) for (const q of k.get(id).partners) {
        const key2 = [id, q.id].sort().join('|'); if (pairSeen.has(key2) || !at.has(q.id)) continue; pairSeen.add(key2);
        const [a, b] = at.get(id).x < at.get(q.id).x ? [id, q.id] : [q.id, id];
        const u = unitOf.get(id);
        couples.push({ a, b, adjacent: u === unitOf.get(q.id) && Math.abs(u.ids.indexOf(id) - u.ids.indexOf(q.id)) === 1, link: q, again: later(id, q.id) || later(q.id, id) });
    }
    const sibs = []; for (const id of linked) for (const q of k.get(id).sibs) if (id < q && at.has(q)) sibs.push(at.get(id).x < at.get(q).x ? [id, q] : [q, id]);
    const fam = new Map();
    for (const id of linked) { const ps = k.get(id).parents.map((p) => p.id).sort(); if (!ps.length) continue; const key2 = ps.join('|');
        if (!fam.has(key2)) fam.set(key2, { parents: ps, children: [] });
        fam.get(key2).children.push({ id, detail: k.get(id).parents.find((p) => p.detail)?.detail ?? null }); }
    const families = [...fam.values()].map((f) => ({ ...f, children: f.children.sort((a, b) => at.get(a.id).x - at.get(b.id).x) }));
    const right = Math.max(PAD, ...people.map((p) => p.x + CW));
    const gens = Array.from({ length: rows.length }, (_, g) => { const ys = (rows[g] ?? []).map((id) => /(\d{4})/.exec(String(P.get(id).fields?.born ?? ''))?.[1]).filter(Boolean).map(Number);
        return { g, y: rowY(g), from: ys.length ? Math.min(...ys) : null, to: ys.length ? Math.max(...ys) : null }; });
    return { dims, people, couples, sibs, families, gens, unplaced, width: right + PAD, height: rowY(Math.max(0, rows.length - 1)) + CH + PAD, kin: k };
}
/* THE CIRCLE ON A NARROW SCREEN: the same groups, one under the other, a few cards a row: parents above the
   person, then partner, brothers and sisters, children, the other links; each row reached by a line from the
   person down a trunk on the left, so no line crosses a card and every line ends at its card. */
function circleStacked(l, records, center, hide, perRow) {
    const { CW, CH } = TREE;
    const PAD = 10; const G = 26; const ROW = CH + 78; const TRUNK = 16;
    const { P, k } = kinship(l, records);
    if (!P.has(center)) return null;
    const v = k.get(center);
    const groups = [['parents', v.parents.map((e) => e.id)], ['partners', v.partners.map((e) => e.id)], ['siblings', v.siblings], ['children', v.children.map((e) => e.id)]];
    const byLabel = new Map();
    for (const e of v.links) { const lb = e.label || '—'; if (!byLabel.has(lb)) byLabel.set(lb, []); if (!byLabel.get(lb).includes(e.id)) byLabel.get(lb).push(e.id); }
    for (const [lb, ids] of byLabel) groups.push([`label:${lb}`, ids]);
    const all = groups.filter(([, ids]) => ids.length);
    const x0 = PAD + TRUNK; const span = perRow * CW + (perRow - 1) * G;
    const out = []; const labels = []; let y = PAD + 14;
    const rows = (g, list) => { for (let i = 0; i < list.length; i += perRow) { const part = list.slice(i, i + perRow);
        const w0 = part.length * CW + (part.length - 1) * G; const xs = x0 + (span - w0) / 2;
        if (i === 0) labels.push({ group: g, x: xs, y: y - 12 });
        part.forEach((id, j) => out.push({ id, r: P.get(id), group: g, x: xs + j * (CW + G), y })); y += ROW; } };
    const shown = all.filter(([g]) => !hide.has(g));
    const par = shown.find(([g]) => g === 'parents');
    if (par) rows('parents', par[1]);
    const centre = { id: center, r: P.get(center), x: x0 + (span - CW) / 2, y };
    y += ROW;
    for (const [g, list] of shown) if (g !== 'parents') rows(g, list);
    return { center: centre, people: out, labels, stacked: true, trunk: PAD + 6, trunk2: x0 + span + 10, groups: all.map(([g, list]) => ({ group: g, count: list.length, hidden: hide.has(g) })),
        width: x0 + span + TRUNK + PAD, height: y - ROW + CH + PAD + 8 };
}
/* THE CIRCLE LAYOUT: one person in the middle and their links around, as a chart reads them: parents above,
   brothers and sisters on the left and partners on the right on their row, children below; other links (friend,
   godparent...) further down, a group per label. `hide`: the groups not shown. */
export function circleLayout(l, records, center, { hide = new Set(), perRow = 0 } = {}) {
    if (perRow > 0) return circleStacked(l, records, center, hide, perRow);
    const { CW, CH, PAD } = TREE;
    const G = 26; const ROW = CH + 78; const GAP = 46;
    const { P, k } = kinship(l, records);
    if (!P.has(center)) return null;
    const v = k.get(center);
    const groups = [['parents', v.parents.map((e) => e.id)], ['partners', v.partners.map((e) => e.id)], ['children', v.children.map((e) => e.id)], ['siblings', v.siblings]];
    const byLabel = new Map();
    for (const e of v.links) { const lb = e.label || '—'; if (!byLabel.has(lb)) byLabel.set(lb, []); if (!byLabel.get(lb).includes(e.id)) byLabel.get(lb).push(e.id); }
    for (const [lb, ids] of byLabel) groups.push([`label:${lb}`, ids]);
    const all = groups.filter(([, ids]) => ids.length);
    const shown = new Map(all.filter(([g]) => !hide.has(g)));
    const ids = (g) => shown.get(g) ?? [];
    const rowW = (n) => n * CW + Math.max(0, n - 1) * G;
    const out = []; const labels = [];
    const put = (list, group, x0, y) => list.forEach((id, i) => out.push({ id, r: P.get(id), group, x: x0 + i * (CW + G), y }));
    /* Rows around 0: the person's middle at x 0. */
    const yMid = ids('parents').length ? ROW : 0;
    put(ids('parents'), 'parents', -rowW(ids('parents').length) / 2, 0);
    if (ids('parents').length) labels.push({ group: 'parents', x: -rowW(ids('parents').length) / 2, y: -12 });
    const sib = ids('siblings'); const par = ids('partners');
    put(sib, 'siblings', -CW / 2 - GAP - rowW(sib.length), yMid);
    if (sib.length) labels.push({ group: 'siblings', x: -CW / 2 - GAP - rowW(sib.length), y: yMid - 12 });
    put(par, 'partners', CW / 2 + GAP, yMid);
    if (par.length) labels.push({ group: 'partners', x: CW / 2 + GAP, y: yMid - 12 });
    let y = yMid + ROW;
    if (ids('children').length) { put(ids('children'), 'children', -rowW(ids('children').length) / 2, y); labels.push({ group: 'children', x: -rowW(ids('children').length) / 2, y: y - 12 }); y += ROW; }
    /* The other links, a block per label, side by side, a new row when the row is full. */
    const others = [...shown].filter(([g]) => g.startsWith('label:'));
    const span = Math.max(rowW(4), CW + 2 * (GAP + rowW(Math.max(sib.length, par.length))));
    let x = -span / 2; let first = true;
    for (const [g, list] of others) {
        const wv = rowW(list.length);
        if (!first && x + wv > span / 2) { x = -span / 2; y += ROW; }
        put(list, g, x, y); labels.push({ group: g, x, y: y - 12 });
        x += wv + GAP; first = false;
    }
    const xs = [...out.map((p) => p.x), -CW / 2, ...labels.map((p) => p.x)]; const minX = Math.min(...xs); const maxX = Math.max(...out.map((p) => p.x + CW), CW / 2);
    const minY = Math.min(0, ...labels.map((p) => p.y - 14)); const maxY = Math.max(yMid + CH, ...out.map((p) => p.y + CH));
    const dx = PAD - minX; const dy = PAD + 10 - minY;
    for (const p of [...out, ...labels]) { p.x += dx; p.y += dy; }
    return { center: { id: center, r: P.get(center), x: -CW / 2 + dx, y: yMid + dy }, people: out, labels, groups: all.map(([g, list]) => ({ group: g, count: list.length, hidden: hide.has(g) })),
        width: maxX - minX + 2 * PAD, height: maxY - minY + 2 * PAD + 10 };
}

export function mount(root, { call, words = {}, lang = 'en', people = () => [], picture = () => null, openAttached = null, place: start = null, onPlace = null, onBack = null, actions = null, discuss = null, endings = null } = {}) {
    const w = (k) => words[k] ?? k;
    /* A state's name as shown: a template's own name in the page's words (a list made in another language keeps its data). */
    const sn = (st) => stateLabel(st, words);
    /* open: what of a record is being changed ('states', 'who', 'description', 'attach'); draft: what was typed, kept across a repaint. */
    const ui = { lists: [], at: start?.list ?? null, data: null, view: null, record: null, mode: 'list', archived: false, mine: false, error: '', open: null, more: false, draft: {}, focus: false, settings: null, templates: null, from: null };
    const box = h('div', { class: 'binder' });
    root.replaceChildren(box);
    /* A tap that moved a little still clicks, once (16-12): Parley's kit, where the page has it (the page may have
       installed it already for all of itself: then this one stands aside, one gesture one click). */
    const untaps = globalThis.parleyKit?.tapTolerant?.(root) ?? (() => {});
    let alive = true;
    const nameOf = (id) => people().find((p) => p.id === id)?.name ?? id;
    /* Small line icons (a person, a clock, a bell) in place of emojis: drawn by CSS, in the text's colour. */
    const ico = (name) => h('span', { class: `binder-i binder-i-${name}`, 'aria-hidden': 'true' });
    /* A card's SITUATION on a matrix list: a small square with its point and its quarter named,
       and its four numbers as gauges -- instead of a line of numbers that says little.
       compact: the side panel's form (a smaller square, thin bars). */
    function situation(l, r, { compact = false } = {}) {
        if (!canMatrix(l)) return null;
        const { x: X, y: Y, size: SIZE, tint: TINT } = MATRIX_AXES;
        const u = urgencyOf(r); const i = importanceOf(r);
        if (u === null || i === null) return null;
        const c = score(r, SIZE); const d = score(r, TINT);
        const me = (people() || []).find((p) => p.me)?.id ?? null;
        const os = (r.owners ?? []).filter((o) => typeof o === 'string');
        const mine = os[0] === me; const other = os.length > 1 ? (mine ? os[1] : os[0]) : null;
        const helper = os.length > 1 ? os[1] : null;
        const others = (people() || []).map((p) => p.id).filter((id) => id !== me);
        const colorOf = (id) => (id === me ? 'var(--bm-me)' : id ? `var(--bm-${(Math.max(0, others.indexOf(id)) % 6) + 1})` : 'var(--bm-none)');
        const q = i >= 50 ? (u >= 50 ? 'q-do' : 'q-plan') : (u >= 50 ? 'q-delegate' : 'q-later');
        const level = (v) => w(v >= 67 ? 'lvl-high' : v >= 34 ? 'lvl-mid' : 'lvl-low');
        const cell = (k) => h('span', { class: `binder-sit-q${k === q ? ' on' : ''}`, 'data-q': k }, compact ? '' : w(k));
        const dot = h('span', { class: 'binder-sit-dot' });
        dot.style?.setProperty('left', `${u}%`); dot.style?.setProperty('bottom', `${i}%`); dot.style?.setProperty('--c', colorOf(os[0] ?? null));
        const square = h('div', { class: 'binder-sit-square', role: 'img', 'aria-label': `${w(q)} · ${fieldName(l, X)} ${u} · ${fieldName(l, Y)} ${i}` },
            cell('q-plan'), cell('q-do'), cell('q-later'), cell('q-delegate'), dot);
        const where = h('div', { class: 'binder-sit-where' }, h('b', {}, w(q)), compact ? null : document.createTextNode(` · ${w(`${q}-why`)}`));
        const bar = (label, v, { word, fill, part, partColor, note } = {}) => {
            const track = h('span', { class: 'binder-sit-track', role: 'img', 'aria-label': `${label} ${v} / 100` });
            const f = h('span', { class: 'binder-sit-fill' }); f.style?.setProperty('width', `${v}%`); if (fill) f.style?.setProperty('background', fill);
            track.append(f);
            if (part) { const pf = h('span', { class: 'binder-sit-part' }); pf.style?.setProperty('width', `${part}%`); pf.style?.setProperty('--pc', partColor); track.append(pf); }
            return h('div', { class: 'binder-sit-row' }, h('span', { class: 'binder-sit-label' }, label), track,
                h('span', { class: 'binder-sit-num' }, String(v), word && !compact ? h('small', {}, ` ${word}`) : null), note ? h('span', { class: 'binder-sit-note' }, note) : null);
        };
        const rows = [bar(fieldName(l, X), u, { word: `${level(u)}${urgencyAuto(r) ? ` · ${w('auto')}` : ''}` }), bar(fieldName(l, Y), i, { word: level(i) })];
        /* Its effort: mine solid, the other's share hatched in their colour. */
        if (c !== null) {
            const share = d === null || !other ? null : Math.round(c * s100(d) / 100);
            rows.push(bar(fieldName(l, SIZE), c, { fill: 'var(--bm-me)', ...(share ? { part: share, partColor: colorOf(other) } : {}) }));
        }
        if (d !== null && (mine || helper === me)) {
            const who = helper ? nameOf(helper).replace(/^[a-z]+:/, '') : null;
            rows.push(bar(fieldName(l, TINT), d, { fill: helper ? colorOf(helper) : 'var(--bm-none)', note: who ? who : w('nobody-yet') }));
        }
        return h('div', { class: `binder-sit${compact ? ' compact' : ''}` }, h('div', { class: 'binder-sit-map' }, square, where), h('div', { class: 'binder-sit-bars' }, rows));
    }
    const ask = async (op, args) => { const r = await call(op, args); if (!r.ok) { ui.error = r.text; paint(); throw new Error(r.text); } ui.error = ''; return r.data; };
    const soft = (p) => p.catch(() => {});

    /* Each reading numbered (06-11: Priorities then Batches clicked, the Priorities answer coming last left the
       matrix under the Batches tab): an answer for an older reading is dropped, never drawn over the newer one. */
    let loading = 0;
    async function load() {
        const mine = ++loading;
        const lists = (await ask('lists', {})).filter((l) => !l.archived);
        if (mine !== loading) return;
        ui.lists = lists;
        if (!ui.lists.some((l) => l.id === ui.at)) ui.at = ui.lists[0]?.id ?? null;
        const data = ui.at ? await ask('show', { list: ui.at, archived: ui.archived, mine: ui.mine }) : null;
        if (mine !== loading) return;
        ui.data = data;
        if (ui.record) { let got = null; try { got = await ask('get', { id: ui.record.record.id }); } catch { got = null; } if (mine !== loading) return; if (got) ui.record = got; else { ui.record = null; ui.mode = 'list'; } }
    }
    /* Read again and drawn; says whether the reading came through (a page retries one that did not). */
    async function refresh() { if (!alive) return false; const ok = await load().then(() => true, () => false); paint(); return ok; }

    /* ---- the parts ---- */
    /* THE BINDERS, as binders: tabs with a binder's mark, the one shown joined to it below;
     * on a narrow screen, its title as a button that opens them all (a sheet). One binder alone: its title says it. */
    /* Another binder: the one before goes at once (no matrix of another under its tab), then the new one is read. */
    const pick = (id) => { ui.at = id; ui.view = null; ui.mode = 'list'; ui.record = null; ui.open = null; ui.from = null; if (ui.data?.list?.id !== id) ui.data = null; paint(); void refresh(); };
    const mark = () => h('span', { class: 'binder-mark', 'aria-hidden': 'true' });
    /* Drag a tab to reorder the binders (a person's order, kept on the server). Works with a
       finger (press and hold) and with a mouse; a plain tap/click still opens the binder. */
    function tabsDnd(tabsEl) {
        if (ui.lists.length < 2) return tabsEl;
        let d = null; let swallow = false;
        const tabs = () => [...tabsEl.querySelectorAll('[role="tab"]')];
        const clear = () => {
            if (!d) return;
            clearTimeout(d.hold); d.clone?.remove(); d.tab?.classList.remove('binder-drag-src');
            for (const t of tabs()) t.removeAttribute('data-over');
            try { tabsEl.releasePointerCapture(d.id); } catch { /* gone */ }
            d = null;
        };
        const start = (e) => {
            const r = d.tab.getBoundingClientRect();
            d.offX = e.clientX - r.left; d.offY = e.clientY - r.top; d.moved = true;
            try { tabsEl.setPointerCapture(d.id); } catch { /* ok */ }
            /* Out of the tabs, in the page: its own class gives it the tab's spacing ("Clients 0", never "Clients0"), its colours taken along. */
            const clone = d.tab.cloneNode(true); clone.className = `${d.tab.className} binder-drag-clone binder-tab-clone`; clone.style.width = `${r.width}px`; themed(clone, tabsEl);
            document.body.append(clone); d.clone = clone; d.tab.classList.add('binder-drag-src');
        };
        const over = (e) => {
            d.clone.style.left = `${e.clientX - d.offX}px`; d.clone.style.top = `${e.clientY - d.offY}px`;
            let before = null;
            for (const t of tabs()) { if (t === d.tab) continue; const b = t.getBoundingClientRect(); if (e.clientX < b.left + b.width / 2) { before = t; break; } }
            for (const t of tabs()) t.removeAttribute('data-over');
            if (before) before.setAttribute('data-over', '');
            d.before = before ? before.dataset.list : null;
        };
        tabsEl.addEventListener('click', (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
        /* tap-ok: a drag past its threshold, its click swallowed; under it a tap, clicked (16-12). */
        tabsEl.addEventListener('pointerdown', (e) => {
            const tab = e.target instanceof Element ? e.target.closest('[role="tab"]') : null;
            if (!tab) return;
            clear(); swallow = false;
            d = { tab, list: tab.dataset.list, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, mouse: e.pointerType === 'mouse', ready: e.pointerType === 'mouse', clone: null, hold: null, before: null };
            if (e.pointerType !== 'mouse') d.hold = setTimeout(() => { if (d) d.ready = true; }, 220);
        });
        tabsEl.addEventListener('pointermove', (e) => {
            if (!d || e.pointerId !== d.id) return;
            const far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10;
            if (!d.moved) {
                if (!d.ready) { if (far) clear(); return; } // a finger that moved first is a scroll
                if (!far && e.pointerType === 'mouse') return;
                start(e);
            }
            e.preventDefault(); over(e);
        });
        const up = (e) => {
            if (!d || e.pointerId !== d.id) return;
            if (d.moved) {
                swallow = true;
                const ids = ui.lists.map((l) => l.id).filter((x) => x !== d.list);
                const at = d.before ? ids.indexOf(d.before) : ids.length;
                ids.splice(at < 0 ? ids.length : at, 0, d.list);
                const same = ids.length === ui.lists.length && ids.every((x, i) => x === ui.lists[i].id);
                clear();
                if (!same) void soft(ask('order-lists', { order: ids })).then(refresh);
            } else clear();
        };
        tabsEl.addEventListener('pointerup', up);
        /* No click follows a cancel: swallowing "the next one" ate the next tap (16-12, tablet). */
        tabsEl.addEventListener('pointercancel', clear);
        /* tap-ok: a held finger is a drag, not a scroll: once the hold is ready the strip's pan is stopped here,
           else Chrome takes the first move for a pan and cancels the pointer (16-12, Android tablet). A plain
           tap or a quick swipe never reaches ready, so both stay the browser's. */
        tabsEl.addEventListener('touchmove', (e) => { if (d?.ready && e.cancelable) e.preventDefault(); }, { passive: false });
        /* A long hold is not a menu nor a selection while it can still become a drag. */
        tabsEl.addEventListener('contextmenu', (e) => { if (d && !d.mouse) e.preventDefault(); });
        return tabsEl;
    }
    const top = () => h('div', { class: 'binder-top', 'data-one': ui.lists.length === 1 ? '' : null },
        tabsDnd(h('div', { class: 'binder-tabs', role: 'tablist', 'aria-label': w('lists') }, ui.lists.map((l) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(l.id === ui.at), 'data-list': l.id,
            onclick: () => pick(l.id) }, mark(), h('span', { class: 'binder-tab-name' }, l.title), h('small', {}, String(l.count)))))),
        /* Wide: « All ▾ » after the tabs; narrow: the binder's title is the button (19-12). Both open the one sheet. */
        h('button', { type: 'button', class: 'binder-all', 'data-act': 'binders', 'aria-haspopup': 'dialog', 'aria-expanded': String(ui.open === 'binders'), 'aria-label': w('binders-n').replace('{n}', ui.lists.length), onclick: (e) => openSheet(e.currentTarget) }, `${w('binders-all')} ▾`),
        h('button', { type: 'button', class: 'binder-switch', 'data-act': 'binders', 'aria-haspopup': 'dialog', 'aria-expanded': String(ui.open === 'binders'), onclick: (e) => openSheet(e.currentTarget) },
            mark(), h('span', { class: 'binder-switch-text' }, h('small', {}, w('binders-in-all').replace('{n}', ui.lists.length)), h('b', {}, ui.lists.find((l) => l.id === ui.at)?.title ?? '')),
            h('span', { class: 'binder-switch-chev', 'aria-hidden': 'true' }, '▾')),
        h('button', { type: 'button', class: 'binder-new-list', onclick: () => { ui.mode = 'new-list'; paint(); } }, `+ ${w('new-list')}`));

    /* The bar: the title, the views, "+ Card"; the rest behind "…". A filter on is
     * said by a chip that takes it off. */
    function bar(l) {
        const view = ui.view ?? l.view;
        const flip = (k) => { ui[k] = !ui[k]; ui.open = null; void refresh(); };
        const item = (on, text, act, fn) => h('button', { type: 'button', role: on === null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': on === null ? null : String(on), 'data-act': act, onclick: fn },
            h('span', { class: 'binder-check', 'aria-hidden': 'true' }, on ? '✓' : ''), text);
        const menu = ui.open === 'tools' ? h('div', { class: 'binder-menu binder-menu-end', role: 'menu' },
            item(ui.mine, w('mine'), 'mine', () => flip('mine')),
            item(ui.archived, w('archived'), 'archived', () => flip('archived')),
            l.access === 'write' && l.grants ? item(null, w('settings'), 'settings', () => { ui.open = null; ui.mode = 'settings'; paint(); void readSettings(); }) : null) : null;
        const chip = (k) => (ui[k] ? h('button', { type: 'button', class: 'binder-chip', 'aria-pressed': 'true', 'data-act': `off-${k}`, onclick: () => flip(k) }, w(k === 'mine' ? 'mine' : 'archived'), h('span', { 'aria-hidden': 'true' }, ' ×')) : null);
        return h('div', { class: 'binder-bar' },
            h('h2', {}, l.title), chip('mine'), chip('archived'),
            h('div', { class: 'binder-seg binder-seg-icons', role: 'group' }, [...['list', 'columns', 'cards'], ...(canMatrix(l) ? ['matrix'] : []), ...(canTree(l) ? ['tree'] : [])].map((v) => h('button', { type: 'button', 'aria-pressed': String(v === view), 'data-view': v, onclick: () => { ui.view = v; paint(); } }, h('span', { class: 'binder-seg-i', 'aria-hidden': 'true' }, VIEW_ICON[v]), h('span', {}, w(v === 'tree' ? 'relations' : v))))),
            l.access === 'write' && !ui.archived ? h('button', { type: 'button', class: 'binder-primary', 'data-act': 'new-item', onclick: () => { ui.mode = 'new-item'; paint(); } }, `+ ${w('new-item')}`) : null,
            h('div', { class: 'binder-pop' }, h('button', { type: 'button', class: 'binder-ghost binder-dots', 'data-act': 'tools', 'aria-haspopup': 'menu', 'aria-expanded': String(ui.open === 'tools'), 'aria-label': w('tools'), title: w('tools'),
                onclick: () => { ui.open = ui.open === 'tools' ? null : 'tools'; paint(); } }, '…'), menu));
    }

    /* A due date as a person reads it: "26 oct.", "4 nov. 2027 09:00". */
    const when = (due) => {
        const t = Date.parse(due.length === 10 ? `${due}T00:00:00` : due.replace(' ', 'T'));
        if (!Number.isFinite(t)) return due;
        const d = new Date(t);
        const o = { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) };
        try { return `${d.toLocaleDateString(lang, o)}${due.length > 10 ? ` ${due.slice(11)}` : ''}`; } catch { return due; }
    };
    const late = (l, r) => { const t = Date.parse(r.due.length === 10 ? `${r.due}T23:59:59` : r.due.replace(' ', 'T')); return t < Date.now() && !l.states.find((s) => s.id === r.state)?.done; };
    /* The lead reminder, where one is set: a quiet "−7 j" beside the due date. */
    const lead = (r) => (r.due && r.remindBefore ? h('span', { class: 'binder-lead', title: w('remind-before') }, ico('bell'), `−${r.remindBefore} ${w('days')}`) : null);
    const stamp = (iso) => { try { return new Date(iso).toLocaleString(lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return String(iso).slice(0, 16).replace('T', ' '); } };
    const gateOf = (l) => l.states.findIndex((s) => s.gate);
    const doneOf = (l) => l.states.find((s) => s.done) ?? l.states.at(-1);
    /* WHO APPROVES: a person who sees the list's grants (its owner's page) -- or, where the application keeps who
       holds a list to itself, as it says with `canApprove` (Clavarium: a member who may write in it). */
    const approver = (l) => (typeof l.canApprove === 'boolean' ? l.canApprove : Boolean(l.grants));
    /* The box of a row: approval where the list has a gate (a person's), else done. */
    function tick(l, r) {
        const g = gateOf(l);
        const on = g >= 0 ? !!r.approved : r.state === doneOf(l).id;
        return h('button', { type: 'button', class: 'binder-tick', role: 'checkbox', 'aria-checked': String(on), title: g >= 0 ? w('approved') : w('done'), disabled: l.access !== 'write' || !approver(l) && g >= 0,
            onclick: (e) => { e.stopPropagation(); void soft(g >= 0 ? ask('approve', { id: r.id, yes: !on }) : ask('move', { id: r.id, state: on ? l.states[0].id : doneOf(l).id })).then(refresh); } }, on ? '✓' : '');
    }
    const pill = (l, r) => { if (!stateShown(l, r)) return null; const st = l.states.find((s) => s.id === r.state); return h('span', { class: 'binder-pill', 'data-state': r.state, 'data-done': st?.done ? '' : null, 'data-gate': st?.gate ? '' : null }, st ? sn(st) : r.state); };
    const meta = (l, r) => h('span', { class: 'binder-meta' },
        r.owners.length ? r.owners.map(nameOf).join(', ') : null,
        r.due ? h('span', { class: late(l, r) ? 'binder-late' : null }, ico('clock'), when(r.due)) : null,
        lead(r),
        notYet(r) ? h('span', { class: 'binder-soon', title: w('start') }, `▷ ${when(r.start)}`) : null,
        r.repeat ? h('span', { class: 'binder-repeat', title: w('recurrent') }, `↻${typeof r.repeat === 'number' ? ` ${r.repeat} ${w('days')}` : ''}`) : null,
        r.attached.length ? h('span', {}, `📎 ${r.attached.length}`) : null,
        r.notes.length ? h('span', {}, `✎ ${r.notes.length}`) : null);
    const sub = (r) => (r.description ? h('span', { class: 'binder-sub' }, firstLine(r.description)) : null);
    /* Its number, so a person can name it: small and faint, before the title. */
    const num = (r) => h('span', { class: 'binder-num' }, `#${r.id}`);
    /* The fields set, on one line: "Naissance 12 avril 1931 · Saint-Aubin". */
    /* The facts a situation strip does not already show (on a matrix list: its text, date, link fields). */
    const otherFacts = (l, r) => { const f = facts(l, r, lang).filter((x) => !Object.values(MATRIX_AXES).includes(x.id)); return f.length ? h('span', { class: 'binder-facts' }, f.map((x) => x.text).join(' · ')) : null; };
    const factLine = (l, r, cls = 'binder-facts') => { const f = facts(l, r, lang); return f.length ? h('span', { class: cls }, f.map((x) => x.text).join(' · ')) : null; };
    const leave = () => { ui.open = null; ui.more = false; ui.draft = {}; };
    const open = (r) => { if (r) rel.focus = r.id; void soft(ask('get', { id: r.id }).then((d) => { leave(); ui.from = null; ui.record = d; ui.mode = 'record'; paint(); })); };
    /* ITS COURSE, EDITED (#267): a column per date -- the day, a little square where its point is placed,
       its two numbers under it; between two, a dot going there and back at the easing chosen (a click
       changes it); "+" adds a date. One column: its urgency and importance as set, no course. */
    const courseEditor = (r, l, can) => {
        const day = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
        const later = (s, n) => new Date(Date.parse(`${s}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
        const due = /^\d{4}-\d{2}-\d{2}/.test(String(r.due ?? '')) ? String(r.due).slice(0, 10) : null;
        const dayOf = (c) => courseDay(c.at, due) ?? c.at;
        const offOf = (c) => Number(TIED.exec(c.at)?.[1] ?? 0);
        const tiedAt = (n) => (n ? `due${n > 0 ? '+' : ''}${n}` : 'due');
        let pts = Array.isArray(r.course) && r.course.length ? r.course.map((p) => ({ ...p })) : [{ at: day(), u: Math.round(score(r, MATRIX_AXES.x) ?? 50), i: Math.round(score(r, MATRIX_AXES.y) ?? 50), ease: 'linear' }];
        const box = h('div', { class: 'binder-course' });
        const clamp = (v) => Math.round(Math.max(0, Math.min(100, v)) / 5) * 5;
        const inTime = () => [...pts].sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
        const save = () => {
            if (!can) return;
            const sorted = inTime().map(({ at, u, i, ease }) => ({ at, u, i, ease }));
            const p = sorted.length >= 2 ? ask('edit', { id: r.id, course: sorted }) : ask('edit', { id: r.id, course: 'none', fields: { [MATRIX_AXES.x]: sorted[0].u, [MATRIX_AXES.y]: sorted[0].i } });
            void soft(p).then(refresh);
        };
        /* Its start, on the left (02-11): optional; set, the card is not on the matrix before it. */
        const startCol = () => {
            if (!r.start && !can) return null;
            if (!r.start) return h('button', { type: 'button', class: 'binder-course-start-add', title: w('start'), onclick: () => void soft(ask('edit', { id: r.id, start: day() })).then(refresh) }, `+ ${w('start')}`);
            const d = h('input', { type: 'date', class: 'binder-course-day', value: r.start, disabled: can ? null : true, 'aria-label': w('start') });
            d.addEventListener('change', () => void soft(ask('edit', { id: r.id, start: d.value || 'none' })).then(refresh));
            return h('div', { class: 'binder-course-col binder-course-start' }, h('span', { class: 'binder-dim' }, w('start')), d);
        };
        const paintIt = () => {
            const sorted = inTime();
            box.replaceChildren();
            { const sc = startCol(); if (sc) box.append(sc, h('div', { class: 'binder-course-gap', 'aria-hidden': 'true' })); }
            sorted.forEach((c, k) => {
                const col = h('div', { class: 'binder-course-col' });
                /* Its day: fixed, or tied to the due date (so many days before or after it), following it. */
                const tied = TIED.test(c.at);
                let when;
                if (tied) {
                    const n = h('input', { type: 'number', step: '1', min: '-999', max: '999', class: 'binder-course-off', value: String(offOf(c)), disabled: can ? null : true, 'aria-label': w('due') });
                    n.addEventListener('change', () => { const v = Math.round(Number(n.value)); if (Number.isFinite(v)) { c.at = tiedAt(v); paintIt(); save(); } });
                    when = h('div', { class: 'binder-course-day binder-course-tied', title: dayOf(c) }, h('span', {}, w('due')), n, h('span', {}, w('daysShort')));
                } else {
                    when = h('input', { type: 'date', class: 'binder-course-day', value: c.at, disabled: can ? null : true, 'aria-label': w('due') });
                    when.addEventListener('change', () => { if (when.value) { c.at = when.value; paintIt(); save(); } });
                }
                const tie = can && due ? h('button', { type: 'button', class: 'binder-course-tie', 'aria-pressed': tied ? 'true' : 'false', title: w('courseTie'),
                    onclick: () => { c.at = tied ? dayOf(c) : tiedAt(Math.round((Date.parse(`${dayOf(c)}T12:00:00Z`) - Date.parse(`${due}T12:00:00Z`)) / 86_400_000)); paintIt(); save(); } },
                    ICON.link) : null;
                const pad = h('div', { class: 'binder-course-pad', title: `${fieldName(l, MATRIX_AXES.x)} → · ${fieldName(l, MATRIX_AXES.y)} ↑` });
                const m = h('span', { class: 'binder-course-m' }); pad.append(m);
                const shown = h('div', { class: 'binder-course-vals' });
                const show = () => { m.style.left = `${c.u}%`; m.style.top = `${100 - c.i}%`; shown.textContent = `${fieldName(l, MATRIX_AXES.x).slice(0, 1).toUpperCase()} ${c.u} · ${fieldName(l, MATRIX_AXES.y).slice(0, 1).toUpperCase()} ${c.i}`; };
                show();
                if (can) {
                    const place = (e) => { const b = pad.getBoundingClientRect(); c.u = clamp(((e.clientX - b.left) / b.width) * 100); c.i = clamp((1 - (e.clientY - b.top) / b.height) * 100); show(); };
                    /* tap-exempt (16-12): placed under the finger as it moves, never a tap (Parley's kit, tapTolerant). */
                    pad.setAttribute('data-tap', 'off');
                    pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture?.(e.pointerId); place(e); pad.onpointermove = place; });
                    pad.addEventListener('pointerup', () => { pad.onpointermove = null; save(); });
                }
                const x = can && sorted.length > 1 ? h('button', { type: 'button', class: 'binder-course-x', title: w('delete'), onclick: () => { pts = pts.filter((y) => y !== c); paintIt(); save(); } }, '×') : null;
                col.append(h('div', { class: 'binder-course-when' }, when, ...(tie ? [tie] : [])), pad, shown, ...(x ? [x] : []));
                box.append(col);
                if (k < sorted.length - 1) {
                    const run = h('span', { class: 'binder-course-run' }); run.style.animationTimingFunction = c.ease === 'steps' ? 'steps(1, end)' : c.ease;
                    const ease = h('button', { type: 'button', class: 'binder-course-ease', disabled: can ? null : true, onclick: () => { c.ease = EASES[(EASES.indexOf(c.ease) + 1) % EASES.length]; paintIt(); save(); } }, c.ease);
                    box.append(h('div', { class: 'binder-course-hop' }, h('div', { class: 'binder-course-track' }, run), ease));
                }
            });
            if (can && sorted.length < 4) box.append(h('button', { type: 'button', class: 'binder-course-add', title: '+', onclick: () => { const last = sorted.at(-1); const lt = TIED.test(last.at); pts.push({ at: lt ? tiedAt(offOf(last) + 7) : later(last.at, 14), u: Math.min(100, last.u + 10), i: last.i, ease: 'linear' }); paintIt(); save(); } }, '+'));
        };
        paintIt();
        return box;
    };
    /* ACT (02-11): a few quick actions on a card -- at most three the host suggests (an AI, or rules), each
       marked ✦ with its reason; then two always there: discuss it (with an assistant), comment it. One look:
       the plain button. `actions(record, list)` -> [{ label, why, run }], `discuss(record, list)`. */
    const quickActs = (r, l, { row = false, comment } = {}) => {
        const box = h('div', { class: `binder-acts${row ? ' binder-acts-row' : ''}` });
        const button = (icon, label, why, run) => {
            const b = h('button', { type: 'button', class: 'binder-act', title: why ?? null },
                h('span', { class: 'binder-act-ic', 'aria-hidden': 'true' }, icon),
                h('span', { class: 'binder-act-t' }, label, why && !row ? h('span', { class: 'binder-act-why' }, `${w('suggested')} ${why}`) : null));
            b.addEventListener('click', async () => { b.disabled = true; try { await run(); } finally { b.disabled = false; } });
            return b;
        };
        /* Its two endings, archived either way (02-11): one button, its two choices shown on a tap. */
        const ending = endings && !r.archived ? (() => {
            const wrap = h('div', { class: 'binder-act-endings' });
            const open = button('▣', w('archive-it'), null, async () => { choices.hidden = !choices.hidden; });
            const choices = h('div', { class: 'binder-act-choices', hidden: true },
                button('✓', w('done-archive'), null, async () => { await endings(r, l, 'done'); refresh(); }),
                button('✕', w('drop-archive'), null, async () => { await endings(r, l, 'drop'); refresh(); }));
            wrap.append(open, choices);
            return wrap;
        })() : null;
        const fixed = [
            discuss ? button('💬', w('discuss'), null, () => discuss(r, l)) : null,
            comment ? button('✎', w('comment'), null, comment) : null,
            ending,
        ].filter(Boolean);
        box.append(...fixed);
        if (actions) {
            void Promise.resolve(actions(r, l)).then((list) => {
                const made = (Array.isArray(list) ? list : []).slice(0, 3).map((a) => button('✦', a.label, a.why, async () => { await a.run(); refresh?.(); }));
                box.prepend(...made);
            }).catch(() => {});
        }
        return box;
    };

    /* Its "‹": the page's own Back when it takes it, else one level up. */
    const up = () => { if (!onBack?.(here())) back(); };

    /* A quick per-card archive for the person (write access): no menu, no opening the card.
       Under the archived filter the same button restores. The drag and the card's own click
       leave a button alone, and it stops its click from opening the card. */
    const quickArchive = (l, r) => (l.access === 'write' ? h('button', { type: 'button', class: 'binder-arch', 'data-act': 'archive',
        title: w('archive'), 'aria-label': `${w('archive')}: #${r.n} ${r.title}`,
        onclick: (e) => { e.stopPropagation(); void soft(ask('archive', { id: r.id, restore: !!r.archived })).then(refresh); } }, r.archived ? '↺' : '⤓') : null);
    function asList(l, records) {
        return h('div', { class: 'binder-rows' }, records.map((r) => h('div', { class: 'binder-row', 'data-record': r.id, tabindex: '0', onclick: () => open(r), onkeydown: (e) => { if (e.key === 'Enter') open(r); } },
            tick(l, r), h('div', { class: 'binder-what' }, h('b', {}, num(r), ' ', r.title), factLine(l, r), sub(r), meta(l, r)), pill(l, r) ?? h('span'), quickArchive(l, r))));
    }
    /* Drag a card from one column to another to change its state. Works with a finger (press and hold)
       and with a mouse; a plain tap/click still opens the card. The server still guards a gate. */
    function columnsDnd(colsEl, l) {
        if (l.access !== 'write') return colsEl;
        let d = null; let swallow = false;
        const clear = () => {
            if (!d) return;
            clearTimeout(d.hold); d.clone?.remove();
            d.card?.classList.remove('binder-drag-src');
            for (const c of colsEl.querySelectorAll('.binder-col[data-over]')) c.removeAttribute('data-over');
            try { colsEl.releasePointerCapture(d.id); } catch { /* gone */ }
            d = null;
        };
        const start = (e) => {
            const r = d.card.getBoundingClientRect();
            d.offX = e.clientX - r.left; d.offY = e.clientY - r.top; d.moved = true;
            try { colsEl.setPointerCapture(d.id); } catch { /* ok */ }
            const clone = d.card.cloneNode(true); clone.className = 'binder-card binder-drag-clone'; clone.style.width = `${r.width}px`; themed(clone, card);
            document.body.append(clone); d.clone = clone; d.card.classList.add('binder-drag-src');
        };
        const over = (e) => {
            d.clone.style.left = `${e.clientX - d.offX}px`; d.clone.style.top = `${e.clientY - d.offY}px`;
            d.clone.style.visibility = 'hidden';
            const under = document.elementFromPoint?.(e.clientX, e.clientY);
            d.clone.style.visibility = '';
            const col = under instanceof Element ? under.closest('.binder-col') : null;
            for (const c of colsEl.querySelectorAll('.binder-col[data-over]')) if (c !== col) c.removeAttribute('data-over');
            if (col && col.dataset.state !== d.from) col.setAttribute('data-over', '');
        };
        colsEl.addEventListener('click', (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
        /* tap-ok: a drag past its threshold, its click swallowed; under it a tap, clicked (16-12). */
        colsEl.addEventListener('pointerdown', (e) => {
            const card = e.target instanceof Element ? e.target.closest('.binder-card') : null;
            if (!card || e.target.closest('button, a, input, select, label, .binder-pill, .binder-state')) return;
            const col = card.closest('.binder-col');
            clear(); swallow = false;
            d = { card, record: card.dataset.record, from: col?.dataset.state, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, mouse: e.pointerType === 'mouse', ready: e.pointerType === 'mouse', clone: null, hold: null };
            if (e.pointerType !== 'mouse') d.hold = setTimeout(() => { if (d) d.ready = true; }, 180);
        });
        colsEl.addEventListener('pointermove', (e) => {
            if (!d || e.pointerId !== d.id) return;
            const far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10;
            if (!d.moved) {
                if (!d.ready) { if (far) clear(); return; } // a finger that moved first is a scroll
                if (!far && e.pointerType === 'mouse') return;
                start(e);
            }
            e.preventDefault(); over(e);
        });
        const up = (e) => {
            if (!d || e.pointerId !== d.id) return;
            if (d.moved) {
                const target = colsEl.querySelector('.binder-col[data-over]');
                const state = target?.dataset.state; const record = d.record; swallow = true; clear();
                if (state && record) void soft(ask('move', { id: record, state })).then(refresh);
            } else clear();
        };
        colsEl.addEventListener('pointerup', up);
        /* No click follows a cancel: swallowing "the next one" ate the next tap (16-12, tablet). */
        colsEl.addEventListener('pointercancel', clear);
        /* tap-ok: a held finger is a drag, not a scroll: once the hold is ready the pan is stopped here, else
           Chrome takes the first move for a scroll and cancels the pointer (16-12, Android tablet). A plain tap
           or a quick swipe never reaches ready, so both stay the browser's. */
        colsEl.addEventListener('touchmove', (e) => { if (d?.ready && e.cancelable) e.preventDefault(); }, { passive: false });
        /* A long hold is not a menu nor a selection while it can still become a drag. */
        colsEl.addEventListener('contextmenu', (e) => { if (d && !d.mouse) e.preventDefault(); });
        return colsEl;
    }
    function asColumns(l, records) {
        return columnsDnd(h('div', { class: 'binder-cols' }, l.states.map((s) => {
            const here = records.filter((r) => r.state === s.id);
            return h('section', { class: 'binder-col', 'data-state': s.id }, h('h3', {}, sn(s), h('span', {}, String(here.length))),
                here.map((r) => h('div', { class: 'binder-card', 'data-record': r.id, tabindex: '0', onclick: () => open(r), onkeydown: (e) => { if (e.key === 'Enter') open(r); } }, h('b', {}, num(r), ' ', r.title), factLine(l, r), sub(r), meta(l, r), quickArchive(l, r))));
        })), l);
    }
    /* A card without a picture: a band of a soft colour of its own (from its title), not a large letter alone. */
    const band = (t) => {
        let x = 2166136261; for (const c of String(t)) x = Math.imul(x ^ c.codePointAt(0), 16777619) >>> 0;
        const hue = [212, 262, 330, 18, 42, 152, 186, 292][x % 8];
        const el = h('div', { class: 'binder-band', 'aria-hidden': 'true' }, h('span', { class: 'binder-initial' }, String(t).slice(0, 1).toUpperCase()));
        el.style?.setProperty('--binder-tint', `hsl(${hue} 46% 52%)`); /* set through the style object: allowed where inline styles are not */
        return el;
    };
    function asCards(l, records) {
        return h('div', { class: 'binder-grid' }, records.map((r) => {
            const src = imageOf(l, r, picture);
            return h('div', { class: 'binder-card binder-face', 'data-record': r.id, tabindex: '0', onclick: () => open(r), onkeydown: (e) => { if (e.key === 'Enter') open(r); } },
                src ? h('img', { src, alt: r.title, loading: 'lazy' })
                    : band(r.title),
                h('b', {}, num(r), ' ', r.title), src ? null : sub(r), factLine(l, r, 'binder-facts binder-facts-small'), pill(l, r), quickArchive(l, r));
        }));
    }
    /* THE MATRIX: urgency across, importance up; effort sizes the bubble,
       delegability tints it (dark = keep, light = hand off), a halo marks what
       changed lately. A card with both axes is a bubble that opens on a tap; the
       rest wait below, "to place". Clicking a bubble opens the card to score it. */
    const fieldName = (l, id) => l.fields.find((f) => f.id === id)?.name ?? id;
    /* Set by the matrix each time it is drawn: leaves its fullscreen cover (Escape calls it). */
    let matrixLeave = null; let matrixTrailClear = null; let matrixSideClear = null;
    /* The matrix's own view state, kept across repaints (and reset when the binder changes):
       which owner categories are hidden, and whether the delegability arcs show. */
    let mxFor = null; let mxHide = new Set(); let mxRings = true; let mxMove = false; let mxNote = null; let mxFs = false; let mxFocus = 'all'; let mxLate = false; let mxTexts = true; let mxHideOthers = false; let mxMeOnly = false; let mxSoon = false;
    const s100 = (v) => Math.max(0, Math.min(100, Number(v) || 0));
    /* THE MATRIX: urgency across (→), importance up (↑); a point's HUE says who owns it
       (gold = me, one colour per person, grey = nobody), its SIZE says the charge, and a thin
       neutral ARC on my own points says how delegable each is. The legend is clickable: a tap
       hides/shows a category (or the arcs); quick chips cadrent moi / délégué. A point opens a
       short card with a tail; the rest wait below, "to place". */
    function asMatrix(l, records) {
        const done = l.states.find((s) => s.done);
        const placed = []; const rest = [];
        /* Not started yet: off the square, unless "Coming" is on. */
        const soonCount = records.filter((r) => notYet(r)).length;
        if (!mxSoon) records = records.filter((r) => !notYet(r));
        for (const r of records) (urgencyOf(r) !== null && score(r, MATRIX_AXES.y) !== null ? placed : rest).push(r);
        const X = MATRIX_AXES.x; const Y = MATRIX_AXES.y; const SIZE = MATRIX_AXES.size; const TINT = MATRIX_AXES.tint;
        const stName = (r) => l.states.find((s) => s.id === r.state)?.name ?? r.state;
        const snippet = (t) => { const s = String(t).replace(/\s+/g, ' ').trim(); return s.length > 160 ? `${s.slice(0, 159)}…` : s; };
        /* Who owns a card: me when I am among its owners, else the first other person, else nobody.
           Colour per category: me gold, each person a stable palette slot, nobody neutral grey. */
        const meId = (people() || []).find((p) => p.me)?.id ?? null;
        /* Who it is with: mine, else its first other owner -- a person or a conversation (an
           agent it was handed to is delegated too) -- else nobody. */
        /* Who carries it: its first owner (me, a person, a conversation), else nobody. */
        const asCat = (id) => (meId && id === meId ? 'me' : id);
        const ownerCat = (r) => { const os = (r.owners ?? []).filter((id) => typeof id === 'string'); return os.length ? asCat(os[0]) : 'none'; };
        /* The other one on a card (#177), its second owner: who could take part of mine, or where
           I come in on someone else's. Its arc wears their colour and runs over their share; on one
           of mine with nobody named yet, the arc is grey and dashed -- a wish, still all mine. */
        const helperOf = (r) => { const os = (r.owners ?? []).filter((id) => typeof id === 'string'); return os.length > 1 ? asCat(os[1]) : null; };
        /* Every card with someone on it is a point, in the colour of who carries it -- what I handed
           to someone stays in sight. (Seeing only mine is a tap away: "Mine" in the legend.) A card
           of nobody's is no point: it waits below, to be given to someone. */
        const unowned = meId ? placed.filter((r) => ownerCat(r) === 'none') : [];
        if (meId) { const someone = placed.filter((r) => ownerCat(r) !== 'none'); placed.length = 0; placed.push(...someone); }
        const present = new Set([...placed.map(ownerCat), ...placed.map(helperOf).filter(Boolean)]);
        /* Each delegate its own colour, in the order people() gives them, then any other owner seen. */
        const known = (people() || []).map((p) => p.id);
        const delegates = [...known.filter((id) => id !== meId && present.has(id)), ...[...present].filter((c) => c !== 'me' && c !== 'none' && !known.includes(c))];
        const personIndex = new Map(delegates.map((id, i) => [id, i]));
        const colorOf = (cat) => (cat === 'me' ? 'var(--bm-me)' : cat === 'none' ? 'var(--bm-none)' : `var(--bm-${(personIndex.get(cat) ?? 0) % 6 + 1})`);
        const labelFor = (cat) => (cat === 'me' ? w('legend-me') : cat === 'none' ? w('legend-none') : nameOf(cat).replace(/^[a-z]+:/, ''));
        const cats = [...(present.has('me') ? ['me'] : []), ...delegates, ...(present.has('none') ? ['none'] : [])];
        const anyGauge = placed.some((r) => (ownerCat(r) === 'me' || helperOf(r)) && s100(score(r, TINT)) > 0 && score(r, TINT) !== null);
        /* Fresh binder: hide "nobody" by default (the least useful) — but only when there is
           something else to show, so a list where nobody is assigned is not an empty plot. */
        /* First seen: what concerns me -- mine, and theirs where I come in (by their arc). The rest a
           tap away (the legend, "All"). With nothing of mine, all is shown but nobody's. */
        if (mxFor !== l.id) { mxFor = l.id; mxHide = new Set(!meId && present.has('none') && present.size > 1 ? ['none'] : []); mxRings = true; }
        const MINR = 0.6; const MAXR = 2.2;
        const dot = (r) => {
            const x = urgencyOf(r); const y = importanceOf(r);
            const c = score(r, SIZE); const d = score(r, TINT);
            const cat = ownerCat(r); const mine = cat === 'me';
            const helper = helperOf(r);
            /* Theirs where I come in always shows my arc: at least 5 %, even with my share unsaid. */
            const dd = helper === 'me' && !mine ? Math.max(5, d ?? 0) : d;
            const hasGauge = (mine || helper !== null) && dd !== null && dd > 0;
            /* Its size is its whole charge, the same for everyone who looks at it. Inside, a disc in
               the carrier's colour is what they do; the ring around it, in the reinforcement's colour,
               is the reinforcement's share -- by AREA: the disc's radius is the whole radius times
               the square root of what the carrier keeps. A ring stays 2.5 px at least, to be seen. */
            const share = c === null || dd === null ? null : mine && helper ? Math.round(c * (100 - s100(dd)) / 100) : helper === 'me' ? Math.round(c * s100(dd) / 100) : null;
            const dia = MINR + (s100(c ?? 20) / 100) * (MAXR - MINR);
            const keep = hasGauge ? Math.min(Math.sqrt(1 - s100(dd) / 100), 1 - 2.5 / (dia * 8)) : 1;
            const facts = [`${fieldName(l, X)} ${x}${urgencyAuto(r) ? ` (${w('auto')})` : ''}`, `${fieldName(l, Y)} ${y}`];
            if (c !== null) facts.push(`${fieldName(l, SIZE)} ${c}${share !== null ? ` · ${w('my-share')} ${share}` : ''}`);
            if (d !== null) facts.push(`${fieldName(l, TINT)} ${d}${hasGauge ? ` → ${helper ? labelFor(helper) : w('nobody-yet')}` : ''}`);
            const late = lateOf(r, done?.id); const calling = callingOf(r, done?.id);
            if (calling) facts.push(`${w(late ? 'late' : 'due-soon')} (${String(r.due).slice(0, 16)})`);
            const gauge = h('button', { type: 'button', class: `binder-dot${hasGauge ? ` has-gauge${helper ? '' : ' gauge-wish'}` : ''}`, 'data-helper': helper, 'data-record': r.id, 'data-fresh': fresh(r) ? '' : null,
                'data-done': done && r.state === done.id ? '' : null, 'aria-haspopup': 'true',
                'aria-label': `${r.title} — ${facts.join(' · ')}`,
                onclick: (e) => {
                    e.stopPropagation();
                    const wrap = e.currentTarget.closest('.binder-dot-wrap');
                    const was = wrap?.classList?.contains?.('open');
                    for (const o of document.querySelectorAll?.('.binder-dot-wrap.open') ?? []) o.classList.remove('open');
                    if (wrap && !was) { wrap.classList?.add?.('open'); pick(r, card); void showTrail(r); } else { clearTrail(); pick(null); }
                },
                /* A mouse over a point: its summary in the panel, for a moment; the one picked comes back after. */
                onpointerenter: (e) => { if (e.pointerType === 'mouse') peek(card); },
                onpointerleave: (e) => { if (e.pointerType === 'mouse') peek(null); } }, h('span', { class: 'binder-dot-fill' }));
            /* "Only my part": my part alone, in gold -- everyone else's is not drawn at all (a disc of
               theirs leaves my ring around nothing; a ring of theirs leaves my disc alone). */
            const paint = (k) => (mxMeOnly && k !== 'me' ? 'transparent' : colorOf(k));
            gauge.style?.setProperty('--c', paint(cat));
            if (mxMeOnly && cat !== 'me') gauge.classList?.add?.('binder-not-mine');
            if (hasGauge) { gauge.style?.setProperty('--pct', String(Math.round(s100(dd)))); gauge.style?.setProperty('--k', `${(keep * 100).toFixed(1)}%`); }
            if (hasGauge && helper) gauge.style?.setProperty('--arc', paint(helper));
            const label = h('span', { class: 'binder-dot-label', lang, 'aria-hidden': 'true' }, r.title);
            const whoDot = h('span', { class: 'binder-who-dot' }); whoDot.style?.setProperty('background', colorOf(cat));
            const card = h('div', { class: 'binder-dot-card' },
                h('div', { class: 'binder-pop-head' }, h('span', { class: 'binder-pop-id' }, `#${r.n}`), h('span', { class: 'binder-pop-t' }, r.title)),
                h('div', { class: 'binder-pop-who' }, whoDot, document.createTextNode(`${labelFor(cat)} · ${stName(r)}`)),
                situation(l, r, { compact: true }) ?? h('div', { class: 'binder-pop-facts' }, facts.join(' · ')),
                calling ? h('div', { class: 'binder-pop-facts' }, `${w(late ? 'late' : 'due-soon')} (${String(r.due).slice(0, 16)})`) : null,
                r.description ? h('p', { class: 'binder-pop-desc' }, snippet(r.description)) : null,
                quickActs(r, l, { comment: () => { open(r); ui.focusNote = true; } }),
                h('button', { type: 'button', class: 'binder-pop-open', onclick: () => open(r) }, w('open-card')));
            /* Late: a soft halo further out than the arc, that calls a few times then stays; a "!" beside. */
            const wrap = h('div', { class: `binder-dot-wrap${calling ? ' binder-calling' : ''}${late ? ' binder-late' : ''}`, 'data-record': r.id, 'data-side': x >= 72 ? 'left' : null },
                calling ? h('span', { class: 'binder-halo', 'aria-hidden': 'true' }) : null, gauge, late ? h('span', { class: 'binder-late-mark', 'aria-hidden': 'true' }, '!') : null, label);
            wrap.style?.setProperty('left', `${x}%`);
            wrap.style?.setProperty('bottom', `${y}%`);
            wrap.style?.setProperty('--dot', `${dia.toFixed(2)}rem`);
            wrap.style?.setProperty('--r', `${(dia / 2).toFixed(3)}rem`);
            return wrap;
        };
        /* THE SIDE PANEL: a point's summary beside the square (below it on a phone), never over the
           points or their path. A mouse over a point shows it for a moment; a tap keeps it. */
        const side = h('aside', { class: 'binder-side', 'aria-live': 'polite' });
        const hint = () => h('p', { class: 'binder-side-hint' }, w('pick-point'));
        let picked = null;
        const pick = (r, el) => { picked = r ? el : null; side.replaceChildren(picked ?? hint()); side.classList?.toggle?.('binder-side-on', Boolean(picked)); };
        const peek = (el) => { side.replaceChildren(el ?? picked ?? hint()); side.classList?.toggle?.('binder-side-on', Boolean(el ?? picked)); };
        pick(null);
        matrixSideClear = () => pick(null);
        const quad = (k, cls) => h('div', { class: `binder-quad ${cls}` }, h('span', {}, w(k)));
        const plot = h('div', { class: 'binder-plot', role: 'group', 'aria-label': `${fieldName(l, X)} · ${fieldName(l, Y)}` },
            quad('q-plan', 'binder-q-tl'), quad('q-do', 'binder-q-tr'), quad('q-later', 'binder-q-bl'), quad('q-delegate', 'binder-q-br'),
            h('div', { class: 'binder-mid-x' }), h('div', { class: 'binder-mid-y' }),
            h('div', { class: 'binder-axis binder-axis-x' }, `${fieldName(l, X)} →`),
            h('div', { class: 'binder-axis binder-axis-y' }, h('span', {}, `${fieldName(l, Y)} →`)),
            h('div', { class: 'binder-plot-empty' }, w('all-hidden')));
        /* Tapped, a card shows its path (#167): faint arrows from where it stood to where it
           stands, the older the fainter. Drawn on the page only, the layer made on first use. */
        const SVG = 'http://www.w3.org/2000/svg';
        let trail = null; let trailFor = null;
        const clearTrail = () => { trailFor = null; trail?.replaceChildren(); };
        const showTrail = async (r) => {
            trailFor = r.id;
            const got = await ask('get', { id: r.id }).catch(() => null);
            if (trailFor !== r.id || !got || !document.createElementNS) return;
            const pts = trailOf(got.history, r);
            const el = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
            if (!trail) {
                trail = el('svg', { class: 'binder-trail', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
                plot.insertBefore(trail, plot.querySelector?.('.binder-dot-wrap') ?? null);
            }
            const head = el('marker', { id: 'binder-trail-head', viewBox: '0 0 6 6', refX: 5, refY: 3, markerWidth: 2.2, markerHeight: 2.2, markerUnits: 'userSpaceOnUse', orient: 'auto' });
            head.append(el('path', { d: 'M0,0 L6,3 L0,6 z' }));
            const defs = el('defs', {}); defs.append(head);
            const kids = [defs]; const n = pts.length;
            for (let i = 1; i < n; i++) {
                const a = { x: pts[i - 1].x, y: 100 - pts[i - 1].y }; const b = { x: pts[i].x, y: 100 - pts[i].y };
                const len = Math.hypot(b.x - a.x, b.y - a.y);
                if (len < 0.5) continue;
                /* Stop short of the point it reaches, so the head is seen, not hidden under it. */
                const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len; const cut = Math.min(3.2, len / 2); const back = Math.min(1, len / 4);
                kids.push(el('line', { x1: a.x + ux * back, y1: a.y + uy * back, x2: b.x - ux * cut, y2: b.y - uy * cut, 'marker-end': 'url(#binder-trail-head)', opacity: (0.3 + 0.5 * (i / (n - 1))).toFixed(2) }));
            }
            for (let i = 0; i < n - 1; i++) kids.push(el('circle', { cx: pts[i].x, cy: 100 - pts[i].y, r: 0.7, opacity: (0.3 + 0.4 * (i / Math.max(1, n - 1))).toFixed(2) }));
            /* Its course (#267), where it goes: its dated points, numbered, joined by a dashed line. */
            const course = courseDays(got.record?.course, got.record?.due);
            if (course.length >= 2) {
                kids.push(el('polyline', { class: 'binder-course-line', points: course.map((c) => `${c.u},${100 - c.i}`).join(' ') }));
                course.forEach((c, k) => {
                    kids.push(el('circle', { class: 'binder-course-key', cx: c.u, cy: 100 - c.i, r: 2.4 }));
                    const t = el('text', { class: 'binder-course-num', x: c.u, y: 100 - c.i + 1.1 }); t.textContent = String(k + 1); kids.push(t);
                    const d = el('text', { class: 'binder-course-date', x: c.u + (c.u > 72 ? -3.4 : 3.4), y: 100 - c.i + 1, 'text-anchor': c.u > 72 ? 'end' : 'start' }); d.textContent = c.day.slice(5).split('-').reverse().join('/'); kids.push(d);
                });
            }
            trail.replaceChildren(...kids);
        };
        matrixTrailClear = clearTrail;
        let dotEls = [];
        const renderDots = () => {
            for (const n of dotEls) n.remove();
            dotEls = [];
            /* The legend filters by colour (#177): a person shown brings along my cards they could
               take (mine faded, their arc plain); a person hidden takes their arc off mine. */
            const helped = (r) => { const hp = helperOf(r); return hp !== null && !mxHide.has(hp); };
            /* "Mine": what I carry only; else a card is shown when its carrier, or its helper, is. */
            /* "I carry" / "Reinforcing": the rest faded -- or, if the person chose so in the legend, hidden. */
            const outOfFocus = (r) => (mxFocus === 'carry' ? ownerCat(r) !== 'me' : mxFocus === 'help' ? helperOf(r) !== 'me' : false);
            const shown = placed.filter((r) => (!mxHide.has(ownerCat(r)) || helped(r)) && (!mxLate || callingOf(r, done?.id)) && !(mxHideOthers && outOfFocus(r))
                && !(mxMeOnly && ownerCat(r) !== 'me' && helperOf(r) !== 'me'));
            /* More than three calling: the halos stay still, or the whole square would blink. */
            plot.classList?.toggle?.('binder-late-many', shown.filter((r) => callingOf(r, done?.id)).length > 3);
            plot.classList?.toggle?.('binder-is-empty', shown.length === 0);
            plot.classList?.toggle?.('binder-gauges-off', !mxRings);
            plot.classList?.toggle?.('binder-names-off', !mxTexts);
            for (const r of shown) {
                const el = dot(r); dotEls.push(el); plot.append(el);
                const hp = helperOf(r);
                /* "I carry" / "Reinforcing": what is not so is faded, never hidden -- I am in on all. */
                const off = outOfFocus(r);
                if (off || mxHide.has(ownerCat(r))) el.classList?.add?.('binder-faint');
                else if (hp !== null && mxHide.has(hp)) el.classList?.add?.('binder-arc-off');
            }
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => placeLabels());
        };
        /* The names, placed around their points by placeNames (above): measured on the page once
           drawn, and again when the square changes size. A name set a little away from its point
           gets a hairline back to it; one with no room anywhere is left to its summary. */
        let leaders = null;
        const placeLabels = () => {
            if (!plot.isConnected || !plot.getBoundingClientRect) return;
            const area = plot.getBoundingClientRect();
            const rel = (b) => ({ left: b.left - area.left, top: b.top - area.top, right: b.right - area.left, bottom: b.bottom - area.top });
            /* Stacked points fanned out first: the names are then placed around where they are seen. */
            for (const wrap of dotEls) wrap.style?.removeProperty?.('translate');
            for (const o of plot.querySelectorAll('.binder-stack')) o.remove();
            {
                const shown = dotEls.filter((wrap) => wrap.querySelector('.binder-dot'));
                const pts = shown.map((wrap) => { const p = wrap.querySelector('.binder-dot').getBoundingClientRect(); return { x: p.left - area.left + p.width / 2, y: p.top - area.top + p.height / 2, r: p.width / 2 }; });
                const { offsets, centres } = spreadOf(pts);
                shown.forEach((wrap, i) => { const o = offsets[i]; if (o.dx || o.dy) wrap.style.setProperty('translate', `${o.dx.toFixed(1)}px ${o.dy.toFixed(1)}px`); });
                for (const c of centres) {
                    const mark = h('span', { class: 'binder-stack', 'aria-hidden': 'true', title: String(c.count) });
                    mark.style.left = `${c.x}px`; mark.style.top = `${c.y}px`;
                    plot.insertBefore(mark, plot.querySelector('.binder-dot-wrap'));
                }
            }
            const items = dotEls.map((wrap) => ({ point: wrap.querySelector('.binder-dot'), label: wrap.querySelector('.binder-dot-label'), left: wrap.dataset?.side === 'left' })).filter((d) => d.point && d.label);
            for (const d of items) { d.label.classList.remove('binder-name-hidden', 'left', 'narrow'); d.label.style.transform = 'none'; }
            const size = (e) => { const b = e.getBoundingClientRect(); return { w: Math.ceil(b.width), h: Math.ceil(b.height) }; };
            const dots = items.map((d) => {
                const p = d.point.getBoundingClientRect(); const wide = size(d.label);
                d.label.classList.add('narrow'); const narrow = size(d.label); d.label.classList.remove('narrow');
                /* A point with an arc reaches 6px further (its ring). */
                return { x: p.left - area.left + p.width / 2, y: p.top - area.top + p.height / 2, r: p.width / 2 + (d.point.closest('.binder-calling') ? 5 : 0), ...wide, narrow: narrow.w < wide.w ? narrow : null, left: d.left };
            });
            const walls = [...plot.querySelectorAll('.binder-quad span')].map((e) => rel(e.getBoundingClientRect()));
            const spots = placeNames(dots, { w: area.width, h: area.height }, walls);
            const SVGNS = 'http://www.w3.org/2000/svg';
            if (!leaders && document.createElementNS) { leaders = document.createElementNS(SVGNS, 'svg'); leaders.setAttribute('class', 'binder-leaders'); leaders.setAttribute('aria-hidden', 'true'); plot.insertBefore(leaders, plot.querySelector('.binder-dot-wrap')); }
            const lines = [];
            items.forEach((d, i) => {
                const s = spots[i]; const o = dots[i];
                if (!s) { d.label.classList.add('binder-name-hidden'); return; }
                const sz = s.narrow ? o.narrow : o;
                d.label.classList.toggle('narrow', s.narrow);
                d.label.style.transform = `translate(${(s.x - o.x).toFixed(1)}px, ${(s.y - o.y).toFixed(1)}px)`;
                d.label.classList.toggle('left', s.x + sz.w / 2 < o.x);
                if (s.lead && leaders) {
                    const ex = Math.max(s.x, Math.min(o.x, s.x + sz.w)); const ey = Math.max(s.y, Math.min(o.y, s.y + sz.h));
                    const len = Math.hypot(ex - o.x, ey - o.y) || 1;
                    const ln = document.createElementNS(SVGNS, 'line');
                    const from = o.r + 1.5; const back = 2;
                    for (const [k, v] of Object.entries({ x1: o.x + (ex - o.x) / len * from, y1: o.y + (ey - o.y) / len * from, x2: ex - (ex - o.x) / len * back, y2: ey - (ey - o.y) / len * back })) ln.setAttribute(k, v.toFixed(1));
                    ln.setAttribute('data-record', d.point.getAttribute('data-record'));
                    if (d.point.closest?.('.binder-dot-wrap')?.classList?.contains?.('binder-faint')) ln.setAttribute('class', 'binder-faint');
                    lines.push(ln);
                }
            });
            leaders?.replaceChildren(...lines);
        };
        if (typeof ResizeObserver === 'function') { let was = 0; new ResizeObserver(([e]) => { const now = Math.round(e.contentRect.width); if (now !== was) { was = now; requestAnimationFrame(() => placeLabels()); } }).observe(plot); }
        /* The legend, built from the categories actually present, each a show/hide toggle; then
           (where any exists) the delegability arcs toggle, and the size key. */
        const legBtns = new Map();
        const legend = h('div', { class: 'binder-legend' });
        const sync = () => { for (const [cat, b] of legBtns) b.setAttribute('aria-pressed', String(!mxHide.has(cat))); if (ringBtn) ringBtn.setAttribute('aria-pressed', String(mxRings)); textBtn.setAttribute('aria-pressed', String(mxTexts)); meOnlyBtn?.setAttribute('aria-pressed', String(mxMeOnly)); for (const [cat, b] of legBtns) b.classList?.toggle?.('binder-leg-grey', mxMeOnly && cat !== 'me'); hideBtn.setAttribute('aria-pressed', String(mxHideOthers)); hideBtn.hidden = mxFocus === 'all'; for (const [f, b] of focusBtns) b.setAttribute('aria-pressed', String(f === mxFocus)); renderDots(); };
        for (const cat of cats) {
            const sw = h('span', { class: 'binder-leg-sw' }); sw.style?.setProperty('background', colorOf(cat));
            const b = h('button', { type: 'button', class: 'binder-leg' }, sw, document.createTextNode(labelFor(cat)));
            b.addEventListener('click', () => { if (mxHide.has(cat)) mxHide.delete(cat); else mxHide.add(cat); sync(); });
            legBtns.set(cat, b); legend.append(b);
        }
        let ringBtn = null;
        if (anyGauge) {
            legend.append(h('span', { class: 'binder-leg-sep' }));
            ringBtn = h('button', { type: 'button', class: 'binder-leg' }, h('span', { class: 'binder-ring-glyph' }), document.createTextNode(w('delegability')));
            ringBtn.addEventListener('click', () => { mxRings = !mxRings; sync(); });
            legend.append(ringBtn);
        }
        /* The names on or off: the square alone, to read the points. */
        legend.append(h('span', { class: 'binder-leg-sep' }));
        const textBtn = h('button', { type: 'button', class: 'binder-leg binder-leg-texts', 'aria-pressed': String(mxTexts) }, h('span', { class: 'binder-texts-glyph', 'aria-hidden': 'true' }, 'Aa'), document.createTextNode(w('mx-texts')));
        textBtn.addEventListener('click', () => { mxTexts = !mxTexts; sync(); });
        legend.append(textBtn);
        /* "Only me": what is mine in gold, the rest in one grey; with "I carry" the discs read, with
           "Reinforcing" the rings. Only where I am among the points. */
        const meOnlyBtn = meId ? h('button', { type: 'button', class: 'binder-leg binder-leg-meonly', 'aria-pressed': String(mxMeOnly) }, h('span', { class: 'binder-meonly-glyph', 'aria-hidden': 'true' }), document.createTextNode(w('mx-me-only'))) : null;
        meOnlyBtn?.addEventListener('click', () => { mxMeOnly = !mxMeOnly; sync(); });
        if (meOnlyBtn) legend.append(meOnlyBtn);
        /* With "I carry" or "Reinforcing": the others faded (the default), or hidden. */
        const hideBtn = h('button', { type: 'button', class: 'binder-leg binder-leg-hide', 'aria-pressed': String(mxHideOthers) }, h('span', { class: 'binder-hide-glyph', 'aria-hidden': 'true' }, '◌'), document.createTextNode(w('mx-hide-others')));
        hideBtn.hidden = mxFocus === 'all';
        hideBtn.addEventListener('click', () => { mxHideOthers = !mxHideOthers; sync(); });
        legend.append(hideBtn);
        /* Late ones (#181): counted; a tap shows only them, again shows all. */
        const lateCount = placed.filter((r) => callingOf(r, done?.id)).length;
        let lateBtn = null;
        if (lateCount) {
            legend.append(h('span', { class: 'binder-leg-sep' }));
            /* A filter, not a show/hide: never struck through; marked while it narrows the square. */
            lateBtn = h('button', { type: 'button', class: 'binder-leg binder-leg-late', 'data-on': mxLate ? 'true' : null }, h('span', { class: 'binder-late-glyph', 'aria-hidden': 'true' }), document.createTextNode(`${w('to-handle')} · ${lateCount}`));
            lateBtn.addEventListener('click', () => { mxLate = !mxLate; if (mxLate) lateBtn.setAttribute('data-on', 'true'); else lateBtn.removeAttribute?.('data-on'); renderDots(); });
            legend.append(lateBtn);
        } else mxLate = false;
        if (soonCount) {
            const soonBtn = h('button', { type: 'button', class: 'binder-leg binder-leg-soon', 'aria-pressed': String(mxSoon) }, document.createTextNode(`▷ ${w('soon')} · ${soonCount}`));
            soonBtn.addEventListener('click', () => { mxSoon = !mxSoon; paint(); });
            legend.append(soonBtn);
        }
        legend.append(h('span', { class: 'binder-size-key' }, h('span', { class: 'binder-sz binder-sz1' }), h('span', { class: 'binder-sz binder-sz2' }), h('span', { class: 'binder-sz binder-sz3' }), document.createTextNode(` ${w('legend-size')}`)));
        /* What to bring forward: all, what I carry, where I am the reinforcement. The rest is
           faded, never hidden -- I am in on every card, and the square says so. */
        const focusBtns = new Map();
        const focusChip = (key, focus) => { const b = h('button', { type: 'button', class: 'binder-chip', 'data-focus': focus, 'aria-pressed': String(mxFocus === focus) }, w(key)); b.addEventListener('click', () => { mxFocus = focus; if (focus === 'all') mxHide = new Set(); sync(); }); focusBtns.set(focus, b); return b; };
        const chips = h('div', { class: 'binder-mx-chips', role: 'group', 'aria-label': w('shortcuts') }, h('span', { class: 'binder-mx-lab' }, w('shortcuts')),
            focusChip('mx-all', 'all'), ...(meId ? [focusChip('mx-carry', 'carry'), focusChip('mx-help', 'help')] : []));
        /* Fullscreen, for reading on a tablet: the real Fullscreen API where it is granted, and in
           every case a CSS cover (position:fixed) so the button always works. Escape or the button
           leaves it (the key is caught below, next to the one that closes a menu). */
        const fsBtn = h('button', { type: 'button', class: 'binder-ghost binder-small binder-fs', 'aria-pressed': 'false', 'aria-label': w('fullscreen'), title: w('fullscreen') }, '⛶');
        /* MOVING (#174): a mode, so a point never moves by accident. In it a point is taken and
           set down -- by finger, pen or mouse -- and its urgency and importance follow it. The
           page is kept still under the finger, the point grows and its values show above it.
           Saved on release; "Undo" stays a few seconds. A tap still opens its summary. */
        const moveBtn = l.access === 'write' ? h('button', { type: 'button', class: 'binder-ghost binder-small binder-move-btn', 'aria-pressed': String(mxMove) }, `✥ ${w('mx-move')}`) : null;
        const note = h('div', { class: 'binder-move-note', role: 'status', 'aria-live': 'polite' });
        note.hidden = true;
        let noteTimer = null;
        /* The note outlives a repaint (a save brings one): kept with its end time. */
        const say = (text, undo, until = Date.now() + 7000) => {
            clearTimeout(noteTimer);
            mxNote = { text, undo, until };
            note.replaceChildren(h('span', {}, text), undo ? h('button', { type: 'button', class: 'binder-ghost binder-small', onclick: () => { note.hidden = true; mxNote = null; undo(); } }, w('undo')) : null);
            note.hidden = false;
            noteTimer = setTimeout(() => { note.hidden = true; mxNote = null; }, Math.max(0, until - Date.now()));
        };
        const setMove = (on) => { mxMove = on; moveBtn?.setAttribute('aria-pressed', String(on)); plot.classList?.toggle?.('binder-moving', on); if (!on) { note.hidden = true; mxNote = null; } };
        moveBtn?.addEventListener('click', () => setMove(!mxMove));
        /* Redraw one point where its record now stands, its name placed again. */
        const redraw = (r) => { const i = dotEls.findIndex((e) => e.getAttribute('data-record') === r.id); if (i < 0) return; const el = dot(r); dotEls[i].replaceWith(el); dotEls[i] = el; placeLabels(); };
        const put = async (r, to, back) => {
            const before = { fields: { ...r.fields }, urgencyFrom: r.urgencyFrom ?? null };
            const wasAuto = urgencyAuto(r);
            r.fields = { ...r.fields, [X]: to.x, [Y]: to.y }; if (wasAuto) r.urgencyFrom = null;
            redraw(r);
            try { await ask('edit', { id: r.id, fields: { [X]: to.x, [Y]: to.y }, ...(wasAuto ? { urgencyFrom: 'none' } : {}) }); } catch { Object.assign(r, before); redraw(r); return; }
            if (back) return;
            say(`${w(wasAuto ? 'mx-moved-hand' : 'mx-moved')} ${fieldName(l, X)} ${to.x} · ${fieldName(l, Y)} ${to.y}`, async () => {
                r.fields = before.fields; r.urgencyFrom = before.urgencyFrom; redraw(r);
                await soft(ask('edit', { id: r.id, fields: { [X]: before.fields[X] ?? null, [Y]: before.fields[Y] ?? null }, ...(wasAuto ? { urgencyFrom: before.urgencyFrom } : {}) }));
            });
        };
        let drag = null; let swallow = false;
        /* tap-ok: a drag past its threshold, its click swallowed; under it a tap, clicked (16-12). */
        plot.addEventListener('pointerdown', (e) => {
            if (!mxMove) return;
            const pt = e.target.closest?.('.binder-dot'); if (!pt) return;
            const r = placed.find((x) => x.id === pt.getAttribute('data-record')); if (!r) return;
            drag = { r, wrap: pt.closest('.binder-dot-wrap'), id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, at: null };
            try { pt.setPointerCapture(e.pointerId); } catch { /* the plot still hears it */ }
        });
        plot.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
            e.preventDefault();
            const a = plot.getBoundingClientRect();
            const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - a.left) / a.width) * 100)));
            const y = Math.round(Math.max(0, Math.min(100, ((a.bottom - e.clientY) / a.height) * 100)));
            if (!drag.moved) { drag.moved = true; drag.wrap.classList.add('binder-dragging'); for (const o of plot.querySelectorAll('.binder-dot-wrap.open')) o.classList.remove('open'); clearTrail(); }
            drag.at = { x, y };
            drag.wrap.style.setProperty('left', `${x}%`); drag.wrap.style.setProperty('bottom', `${y}%`);
            drag.wrap.setAttribute('data-reading', `${fieldName(l, X)} ${x} · ${fieldName(l, Y)} ${y}`);
        });
        const drop = (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            const d = drag; drag = null;
            d.wrap.classList.remove('binder-dragging'); d.wrap.removeAttribute('data-reading');
            if (!d.moved || !d.at) return;
            swallow = true; setTimeout(() => { swallow = false; }, 0);
            if (e.type === 'pointercancel') { redraw(d.r); return; }
            void put(d.r, d.at);
        };
        plot.addEventListener('pointerup', drop); plot.addEventListener('pointercancel', drop);
        plot.addEventListener('click', (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
        const bar = h('div', { class: 'binder-matrix-bar' }, chips, h('span', { class: 'binder-mx-spacer' }), moveBtn, fsBtn);
        const unplaced = rest.length ? h('div', { class: 'binder-unplaced' },
            h('h3', {}, `${w('to-place')} (${rest.length})`),
            h('div', { class: 'binder-unplaced-row' }, rest.map((r) => h('button', { type: 'button', class: 'binder-chip binder-unplaced-chip', 'data-record': r.id, onclick: () => open(r) }, `#${r.n} ${r.title}`)))) : null;
        const nobodys = unowned.length ? h('div', { class: 'binder-unplaced' },
            h('h3', {}, `${w('legend-none')} (${unowned.length})`),
            h('div', { class: 'binder-unplaced-row' }, unowned.map((r) => h('button', { type: 'button', class: 'binder-chip binder-unplaced-chip', 'data-record': r.id, onclick: () => open(r) }, `#${r.n} ${r.title}`)))) : null;
        /* One block, centred: the square with its legend under it, the panel beside (on a phone,
           the panel right under the square, before the legend). */
        const root = h('div', { class: 'binder-matrix' }, bar, note, h('div', { class: 'binder-stage' }, plot, side, legend), unplaced, nobodys);
        setMove(mxMove);
        if (mxNote && mxNote.until > Date.now()) say(mxNote.text, mxNote.undo, mxNote.until);
        const setFs = () => { const on = root.classList?.contains?.('binder-matrix-max') ?? false; fsBtn.textContent = on ? '⤢' : '⛶'; fsBtn.title = on ? w('fullscreen-exit') : w('fullscreen'); fsBtn.setAttribute('aria-pressed', String(on)); if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => placeLabels()); };
        const enter = () => { mxFs = true; root.classList?.add?.('binder-matrix-max'); setFs(); try { root.requestFullscreen?.().catch(() => {}); } catch { /* not granted: the cover stands in */ } };
        const leave = () => { mxFs = false; root.classList?.remove?.('binder-matrix-max'); setFs(); try { if (document.fullscreenElement === root) document.exitFullscreen?.(); } catch { /* already out */ } };
        fsBtn.addEventListener('click', () => ((root.classList?.contains?.('binder-matrix-max') ?? false) ? leave() : enter()));
        root.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('binder-matrix-max')) { mxFs = false; root.classList.remove('binder-matrix-max'); setFs(); } });
        /* Kept across a repaint (a save while moving points): the cover only, the real API asks a gesture. */
        if (mxFs) { root.classList?.add?.('binder-matrix-max'); setFs(); }
        matrixLeave = leave;
        sync();
        return root;
    }

    function newItem(l) {
        const title = h('input', { type: 'text', maxlength: '200', placeholder: w('title'), 'aria-label': w('title') });
        const go = () => { if (!title.value.trim()) return; void soft(ask('add', { list: l.id, title: title.value })).then(() => { ui.mode = 'list'; return refresh(); }); };
        title.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') { ui.mode = 'list'; paint(); } });
        queueMicrotask(() => title.focus());
        return h('div', { class: 'binder-form' }, title,
            h('button', { type: 'button', class: 'binder-primary', onclick: go }, w('create')),
            h('button', { type: 'button', class: 'binder-ghost', onclick: () => { ui.mode = 'list'; paint(); } }, w('cancel')));
    }

    async function newList() {
        const names = await ask('templates', {});
        let chosen = Object.keys(names)[0];
        const title = h('input', { type: 'text', maxlength: '200', placeholder: w('title'), 'aria-label': w('title') });
        const cards = h('div', { class: 'binder-templates' }, Object.entries(names).map(([k, n]) => h('button', { type: 'button', 'data-template': k, 'aria-pressed': String(k === chosen),
            onclick: (e) => { chosen = k; for (const b of cards.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, n[lang] ?? n.en)));
        const go = () => void soft(ask('create-list', { template: chosen, title: title.value, lang })).then((l) => { ui.at = l.id; ui.mode = 'list'; ui.view = null; return refresh(); });
        return h('div', { class: 'binder-page' }, h('h2', {}, w('new-list')), h('p', { class: 'binder-dim' }, w('template')), cards, title,
            h('div', { class: 'binder-actions' }, h('button', { type: 'button', class: 'binder-ghost', onclick: () => { ui.mode = ui.lists.length ? 'list' : 'empty'; paint(); } }, w('cancel')),
                h('button', { type: 'button', class: 'binder-primary', onclick: go }, w('create'))));
    }

    /* A RECORD, WHOLE, read at a glance: its picture, its title, its fields set on
     * one line, its state when it says something, what it is (the description);
     * who and when, when set; what is attached; the notes. What is empty is not
     * shown: one quiet line offers to add it. The rest (fields to change,
     * history, archive, delete) is folded under "more". */
    function record() {
        const { record: r, list: l, history } = ui.record;
        const can = l.access === 'write';
        /* Asked to comment from the matrix: the note field, once drawn. */
        if (ui.focusNote) { ui.focusNote = false; setTimeout(() => { const n = root.querySelector('.binder-record textarea[maxlength="2000"]'); n?.scrollIntoView?.({ block: 'center' }); n?.focus?.(); }, 60); }
        const st = l.states.find((s) => s.id === r.state);
        const g = gateOf(l);
        const set = (what) => { ui.open = what; ui.focus = !!what; paint(); };
        const done = (p) => void soft(p).then(() => { ui.open = null; return refresh(); });
        const later = (fn) => requestAnimationFrame(() => { if (ui.focus) { ui.focus = false; fn(); } });

        const title = h('textarea', { class: 'binder-title', rows: '1', maxlength: '200', readonly: !can, 'aria-label': w('title'), text: r.title, spellcheck: 'false' });
        const grow = () => { title.style.height = 'auto'; title.style.height = `${title.scrollHeight}px`; };
        title.addEventListener('input', grow);
        title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); } if (e.key === 'Escape') { title.value = r.title; title.blur(); } });
        title.addEventListener('change', () => { const t = title.value.replace(/\s+/g, ' ').trim(); if (t && t !== r.title) done(ask('edit', { id: r.id, title: t })); else { title.value = r.title; grow(); } });
        requestAnimationFrame(grow);

        /* The state: one pill; a person changes it from its menu. Past a gate is approving. */
        const pillOf = h('button', { type: 'button', class: 'binder-pill binder-state', 'data-state': r.state, 'data-done': st?.done ? '' : null, 'data-gate': st?.gate ? '' : null,
            'aria-haspopup': 'menu', 'aria-expanded': String(ui.open === 'states'), 'aria-label': `${w('state')}: ${st ? sn(st) : r.state}`, disabled: !can,
            onclick: () => set(ui.open === 'states' ? null : 'states') }, st ? sn(st) : r.state, can ? h('span', { class: 'binder-caret', 'aria-hidden': 'true' }, '▾') : null);
        const menu = ui.open === 'states' ? h('div', { class: 'binder-menu', role: 'menu' }, l.states.map((s) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(s.id === r.state), 'data-state': s.id,
            onclick: () => done(ask('move', { id: r.id, state: s.id })) }, h('span', { class: 'binder-check', 'aria-hidden': 'true' }, s.id === r.state ? '✓' : ''), sn(s)))) : null;
        const approve = g >= 0 && can && approver(l) && !r.approved
            ? h('button', { type: 'button', class: 'binder-primary binder-small', 'data-act': 'approve', onclick: () => done(ask('approve', { id: r.id, yes: true })) }, `✓ ${w('approve')}`) : null;

        /* Its picture, put forward. */
        const cover = coverOf(l, r);
        const coverSrc = cover ? picture(cover.value) : null;
        const hero = coverSrc ? h('img', { class: 'binder-hero', src: coverSrc, alt: r.title }) : null;
        const all = pictures(l, r);
        /* With several pictures, each says whether it is the one put forward, and can become it. */
        const star = (key) => (can && all.length > 1 ? h('button', { type: 'button', class: 'binder-text-btn binder-star', 'data-act': 'cover', 'aria-pressed': String(cover?.key === key),
            onclick: (e) => { e.preventDefault(); done(ask('edit', { id: r.id, cover: cover?.key === key ? '' : key })); } }, `${cover?.key === key ? '★' : '☆'} ${w('cover')}`) : null);

        /* What it is. */
        let about;
        if (ui.open === 'description') {
            const text = h('textarea', { class: 'binder-desc-edit', rows: '5', maxlength: String(DESCRIPTION_MAX), 'aria-label': w('description'), text: ui.draft.description ?? r.description ?? '' });
            text.addEventListener('input', () => { ui.draft.description = text.value; });
            later(() => { text.focus(); text.setSelectionRange(text.value.length, text.value.length); });
            about = h('div', { class: 'binder-desc-form' }, text, h('div', { class: 'binder-actions' },
                h('button', { type: 'button', class: 'binder-primary binder-small', 'data-act': 'save-description', onclick: () => { delete ui.draft.description; done(ask('edit', { id: r.id, description: text.value })); } }, w('save')),
                h('button', { type: 'button', class: 'binder-text-btn', onclick: () => { delete ui.draft.description; set(null); } }, w('cancel'))));
        } else {
            about = r.description ? h('div', { class: 'binder-desc' }, rich(r.description, can ? (text) => done(ask('edit', { id: r.id, description: text })) : null),
                can ? h('button', { type: 'button', class: 'binder-text-btn', 'data-act': 'edit-description', onclick: () => set('description') }, w('edit')) : null) : null;
        }

        /* Who and when, on one line: only what is set. */
        const names = r.owners.map(nameOf).join(', ');
        const whoParts = [names ? h('span', {}, ico('person'), names) : null, r.due ? h('span', { class: late(l, r) ? 'binder-late' : null }, ico('clock'), when(r.due)) : null, lead(r)].filter(Boolean);
        const whoLine = whoParts.length ? h(can ? 'button' : 'div', { type: can ? 'button' : null, class: 'binder-who', 'data-act': 'who', 'aria-expanded': can ? String(ui.open === 'who') : null, onclick: can ? () => set(ui.open === 'who' ? null : 'who') : null },
            whoParts.flatMap((x, i) => (i ? [h('span', { class: 'binder-dot', 'aria-hidden': 'true' }, '·'), x] : [x]))) : null;
        let whoEdit = null;
        if (ui.open === 'who') {
            const day = h('input', { type: 'date', value: r.due?.slice(0, 10) ?? '', 'aria-label': w('due') });
            const hour = h('input', { type: 'time', value: r.due?.slice(11) ?? '', 'aria-label': w('due') });
            /* The lead reminder, offered only once a date is set: none, or a few days before. */
            const remind = r.due ? h('select', { class: 'binder-remind', 'aria-label': w('remind-before'),
                onchange: () => void soft(ask('edit', { id: r.id, remindBefore: remind.value ? Number(remind.value) : 0 })).then(refresh) },
                h('option', { value: '' }, w('no-remind')),
                [1, 3, 7].map((n) => h('option', { value: String(n), selected: r.remindBefore === n ? true : null }, `−${n} ${w('days')}`))) : null;
            /* Recurrence: not recurrent, every so many days, or recurrent with no fixed rhythm.
               On (any rhythm) the card never closes -- a move to done reopens it at the next. */
            const repeat = h('select', { class: 'binder-remind', 'aria-label': w('recurrent'),
                onchange: () => void soft(ask('edit', { id: r.id, repeat: repeat.value })).then(refresh) },
                h('option', { value: '', selected: !r.repeat ? true : null }, w('no-repeat')),
                [7, 14, 30].map((n) => h('option', { value: String(n), selected: r.repeat === n ? true : null }, `↻ ${n} ${w('days')}`)),
                h('option', { value: 'on', selected: r.repeat === true ? true : null }, `↻ ${w('repeat-free')}`));
            /* Its urgency (#168), on a list with a matrix and once it has a due date: set by hand,
               or rising on its own from a start date to the due date. Automatic starts today;
               its start can be moved. */
            const urgency = canMatrix(l) && r.due ? (() => {
                const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
                const from = h('input', { type: 'date', value: r.urgencyFrom?.slice(0, 10) ?? '', 'aria-label': w('urgency-from') });
                from.hidden = !r.urgencyFrom;
                from.addEventListener('change', () => { if (from.value) void soft(ask('edit', { id: r.id, urgencyFrom: from.value })).then(refresh); });
                const mode = h('select', { class: 'binder-remind', 'aria-label': w('urgency'),
                    onchange: () => void soft(ask('edit', { id: r.id, urgencyFrom: mode.value === 'auto' ? (from.value || today()) : 'none' })).then(refresh) },
                    h('option', { value: 'hand', selected: !r.urgencyFrom ? true : null }, w('urgency-hand')),
                    h('option', { value: 'auto', selected: r.urgencyFrom ? true : null }, w('urgency-auto')));
                return h('div', { class: 'binder-form binder-remind-row' }, h('span', { class: 'binder-dim' }, w('urgency')), mode, from);
            })() : null;
            whoEdit = h('div', { class: 'binder-who-edit' },
                people().length ? h('div', { class: 'binder-owners', role: 'group', 'aria-label': w('owners') }, people().map((p) => h('button', { type: 'button', class: 'binder-chip', 'data-owner': p.id,
                    'aria-pressed': String(r.owners.includes(p.id)),
                    onclick: () => void soft(ask('edit', { id: r.id, owners: r.owners.includes(p.id) ? r.owners.filter((x) => x !== p.id) : [...r.owners, p.id] })).then(refresh) }, p.name))) : null,
                h('div', { class: 'binder-form' }, day, hour,
                    h('button', { type: 'button', class: 'binder-primary binder-small', 'data-act': 'save-due', onclick: () => done(ask('edit', { id: r.id, due: day.value ? (hour.value ? `${day.value} ${hour.value}` : day.value) : '' })) }, w('ok'))),
                remind ? h('div', { class: 'binder-form binder-remind-row' }, h('span', { class: 'binder-dim' }, w('remind-before')), remind) : null,
                h('div', { class: 'binder-form binder-remind-row' }, h('span', { class: 'binder-dim' }, w('recurrent')), repeat),
                urgency);
        }

        /* What is attached: an icon and a name; a tap opens it. */
        const openIt = (a) => { if (a.kind === 'record') open({ id: a.ref }); else if (a.kind === 'link') window.open(a.ref, '_blank', 'noopener'); else openAttached?.(a); };
        const nameOfIt = (a) => a.title || (a.kind === 'record' ? ui.data?.records?.find((x) => x.id === a.ref)?.title ?? `#${a.ref}` : a.kind === 'file' ? a.ref.split('/').filter(Boolean).at(-1) ?? a.ref : a.kind === 'mail' ? w('kind-mail') : a.ref);
        let attachForm = null;
        if (can && ui.open === 'attach') {
            const kind = h('select', { 'aria-label': w('attach') }, KINDS.map((k) => h('option', { value: k }, w(`kind-${k}`))));
            /* Another card: picked by its title among this binder's cards, not a number typed (#180). */
            const others = (ui.data?.records ?? []).filter((x) => x.id !== r.id);
            const pickId = `binder-cards-${r.id}`;
            const pick = h('datalist', { id: pickId }, others.map((x) => h('option', { value: `#${x.n} ${x.title}` })));
            const ref = h('input', { type: 'text', placeholder: w('what'), 'aria-label': w('what') });
            const follow = () => {
                if (kind.value === 'record') ref.setAttribute('list', pickId); else ref.removeAttribute?.('list');
                /* A mail: its reference, as the AI has it from Tether (never its number). */
                ref.setAttribute('placeholder', kind.value === 'mail' ? w('mail-ref-hint') : w('what'));
            };
            kind.addEventListener('change', follow);
            later(() => ref.focus());
            const refOf = () => (kind.value === 'record' ? (/^#?(\d+)/.exec(ref.value.trim())?.[1] ?? ref.value.trim()) : ref.value);
            attachForm = h('div', { class: 'binder-form' }, kind, ref, pick,
                h('button', { type: 'button', class: 'binder-primary binder-small', 'data-act': 'attach', onclick: () => { if (ref.value.trim()) done(ask('attach', { id: r.id, kind: kind.value, ref: refOf() })); } }, w('attach')),
                h('button', { type: 'button', class: 'binder-text-btn', onclick: () => set(null) }, w('cancel')));
        }
        const thumb = (a) => { const src = a.kind === 'file' && isPicture(a.ref) ? picture(a.ref) : null; return src ? h('img', { class: 'binder-ic binder-thumb', src, alt: '' }) : h('span', { class: 'binder-ic', 'aria-hidden': 'true' }, ICON[a.kind] ?? '•'); };
        const del = (a) => (can ? h('button', { type: 'button', class: 'binder-x', 'aria-label': `${w('delete')} ${nameOfIt(a)}`, onclick: () => void soft(ask('detach', { id: r.id, what: a.id })).then(refresh) }, '×') : null);
        /* Pictures attached are SEEN, not opened one by one: a gallery of previews. The rest stay a list. */
        const shots = r.attached.filter((a) => a.kind === 'file' && isPicture(a.ref) && picture(a.ref));
        const rest = r.attached.filter((a) => !shots.includes(a));
        const gallery = shots.length ? h('div', { class: 'binder-shots' }, shots.map((a) => h('figure', { class: 'binder-shot' },
            h('button', { type: 'button', class: 'binder-shot-open', title: a.ref, onclick: () => openIt(a) }, h('img', { src: picture(a.ref), alt: nameOfIt(a), loading: 'lazy' })),
            h('figcaption', {}, star(a.id), h('span', { class: 'binder-att-name' }, nameOfIt(a)), del(a))))) : null;
        const attached = r.attached.length || attachForm ? h('section', { class: 'binder-sec' }, h('h3', {}, w('attached')),
            gallery,
            rest.length ? h('ul', { class: 'binder-atts' }, rest.map((a) => h('li', { class: `binder-att${a.kind === 'mail' && !isMailRef(a.ref) ? ' binder-att-old' : ''}`, 'data-kind': a.kind },
                /* An old mail id (kept before references): shown, opened where the page can, said old. */
                h('button', { type: 'button', class: 'binder-link', title: a.kind === 'mail' && !isMailRef(a.ref) ? `${w('kind-mail')} · ${w('mail-old')}` : `${w(`kind-${a.kind}`)} · ${a.kind === 'record' ? `#${a.ref}` : a.ref}`, onclick: () => openIt(a) },
                    thumb(a), h('span', { class: 'binder-att-name' }, nameOfIt(a))),
                del(a)))) : null,
            attachForm ?? (can ? h('button', { type: 'button', class: 'binder-text-btn', 'data-act': 'show-attach', onclick: () => set('attach') }, `+ ${w('attach')}`) : null)) : null;

        /* What is empty, offered in one quiet line: "+ Ajouter : description · échéance · responsable · pièce jointe · champ". */
        const low = (k) => w(k).toLocaleLowerCase(lang);
        const offers = can ? [
            !r.description && ui.open !== 'description' ? ['description', low('description'), () => set('description')] : null,
            !r.due && ui.open !== 'who' ? ['due', low('due'), () => set('who')] : null,
            !r.owners.length && people().length && ui.open !== 'who' ? ['owner', low('owner'), () => set('who')] : null,
            !r.attached.length && ui.open !== 'attach' ? ['attach', low('attachment'), () => set('attach')] : null,
            l.fields.some((f) => r.fields[f.id] === undefined || r.fields[f.id] === '') ? ['fields', low('fields'), () => { ui.more = true; paint(); requestAnimationFrame(() => root.querySelector?.('.binder-fields input')?.focus()); }] : null,
        ].filter(Boolean) : [];
        const addRow = offers.length ? h('div', { class: 'binder-offer' }, h('span', { class: 'binder-dim' }, `+ ${w('add-what')}`),
            offers.flatMap(([act, text, fn], i) => [i ? h('span', { class: 'binder-dot', 'aria-hidden': 'true' }, '·') : null,
                h('button', { type: 'button', class: 'binder-text-btn', 'data-add': act, onclick: fn }, text)])) : null;

        /* Notes: small dated messages, and a box to add one. */
        const note = h('textarea', { rows: '2', placeholder: w('add-note'), 'aria-label': w('add-note'), maxlength: '2000', text: ui.draft.note ?? '' });
        note.addEventListener('input', () => { ui.draft.note = note.value; });
        const notes = r.notes.length || can ? h('section', { class: 'binder-sec' }, r.notes.length ? h('h3', {}, w('notes')) : null,
            r.notes.map((n) => h('div', { class: 'binder-note', 'data-kind': n.by.kind },
                h('div', { class: 'binder-note-by' }, h('b', {}, n.by.name), ` · ${stamp(n.at)}${n.edited ? ` · ${w('edited')}` : ''}`), h('p', {}, n.text))),
            can ? h('div', { class: 'binder-note-add' }, note, h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': 'note',
                onclick: () => { if (note.value.trim()) void soft(ask('note', { id: r.id, text: note.value })).then(() => { delete ui.draft.note; return refresh(); }); } }, w('add'))) : null) : null;

        /* The rest, folded. */
        const field = (f) => {
            const v = r.fields[f.id] ?? '';
            /* A People list's dates are typed as genealogy knows them (1921, about 1850): a text, not a calendar. */
            const input = h('input', { type: f.type === 'date' && !canTree(l) ? 'date' : f.type === 'number' ? 'number' : 'text', value: String(v), disabled: !can, 'aria-label': f.name, 'data-field': f.id,
                ...(f.type === 'date' && canTree(l) ? { placeholder: w('date-hint') } : {}) });
            input.addEventListener('change', () => void soft(ask('edit', { id: r.id, fields: { [f.id]: input.value } })).then(refresh));
            const src = f.type === 'photo' && v ? picture(v) : null;
            return h('label', { class: 'binder-field' }, h('span', {}, f.name), src ? h('img', { src, alt: f.name, class: 'binder-photo' }) : null, input, f.type === 'photo' && v ? star(`field:${f.id}`) : null);
        };
        const stateName = (id) => { const st = l.states.find((s) => s.id === id); return st ? sn(st) : id; };
        const sure = h('span', { class: 'binder-sure', hidden: true }, w('delete-sure'),
            h('button', { type: 'button', class: 'binder-danger binder-small', 'data-act': 'delete-yes', onclick: () => void soft(ask('delete', { id: r.id })).then(() => { ui.record = null; ui.mode = 'list'; return refresh(); }) }, w('delete')),
            h('button', { type: 'button', class: 'binder-text-btn', onclick: () => { sure.hidden = true; } }, w('cancel')));
        const more = h('details', { class: 'binder-more', open: ui.more, ontoggle: (e) => { ui.more = e.currentTarget.open; } }, h('summary', { 'data-act': 'more' }, `⋯ ${w('more')}`),
            l.fields.length ? h('div', { class: 'binder-fields' }, l.fields.filter((f) => f.type !== 'relation' && f.type !== 'dates').map(field)) : null,
            h('div', { class: 'binder-history' }, h('h3', {}, `${w('history')} · ${history.length}`),
                history.slice().reverse().map((x) => h('div', { class: 'binder-log' }, h('time', {}, stamp(x.at)), `${x.by.name} · ${words[`op-${x.op}`] ?? x.op}${x.op === 'move' && x.change ? ` → ${stateName(x.change.to)}` : ''}`))),
            can ? h('div', { class: 'binder-actions' },
                /* The state said nothing, so it is not shown: closing the card is here. */
                !stateShown(l, r) ? h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': 'to-done', onclick: () => done(ask('move', { id: r.id, state: doneOf(l).id })) }, `✓ ${doneOf(l).name}`) : null,
                h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': 'archive', onclick: () => void soft(ask('archive', { id: r.id, restore: !!r.archived })).then(() => { ui.record = null; ui.mode = 'list'; return refresh(); }) }, r.archived ? w('restore') : w('archive')),
                l.grants ? h('button', { type: 'button', class: 'binder-ghost binder-small binder-warn', 'data-act': 'delete', onclick: () => { sure.hidden = false; } }, w('delete')) : null, sure) : null);

        return h('div', { class: 'binder-page binder-record', 'data-record': r.id },
            /* Where it is, kept in sight: the way back (to its binder, or where the person came from), its binder, its number. */
            h('div', { class: 'binder-crumb' }, backButton(ui.from ?? l.title),
                h('span', { class: 'binder-dim binder-where' }, `${ui.from ? `${l.title} · ` : ''}#${r.id}${r.archived ? ` · ${w('archived')}` : ''}`)),
            hero,
            h('header', { class: 'binder-head' }, title, situation(l, r) ? otherFacts(l, r) : factLine(l, r), situation(l, r),
                stateShown(l, r) || approve ? h('div', { class: 'binder-status' }, stateShown(l, r) ? h('div', { class: 'binder-state-wrap binder-pop' }, pillOf, menu) : null, approve) : null),
            canMatrix(l) ? courseEditor(r, l, can) : null,
            quickActs(r, l, { row: true, comment: () => { const n = root.querySelector('.binder-record textarea[maxlength="2000"]'); n?.scrollIntoView?.({ block: 'center' }); n?.focus?.(); } }),
            about,
            familyBox(l, r, ui.record.kin, can), datesBox(l, r, ui.record.kin, can),
            whoLine || whoEdit ? h('div', { class: 'binder-who-wrap' }, whoLine, whoEdit) : null,
            attached, addRow, notes, more);
    }

    /* The way back, a fingertip high: "‹ Batches". */
    const backButton = (text) => h('button', { type: 'button', class: 'binder-back', 'data-act': 'back', 'aria-label': `${w('back')}: ${text}`, onclick: up },
        h('span', { class: 'binder-back-arrow', 'aria-hidden': 'true' }, '‹'), h('span', { class: 'binder-back-text' }, text));

    /* The store's settings, read when its page opens; asked quietly (a keeper without them shows none). */
    async function readSettings() {
        try { const r = await call('settings', {}); ui.settings = r?.ok ? r.data : null; } catch { ui.settings = null; }
        try { const r = await call('templates', {}); ui.templates = r?.ok ? r.data : null; } catch { ui.templates = null; }
        if (ui.mode === 'settings') paint();
    }
    function settings(l) {
        const title = h('input', { type: 'text', value: l.title, 'aria-label': w('title') });
        const states = l.states.map((s) => ({ ...s }));
        const fields = l.fields.map((f) => ({ ...f }));
        const stateRows = h('div', { class: 'binder-rows' });
        const fieldRows = h('div', { class: 'binder-rows' });
        const drawStates = () => stateRows.replaceChildren(...states.map((s, i) => h('div', { class: 'binder-row binder-edit' },
            h('input', { type: 'text', value: s.name, 'aria-label': w('name'), oninput: (e) => { s.name = e.target.value; } }),
            h('label', {}, h('input', { type: 'checkbox', checked: !!s.gate, onchange: (e) => { s.gate = e.target.checked; } }), w('gate')),
            h('label', {}, h('input', { type: 'checkbox', checked: !!s.done, onchange: (e) => { s.done = e.target.checked; } }), w('done')),
            h('button', { type: 'button', class: 'binder-x', 'aria-label': w('delete'), onclick: () => { states.splice(i, 1); drawStates(); } }, '×'))),
        h('button', { type: 'button', class: 'binder-ghost', onclick: () => { states.push({ name: '' }); drawStates(); } }, `+ ${w('add-state')}`));
        const drawFields = () => fieldRows.replaceChildren(...fields.map((f, i) => h('div', { class: 'binder-row binder-edit' },
            h('input', { type: 'text', value: f.name, 'aria-label': w('name'), oninput: (e) => { f.name = e.target.value; } }),
            h('select', { 'aria-label': w('type'), onchange: (e) => { f.type = e.target.value; } }, (canTree(l) ? [...TYPES, 'relation', 'dates'] : TYPES).map((t) => h('option', { value: t, selected: t === f.type }, t))),
            h('button', { type: 'button', class: 'binder-x', 'aria-label': w('delete'), onclick: () => { fields.splice(i, 1); drawFields(); } }, '×'))),
        h('button', { type: 'button', class: 'binder-ghost', onclick: () => { fields.push({ name: '', type: 'text' }); drawFields(); } }, `+ ${w('add-field')}`));
        drawStates(); drawFields();
        const grants = people().filter((p) => p.kind !== 'person').map((p) => {
            const sel = h('select', { 'aria-label': p.name, 'data-grant': p.id }, ['none', 'read', 'write'].map((a) => h('option', { value: a, selected: (l.grants[p.id] ?? 'none') === a }, w(a))));
            sel.addEventListener('change', () => void soft(ask('grant', { list: l.id, to: p.id, access: sel.value === 'none' ? null : sel.value })).then(refresh));
            return h('div', { class: 'binder-row' }, h('span', { class: 'binder-what' }, p.name), sel);
        });
        const sure = h('span', { class: 'binder-sure', hidden: true }, w('delete-list-sure'),
            h('button', { type: 'button', class: 'binder-danger', onclick: () => void soft(ask('delete-list', { list: l.id })).then(() => { ui.mode = 'list'; ui.at = null; return refresh(); }) }, w('delete')),
            h('button', { type: 'button', class: 'binder-ghost', onclick: () => { sure.hidden = true; } }, w('cancel')));
        function agentLists() {
            const n = h('input', { type: 'number', min: '0', max: '50', step: '1', inputmode: 'numeric', value: String(ui.settings.agentLists), 'aria-label': w('agent-lists'), 'data-setting': 'agentLists' });
            n.addEventListener('change', () => void soft(ask('edit-settings', { agentLists: n.value })).then((got) => { if (got) ui.settings = got; paint(); }));
            return n;
        }
        function agentColumns() {
            const c = h('input', { type: 'checkbox', ...(ui.settings.agentColumns ? { checked: true } : {}), 'data-setting': 'agentColumns' });
            c.addEventListener('change', () => void soft(ask('edit-settings', { agentColumns: c.checked })).then((got) => { if (got) ui.settings = got; paint(); }));
            return h('label', { class: 'binder-toggle' }, c, h('span', {}, w('agent-columns')));
        }
        function agentFields() {
            const c = h('input', { type: 'checkbox', ...(ui.settings.agentFields ? { checked: true } : {}), 'data-setting': 'agentFields' });
            c.addEventListener('change', () => void soft(ask('edit-settings', { agentFields: c.checked })).then((got) => { if (got) ui.settings = got; paint(); }));
            return h('label', { class: 'binder-toggle' }, c, h('span', {}, w('agent-fields')));
        }
        /* Give the list another type's shape (its view and fields) in one step,
           keeping every record -- e.g. make it a priorities matrix. Applies at once
           and leaves the settings, so a stale save cannot undo the added fields. */
        const convert = () => {
            if (!ui.templates) return null;
            const sel = h('select', { 'aria-label': w('retype') }, h('option', { value: '' }, '—'),
                ...Object.entries(ui.templates).map(([k, n]) => h('option', { value: k }, n[lang] ?? n.en)));
            const go = () => { const t = sel.value; if (!t) return; void soft(ask('retype', { list: l.id, template: t, lang })).then(() => { ui.mode = 'list'; ui.view = null; return refresh(); }); };
            return h('section', { class: 'binder-box' }, h('h3', {}, w('retype')),
                h('p', { class: 'binder-dim binder-small' }, w('retype-hint')),
                h('div', { class: 'binder-row binder-edit' }, sel, h('button', { type: 'button', class: 'binder-ghost', 'data-act': 'retype', onclick: go }, w('retype-apply'))));
        };
        return h('div', { class: 'binder-page binder-settings' },
            h('div', { class: 'binder-crumb' }, backButton(l.title)),
            h('section', { class: 'binder-box' }, h('h3', {}, w('title')), title),
            h('section', { class: 'binder-box' }, h('h3', {}, w('states')), stateRows),
            h('section', { class: 'binder-box' }, h('h3', {}, w('fields')), fieldRows),
            convert(),
            grants.length ? h('section', { class: 'binder-box' }, h('h3', {}, w('access')), grants) : null,
            ui.settings ? h('section', { class: 'binder-box' }, h('h3', {}, w('agent-lists')), agentLists()) : null,
            ui.settings ? h('section', { class: 'binder-box' }, h('h3', {}, w('agent-columns')), agentColumns()) : null,
            ui.settings ? h('section', { class: 'binder-box' }, h('h3', {}, w('agent-fields')), agentFields()) : null,
            h('div', { class: 'binder-actions' },
                h('button', { type: 'button', class: 'binder-ghost', onclick: () => void soft(ask('archive-list', { list: l.id })).then(() => { ui.mode = 'list'; ui.at = null; return refresh(); }) }, w('archive-list')),
                h('button', { type: 'button', class: 'binder-ghost', onclick: () => { sure.hidden = false; } }, w('delete-list')), sure,
                h('button', { type: 'button', class: 'binder-primary', 'data-act': 'save',
                    onclick: () => void soft(ask('edit-list', { list: l.id, title: title.value, states: states.filter((s) => s.name.trim()), fields: fields.filter((f) => f.name.trim()) })).then(() => { ui.mode = 'list'; return refresh(); }) }, w('save'))));
    }


    /* ---- RELATIONS: the family tree and the circle (18-12) ---- */
    /* Kept across repaints, per list: the layout, who is in the middle, the zoom, the groups hidden. */
    const rel = { list: null, mode: null, focus: null, view: null, hide: new Set(), find: '' };
    const SVG = 'http://www.w3.org/2000/svg';
    const sv = (tag, attrs = {}, text = null) => {
        const e = document.createElementNS ? document.createElementNS(SVG, tag) : document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
        if (text !== null) e.textContent = text;
        return e;
    };
    const px = (el, k, v) => { el.style?.setProperty(k, `${Math.round(v)}px`); return el; };
    /* 19-12 (one-glance review): no colour per family line any more -- a bar on every card and a key of six colours
       made the tree read as a dashboard; the cards are plain, as on a drawing. */
    const cap = (t) => String(t).charAt(0).toLocaleUpperCase(lang) + String(t).slice(1);
    const life = (r) => lifeOf(r, words);
    /* One person on the canvas: a card with its photo, its name, its birth name, its years. */
    function tcard(l, p, { focus = false, big = false, compact = false } = {}) {
        /* Compact: the name and its years, nothing else. */
        const src = compact ? null : imageOf(l, p.r, picture);
        const el = h('div', { class: `binder-tcard${focus ? ' focus' : ''}${big ? ' big' : ''}${compact ? ' compact' : ''}`, 'data-record': p.id ?? p.r.id, title: p.r.fields?.maiden ? `${p.r.title} (${p.r.fields.maiden})` : p.r.title },
            src ? h('img', { src, alt: '', class: 'binder-tcard-photo', loading: 'lazy' }) : null,
            h('span', { class: 'binder-tcard-text' },
                (p.id ?? p.r.id) === meOf() ? h('span', { class: 'binder-tcard-me' }, w('me-tag')) : null,
                h('b', { class: 'binder-tcard-name' }, p.r.title),
                p.r.fields?.maiden && !compact ? h('i', { class: 'binder-tcard-maiden' }, `(${p.r.fields.maiden})`) : null,
                life(p.r) ? h('span', { class: 'binder-tcard-life' }, life(p.r)) : null));
        px(px(el, 'left', p.x), 'top', p.y);
        return el;
    }
    /* THE CANVAS: what is drawn, moved by a finger or a mouse (drag; two fingers or Ctrl+wheel zoom), three
       buttons (−, +, whole). Small enough to fit, it is shown whole and still: nothing to learn. */
    function canvas(key, inner, W, H, { focus = null, onTap, rows = [], fitAll = false, keep = null, box = TREE, tool = null } = {}) {
        /* `rows`: where each generation's row starts, for a big tree to open on whole rows. */
        const vp = h('div', { class: 'binder-tree-vp', 'aria-hidden': 'true' }, inner);
        px(px(inner, 'width', W), 'height', H);
        let v = rel.view?.key === key ? rel.view : null;
        const apply = () => { inner.style?.setProperty('transform', `translate(${v.x}px, ${v.y}px) scale(${v.s})`); hintsFollow(); };
        const clamp = () => { const vw = vp.clientWidth || 360; const vh = vp.clientHeight || 400; const m = 60;
            v.x = Math.min(vw - m, Math.max(m - W * v.s, v.x)); v.y = Math.min(vh - m, Math.max(m - H * v.s, v.y)); };
        /* A tree shown whole stands still (a finger scrolls the page); zoomed in past that, by fingers or by +, a finger
           moves the tree, and back to whole it stands still again (19-12: a pinch zoomed the page, not the tree). */
        let stillS = null; let baseS = null;
        /* Zoomed in past how it opened: a ⤢ in the frame's corner, always in sight, to come back (#645, a phone). */
        const stillCheck = () => { if (stillS !== null) vp.toggleAttribute?.('data-still', v.s <= stillS * 1.001); vp.toggleAttribute?.('data-zoomed', baseS !== null && v.s > baseS * 1.05); };
        const zoomAt = (s, cx, cy) => { const s1 = Math.max(0.25, Math.min(1.6, s)); v.x = cx - (cx - v.x) * (s1 / v.s); v.y = cy - (cy - v.y) * (s1 / v.s); v.s = s1; clamp(); apply(); rel.view = v; stillCheck(); };
        const centreOn = (pt) => { const vw = vp.clientWidth; const vh = vp.clientHeight; v.x = vw / 2 - pt.x * v.s; v.y = vh / 2 - pt.y * v.s;
            /* A big tree opens with the person's parents' generation whole at the top, and no empty band below. */
            let from = pt.y - 3 * box.CH; let own;
            /* A person on the last rows (a grandchild): the frame goes up a row at a time, never a slit with lines into nothing. */
            const tall = () => Math.min(window.innerHeight * 0.72, 760);
            let tops = [];
            /* (A wide screen alone: narrower, the upper rows sit off to the side, the frame would open on an empty band.) */
            const fill = (t, s) => (vw < 1000 || (H - t) * s + 12 >= tall() * 0.8 ? t : Math.min(t, tops.find((y) => (H - y) * s + 12 <= tall()) ?? t));
            if (rows.length) { tops = rows.map((y) => y - 24).sort((a, b) => a - b); own = tops.filter((y) => y <= pt.y).at(-1);
                const t = fill(tops.filter((y) => y < (own ?? -Infinity)).at(-1) ?? own, v.s);
                if (t !== undefined) { from = t; v.y = 6 - t * v.s; const need = (H - t) * v.s + 12; if (need < vh) px(vp, 'height', need); } }
            /* The opening view shows the person, their parents and partner whole (their children too when they fit). */
            if (keep?.must.length) { const L = 8; const R = vw - 8;
                const span = (list) => [Math.min(...list.map((b) => b.x)), Math.max(...list.map((b) => b.x + box.CW))];
                let [x0, x1] = span(keep.must);
                if (keep.more.length) { const [m0, m1] = span([...keep.must, ...keep.more]); if ((R - L) / (m1 - m0) >= Math.min(v.s, 0.72)) [x0, x1] = [m0, m1]; }
                /* Too wide even small (a phone, parents far apart): the person and partner whole, else the person alone. */
                let near = false;
                for (const list of [keep.core ?? [], keep.core?.slice(0, 1) ?? []]) if ((R - L) / (x1 - x0) < 0.55 && list.length) { [x0, x1] = span(list); near = true; }
                const s1 = Math.max(0.55, Math.min(v.s, (R - L) / (x1 - x0)));
                if (s1 !== v.s) { v.s = s1; if (rows.length && from !== undefined) { from = fill(from, v.s); v.y = 6 - from * v.s; const need = (H - from) * v.s + 12; px(vp, 'height', Math.min(Math.max(need, 0), Math.min(window.innerHeight * 0.72, 760))); } }
                v.x = L + (R - L - (x1 - x0) * v.s) / 2 - x0 * v.s;
                /* Parents out of sight: their row is not opened empty; the frame starts just over the person's, lines going up. */
                if (near && own !== undefined) { from = own - 40; v.y = 6 - from * v.s; px(vp, 'height', Math.min((H - from) * v.s + 12, Math.min(window.innerHeight * 0.72, 760))); }
                /* The edges fall between cards where they can: a little slide that cuts fewest, the ones kept whole still whole. */
                const vh2 = vp.clientHeight || vh; const seenNow = (keep.all ?? []).filter((b) => (b.y + box.CH) * v.s + v.y > 0 && b.y * v.s + v.y < vh2);
                const cut = (dx) => seenNow.filter((b) => { const a = b.x * v.s + v.x + dx; const z = a + box.CW * v.s; return (a < L && z > L) || (a < R && z > R); }).length;
                const room = Math.max(0, (R - L - (x1 - x0) * v.s) / 2); let best = 0; let bc = cut(0);
                for (let dx = -Math.min(room, 80); dx <= Math.min(room, 80); dx += 2) { const c = cut(dx); if (c < bc || (c === bc && Math.abs(dx) < Math.abs(best))) { bc = c; best = dx; } }
                v.x += best;
                /* No empty band at the top: the cards in sight (those above sit off to the side, their names in the bar)
                   start near the frame's top, lines going up, and the frame ends under the last row (#645, a phone). */
                const inX = (keep.all ?? []).filter((b) => (b.x + box.CW) * v.s + v.x > 0 && b.x * v.s + v.x < vw);
                if (inX.length) { const top = Math.min(...inX.map((b) => b.y)); const gap = top * v.s + v.y;
                    if (gap > 48 && top <= pt.y) { v.y = 40 - top * v.s; px(vp, 'height', Math.min((H - top) * v.s + 52, Math.min(window.innerHeight * 0.72, 760))); } } }
            clamp(); apply(); hintsMake(); };
        /* KIN OUT OF SIGHT (19-12): the person's parents (and their partner's) above the frame, their children under
           it, named, an arrow pointing where they are; a tap brings them in sight. Made once, at opening (nothing jumps
           while the map moves); a hint fades while those it names are in sight. Outside the frame: it covers nothing. */
        const above = h('div', { class: 'binder-tree-hints above' }); const below = h('div', { class: 'binder-tree-hints below' });
        let hints = [];
        const sightOf = () => { const vw = vp.clientWidth || 360; const vh = vp.clientHeight || 400; const L = 0;
            return (b) => b.x * v.s + v.x >= L - 4 && (b.x + box.CW) * v.s + v.x <= vw + 4 && b.y * v.s + v.y >= -4 && (b.y + box.CH) * v.s + v.y <= vh + 4; };
        /* Where they are: the frame edge that hides them. */
        const arrowTo = (list) => { const vw = vp.clientWidth || 360; const vh = vp.clientHeight || 400; const L = 0;
            const x0 = Math.min(...list.map((b) => b.x * v.s + v.x)); const x1 = Math.max(...list.map((b) => (b.x + box.CW) * v.s + v.x));
            const y0 = Math.min(...list.map((b) => b.y * v.s + v.y)); const y1 = Math.max(...list.map((b) => (b.y + box.CH) * v.s + v.y));
            const hx = x0 < L - 4 ? -1 : x1 > vw + 4 ? 1 : 0; const hy = y0 < -4 ? -1 : y1 > vh + 4 ? 1 : 0;
            return { '-1,-1': '↖', '0,-1': '↑', '1,-1': '↗', '-1,0': '←', '1,0': '→', '-1,1': '↙', '0,1': '↓', '1,1': '↘' }[`${hx},${hy}`] ?? '•'; };
        const hintsMake = (extra = [], only = false) => { above.replaceChildren(); below.replaceChildren(); hints = []; if (!keep) return;
            const seen = sightOf();
            /* The whole tree (only): how many on each side, nothing else -- the person's kin are for the opening. */
            const groups = only ? [] : [...(keep.away ?? []).map((g) => ({ ...g, bar: above })), ...(keep.kids ? [{ ...keep.kids, bar: below }] : [])];
            const vw = vp.clientWidth || 360; const sideOf = (b) => { const c = (b.x + box.CW / 2) * v.s + v.x; return c < vw * 0.3 ? 'l' : c > vw * 0.7 ? 'r' : 'm'; };
            const parts = [...groups.flatMap((g) => ['l', 'm', 'r'].map((sd) => ({ ...g, side: sd, list: g.list.filter((b) => !seen(b) && sideOf(b) === sd) }))), ...extra];
            for (const g of parts) { const list = g.list; if (!list.length) continue;
                const arrow = h('span', { class: 'arr', 'aria-hidden': 'true' }); const names = g.count ?? list.map((b) => b.r.title).join(' · ');
                const el = h('button', { type: 'button', class: `binder-tree-hint ${g.side}`, title: g.title, 'aria-label': `${g.title} : ${names}`,
                    onclick: () => { const vw = vp.clientWidth; const vh = vp.clientHeight;
                        const mx = list.reduce((m, b) => m + b.x + box.CW / 2, 0) / list.length; const my = list.reduce((m, b) => m + b.y + box.CH / 2, 0) / list.length;
                        v.x = vw / 2 - mx * v.s; v.y = vh / 2 - my * v.s; clamp(); apply(); rel.view = v; } }, ...(g.side === 'r' ? [g.label ? h('span', { class: 'lbl' }, g.label) : null, h('span', { class: 'who' }, names), arrow] : [arrow, g.label ? h('span', { class: 'lbl' }, g.label) : null, h('span', { class: 'who' }, names)]));
                el.style?.setProperty('font-size', `${Math.max(10, Math.round(15 * v.s))}px`); /* the cards' own size, as drawn */
                g.bar.append(el); hints.push({ el, arrow, list }); }
            hintsFollow(); };
        function hintsFollow() { if (!hints.length) return; const seen = sightOf();
            for (const x of hints) { const all = x.list.every(seen); x.el.toggleAttribute?.('data-seen', all); if (!all) x.arrow.textContent = arrowTo(x.list); } }
        const fit = () => {
            const vw = vp.clientWidth || 360; const free = Math.min(window.innerHeight * 0.72, 760);
            const keep = 16; /* the zoom buttons are under the frame (19-12: on every screen, over no card) */
            if (fitAll && Math.min(1, (vw - keep) / W) >= 0.72) { vp.toggleAttribute?.('data-still', true); const room = vw - keep; const s1 = Math.min(1, room / W); stillS = s1; v = { key, s: s1, x: 0, y: 0 }; px(vp, 'height', H * s1 + 24); /* whole: every card in sight from the start */ v.x = Math.max(8, (room - W * s1) / 2); v.y = 12; clamp(); apply(); rel.view = v; return; }
            const s = Math.min(1, vw / W, free / H);
            const still = s >= 0.72;
            vp.toggleAttribute?.('data-still', still); stillS = still ? s : null;
            if (still) { px(vp, 'height', H * s + 2); v = { key, s, x: (vw - W * s) / 2, y: 0 }; apply(); rel.view = v; return; }
            const phone = vw < 560;
            /* A small tree, or a circle: opened whole, to the width (a finger zooms in); a big tree: on its person, readable. */
            /* The zoom buttons keep a column of their own on the right: no card under them. */
            v = { key, s: phone ? 0.8 : 0.9, x: 0, y: 0 };
            /* No empty paper under a tree shorter than the screen. */
            px(vp, 'height', Math.min(free, H * v.s + 24));
            if (focus) centreOn(focus); else { v.x = (vw - W * v.s) / 2; v.y = 8; clamp(); apply(); }
            rel.view = v;
        };
        const tools = h('div', { class: 'binder-tree-tools' }, tool,
            h('button', { type: 'button', 'data-act': 'zoom-out', 'aria-label': w('zoom-out'), title: w('zoom-out'), onclick: () => zoomAt(v.s / 1.25, vp.clientWidth / 2, vp.clientHeight / 2) }, '−'),
            h('button', { type: 'button', 'data-act': 'zoom-in', 'aria-label': w('zoom-in'), title: w('zoom-in'), onclick: () => zoomAt(v.s * 1.25, vp.clientWidth / 2, vp.clientHeight / 2) }, '+'),
            h('button', { type: 'button', 'data-act': 'zoom-fit', 'aria-label': w('zoom-fit'), title: w('zoom-fit'), onclick: () => back() }, '⤢'));
        /* THE WHOLE TREE, READABLE (19-12): whole if it stays readable; too big, every generation in height at a size
           one reads, on the person, the rest a slide away. */
        const whole = () => { const vw = vp.clientWidth; const free = Math.min(window.innerHeight * 0.72, 760);
            const sAll = Math.min(1, vw / W, free / H);
            if (sAll >= 0.4) { v.s = sAll; px(vp, 'height', Math.min(free, H * v.s + 24)); v.x = (vw - W * v.s) / 2; v.y = 12; }
            else { v.s = Math.max(0.5, Math.min(1, free / H)); px(vp, 'height', Math.min(free, H * v.s + 24)); v.y = 12;
                /* Slid to where most cards are in sight whole (no empty generation at the top), the person's side first. */
                const all = keep?.all ?? []; const at0 = focus ? vw / 2 - focus.x * v.s : 8; let bx = at0; let bn = -1;
                /* The person stays in sight whole; around them, the slide that shows most people whole. */
                const fx0 = focus ? focus.x - box.CW / 2 : null;
                for (let x = Math.min(8, vw - W * v.s); x <= 8; x += 12) { if (fx0 !== null && (fx0 * v.s + x < 80 || (fx0 + box.CW) * v.s + x > vw - 8)) continue;
                    const n = all.filter((b) => b.x * v.s + x >= 0 && (b.x + box.CW) * v.s + x <= vw).length;
                    if (n > bn || (n === bn && Math.abs(x - at0) < Math.abs(bx - at0))) { bn = n; bx = x; } }
                v.x = all.length ? bx : at0; }
            clamp(); apply();
            /* Not whole: how many more on each side, a tap slides there. */
            const out = (sd) => (keep?.all ?? []).filter((b) => (sd === 'l' ? b.x * v.s + v.x < 0 : (b.x + box.CW) * v.s + v.x > vw));
            hintsMake(['l', 'r'].map((sd) => ({ side: sd, bar: above, list: out(sd), title: w('more-people').replace('{n}', out(sd).length), count: w('more-people').replace('{n}', out(sd).length) })), true);
            rel.view = v; };
        const back = () => { if (stillS !== null) fit(); else whole(); baseS = v.s; stillCheck(); };
        vp.append(h('button', { type: 'button', class: 'binder-tree-back', 'data-act': 'zoom-back', 'aria-label': w('zoom-fit'), title: w('zoom-fit'), onclick: () => back() }, '⤢'));
        const wrap = h('div', { class: 'binder-tree-wrap' }, above, vp, below, tools);
        /* tap-ok: a finger that moves pans, two pinch; a tap without moving opens the card under it. */
        const pts = new Map(); let moved = false; let pinch = null; let downOn = null;
        vp.addEventListener('pointerdown', (e) => { downOn = e.target instanceof Element ? e.target.closest('.binder-tcard') : null;
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (pts.size === 1) moved = false;
            /* Two fingers, still or not: the tree zooms, never the page. */
            if (pts.size === 2 && v) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: v.s }; moved = true; } });
        vp.addEventListener('pointermove', (e) => {
            const p = pts.get(e.pointerId); if (!p || !v) return;
            const dx = e.clientX - p.x; const dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
            if (pts.size >= 2 && pinch) { const [a, b] = [...pts.values()]; const r = vp.getBoundingClientRect(); zoomAt(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return; }
            if (vp.hasAttribute?.('data-still')) { if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 10) moved = true; return; }
            if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) { if (!moved) { try { vp.setPointerCapture(e.pointerId); } catch { /* ok */ } } moved = true; }
            if (moved) { v.x += dx; v.y += dy; clamp(); apply(); rel.view = v; }
        });
        const end = (e) => {
            const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
            if (e.type === 'pointerup' && p && !moved && pts.size === 0) {
                const card = downOn ?? (e.target instanceof Element ? e.target.closest('.binder-tcard') : null);
                if (card) onTap?.(card.dataset.record);
            }
        };
        vp.addEventListener('pointerup', end); vp.addEventListener('pointercancel', end);
        /* tap-ok: two fingers on the tree zoom the tree; Safari would zoom the page whatever touch-action says. */
        for (const t of ['gesturestart', 'gesturechange']) vp.addEventListener(t, (e) => e.preventDefault(), { passive: false });
        vp.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
        vp.addEventListener('wheel', (e) => { if (!v || (vp.hasAttribute?.('data-still') && !(e.ctrlKey || e.metaKey))) return; e.preventDefault(); const r = vp.getBoundingClientRect();
            if (e.ctrlKey || e.metaKey) zoomAt(v.s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top); else { v.x -= e.deltaX; v.y -= e.deltaY; clamp(); apply(); rel.view = v; } }, { passive: false });
        requestAnimationFrame(() => { if (!vp.isConnected) return; if (v && v.key === key) { const vw = vp.clientWidth; const s = Math.min(1, vw / W, Math.min(window.innerHeight * 0.72, 760) / H);
            if (s >= 0.72) fit(); else { px(vp, 'height', Math.min(window.innerHeight * 0.72, 760, H * v.s + 24)); apply(); } } else fit(); if (v) { baseS = v.s; stillCheck(); } });
        return { wrap, centreOn: (pt) => { if (v) centreOn(pt); } };
    }
    /* Who is in the middle (circle) or in sight first (a phone): the card last opened in this list, else the last changed. */
    /* The tree opens on the person reading it, where the list knows their card; else on the card last changed. */
    const meOf = () => ui.data?.list?.me ?? null;
    const focusOf = (records, ids) => (ids.includes(rel.focus) ? rel.focus : ids.includes(meOf()) ? meOf() : [...records].filter((r) => ids.includes(r.id)).sort((a, b) => String(b.changed ?? '').localeCompare(String(a.changed ?? '')))[0]?.id ?? null);
    /* "Centre on…": a name typed, the people it matches; one picked goes in the middle. */
    function finder(records, ids, go) {
        const box2 = h('div', { class: 'binder-tree-find' });
        const out = h('div', { class: 'binder-tree-found', role: 'listbox', 'aria-label': w('centre-on') });
        const input = h('input', { type: 'search', placeholder: `${w('centre-on')}…`, 'aria-label': w('centre-on'), value: rel.find, autocomplete: 'off' });
        const show = () => {
            const q = input.value.trim().toLowerCase(); rel.find = input.value;
            out.replaceChildren(...(q ? records.filter((r) => ids.includes(r.id) && r.title.toLowerCase().includes(q)).slice(0, 5)
                .map((r) => h('button', { type: 'button', role: 'option', class: 'binder-tree-hit', onclick: () => { rel.find = ''; go(r.id); } }, r.title, life(r) ? h('small', {}, ` ${life(r)}`) : null)) : []));
        };
        input.addEventListener('input', show); show();
        box2.append(input, out);
        return box2;
    }
    /* THE TREE, AS A LIST (keyboard, screen reader): each family from its eldest, a couple on one line, its
       children nested; every name opens its card. Hidden from sight until it holds the focus. */
    function outline(l, t) {
        const k = t.kin; const P = new Map(t.people.map((p) => [p.id, p.r])); const done = new Set();
        const btn = (id) => h('button', { type: 'button', class: 'binder-text-btn', onclick: () => open(P.get(id)) }, [P.get(id).title, life(P.get(id))].filter(Boolean).join(', '));
        const item = (id) => {
            done.add(id);
            const partners = k.get(id).partners.filter((q) => P.has(q.id));
            for (const q of partners) done.add(q.id);
            const kids = [...new Set([id, ...partners.map((q) => q.id)].flatMap((x) => k.get(x).children.map((c) => c.id)))].filter((c) => P.has(c) && !done.has(c));
            return h('li', {}, btn(id), ...partners.map((q) => h('span', {}, ` ${w('with')} `, btn(q.id))),
                kids.length ? h('ul', {}, kids.map((c) => (done.has(c) ? null : item(c)))) : null);
        };
        const roots = t.people.filter((p) => !k.get(p.id).parents.length && !k.get(p.id).partners.some((q) => k.get(q.id).parents.length)).sort((a, b) => a.g - b.g || a.x - b.x);
        const lis = []; for (const p of roots) if (!done.has(p.id)) lis.push(item(p.id));
        for (const p of t.people) if (!done.has(p.id)) lis.push(item(p.id));
        return h('nav', { class: 'binder-tree-outline', 'aria-label': w('tree-list') }, h('h3', {}, w('tree-list')), h('ul', {}, lis));
    }
    /* THE DISPLAY STYLE (19-12): Détaillé (cards) or Compact (small boxes, as drawn by hand); a person's choice
       for each binder, kept on this device; Détaillé until they choose -- a big tree only suggests Compact, once. */
    const styleKey = (l, what) => `binder.tree.${what}.${(people() || []).find((p) => p.me)?.id ?? 'me'}.${l.id}`;
    const store = (k2, v2) => { try { if (v2 === undefined) return globalThis.localStorage?.getItem(k2) ?? null; globalThis.localStorage?.setItem(k2, v2); } catch { /* private mode */ } return null; };
    const COMPACT_OFFER = 40;
    function asFamily(l, records) {
        const kin0 = kinship(l, records).k;
        const compact = store(styleKey(l, 'style')) === 'compact';
        const t = treeLayout(l, records, { compact, focus: focusOf(records, [...kin0.keys()].filter((id) => { const v = kin0.get(id); return v.parents.length || v.partners.length || v.children.length || v.sibs.length; })) });
        const { CW, CH, CG, RG } = t.dims;
        const inner = h('div', { class: 'binder-tree-canvas' });
        const svg = sv('svg', { width: t.width, height: t.height, viewBox: `0 0 ${t.width} ${t.height}`, class: 'binder-tree-lines' });
        const at = new Map(t.people.map((p) => [p.id, p]));
        /* No names nor bands for the generations (19-12, the owner's choice): the rows say it alone, as on a drawing. */
        const rows = t.people.length > 12 ? t.gens.map((g) => g.y + 4) : [];
        const midY = (p) => p.y + CH / 2;
        /* The kinds of line drawn, each said once in the key under the tree. */
        const kinds = new Set();
        /* An ended union: the line kept, crossed by two short strokes, as genealogy writes a divorce. */
        const cut = (x, y) => sv('path', { d: `M${x - 5} ${y + 7} L${x - 1} ${y - 7} M${x + 1} ${y + 7} L${x + 5} ${y - 7}`, class: 'bt-cut' });
        for (const c of t.couples) {
            const a = at.get(c.a); const b = at.get(c.b); const y = midY(a);
            /* Ended by a death is no separation: no strokes then. */
            const died = Math.min(...[c.a, c.b].map((id) => Number(/(\d{4})/.exec(String(at.get(id).r.fields?.died ?? ''))?.[1] ?? Infinity)));
            const endY = Number(/(\d{4})/.exec(String(c.link.to ?? ''))?.[1] ?? NaN);
            const end = !!c.link.to && !(died <= endY); const cls = `bt-couple${c.again ? ' again' : ''}`;
            if (c.again) kinds.add('again'); if (end) kinds.add('ended');
            if (c.adjacent) {
                svg.append(sv('line', { x1: a.x + CW, y1: y, x2: b.x, y2: y, class: cls }));
                const mx = (a.x + CW + b.x) / 2;
                const rings = c.link.detail === 'married' || c.link.detail === 'civil';
                /* Left of the rings and of the children's line, which starts in the middle. */
                if (end) svg.append(cut(a.x + CW + (rings ? Math.min(7, (CG / 2 - 10) / 2) : 7), y));
                /* Where the children's line leaves a dashed line, a short plain piece: the joint is not lost in the dashes. */
                if (c.again && !rings) svg.append(sv('line', { x1: mx - 6, y1: y, x2: mx + 6, y2: y, class: 'bt-couple' }));
                if (rings) { kinds.add(c.link.detail);
                    svg.append(sv('circle', { cx: mx - 4, cy: y, r: 6, class: 'bt-ring bt-ring-a' }));
                    if (c.link.detail === 'married') svg.append(sv('circle', { cx: mx + 4, cy: y, r: 6, class: 'bt-ring' }));
                }
                /* The year they married; its end is in the card (a "1973–1978" did not fit between two cards). */
                const when = yearOf(c.link.from, words);
                if (when) svg.append(sv('text', { x: mx, y: y - 13, class: 'bt-when', 'text-anchor': 'middle' }, when));
            } else {
                const top = a.y - 6;
                svg.append(sv('path', { d: `M${a.x + CW / 2} ${a.y} Q${(a.x + b.x + CW) / 2} ${top - 40} ${b.x + CW / 2} ${b.y}`, class: `${cls} bt-arc` }));
                if (end) svg.append(cut((a.x + b.x + CW) / 2, (a.y + top - 40) / 2));
            }
        }
        /* Brothers and sisters whose parents are not known: a dotted bar over them, no line going up. */
        for (const [x, y] of t.sibs ?? []) { const a = at.get(x); const b = at.get(y); if (a.y !== b.y) continue;
            const top = a.y - (compact ? 10 : 14); kinds.add('sibling');
            svg.append(sv('path', { d: `M${a.x + CW / 2} ${a.y} V${top} H${b.x + CW / 2} V${b.y}`, class: 'bt-sib' })); }
        /* Each family's line in its own lane where two would run side by side in one gap; of the orders of the lanes,
           the one where fewest lines cross (a line reaching far above, the short drops under it). */
        const loX = (f) => Math.min(...[...f.parents, ...f.children.map((c) => c.id)].map((id) => at.get(id)?.x ?? Infinity));
        t.families.sort((a, b) => loX(a) - loX(b));
        const gaps = new Map();
        for (const f of t.families) { const ps = f.parents.map((id) => at.get(id)).filter(Boolean); if (!ps.length) continue;
            const ax = ps.reduce((s2, p) => s2 + p.x + CW / 2, 0) / ps.length; const kids = f.children.map((c) => at.get(c.id)?.x + CW / 2).filter(Number.isFinite);
            const xs = [ax, ...kids]; f.span = { ax, kids, lo: Math.min(...xs), hi: Math.max(...xs) };
            const y = ps[0].y; if (!gaps.has(y)) gaps.set(y, []); gaps.get(y).push(f); }
        const crossings = (list) => { let n = 0;
            for (const A of list) for (const B of list) { if (A === B || A.span.hi - A.span.lo < 1) continue;
                const inA = (x) => x > A.span.lo + 1 && x < A.span.hi - 1;
                if (B.lane > A.lane && inA(B.span.ax)) n += 1;
                if (B.lane < A.lane) n += B.span.kids.filter(inA).length; }
            return n; };
        const perms2 = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms2([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
        for (const list of gaps.values()) {
            const groups = []; let hi = -Infinity;
            for (const f of list) { if (f.span.lo < hi - 6 && groups.length) groups.at(-1).push(f); else groups.push([f]); hi = Math.max(hi, f.span.hi); }
            for (const g of groups) {
                g.forEach((f, i) => { f.lane = Math.min(i, 3); });
                if (g.length < 2 || g.length > 4) continue;
                let best = crossings(g); let pick = g;
                for (const o of perms2(g)) { o.forEach((f, i) => { f.lane = i; }); const c = crossings(g); if (c < best) { best = c; pick = o; } }
                pick.forEach((f, i) => { f.lane = i; });
            }
        }
        t.families.forEach((f) => {
            const ps = f.parents.map((id) => at.get(id)).filter(Boolean); if (!ps.length) return;
            const pair = ps.length === 2 && t.couples.some((c) => c.adjacent && [c.a, c.b].sort().join('|') === f.parents.join('|'));
            const ax = ps.reduce((s, p) => s + p.x + CW / 2, 0) / ps.length;
            /* From under the rings, or from the couple's line itself where none is drawn. */
            const link = pair ? t.couples.find((c) => [c.a, c.b].sort().join('|') === f.parents.join('|'))?.link : null;
            const ay = pair ? midY(ps[0]) + (link?.detail === 'married' || link?.detail === 'civil' ? 7 : 0) : Math.max(...ps.map((p) => p.y + CH));
            const bus = ps[0].y + CH + RG * 0.32 + (f.lane ?? 0) * RG * 0.2; const halos = []; const lines = [];
            for (const c of f.children) {
                const ch = at.get(c.id); if (!ch) continue;
                const cx = ch.x + CW / 2; const r = Math.min(10, Math.abs(cx - ax) / 2);
                const turn = cx === ax ? `V${ch.y}` : `V${bus - r} Q${ax} ${bus} ${ax + Math.sign(cx - ax) * r} ${bus} H${cx - Math.sign(cx - ax) * r} Q${cx} ${bus} ${cx} ${bus + r} V${ch.y}`;
                const step = c.detail === 'adoptive' || c.detail === 'step'; if (step) kinds.add('step');
                /* Under each line a halo of paper: where one family's line must cross another's, one passes over, plainly. */
                if (cx !== ax) halos.push(sv('path', { d: `M${ax + Math.sign(cx - ax) * (r + 4)} ${bus} H${cx - Math.sign(cx - ax) * (r + 4)}`, class: 'bt-halo' }));
                lines.push(sv('path', { d: `M${ax} ${ay} ${turn}`, class: `bt-child${step ? ' step' : ''}` }));
            }
            /* A family's halos under all of its own lines: they cut another family's, never a brother's. */
            svg.append(...halos, ...lines);
        });
        const ids = t.people.map((p) => p.id);
        const fid = focusOf(records, ids); const fp = fid ? at.get(fid) : null;
        /* The person in sight first is marked only where the tree is too big to see whole: a small one stays plain. */
        const big = t.people.length > 12;
        inner.append(svg, ...t.people.map((p) => tcard(l, p, { focus: (big || compact) && p.id === fid, compact })));
        /* The partner a person has most children with: the one kept beside them when the screen is narrow. */
        const shared = (q) => kin0.get(q).children.filter((c) => kin0.get(fid).children.some((d) => d.id === c.id)).length;
        const setStyle = (v2) => { store(styleKey(l, 'style'), v2); store(styleKey(l, 'offer'), 'done'); rel.view = null; paint(); };
        const tool = h('div', { class: 'binder-tree-style', role: 'group', 'aria-label': w('tree-style') },
            ['compact', 'detailed'].map((v2) => h('button', { type: 'button', 'data-act': `style-${v2}`, 'aria-pressed': String((v2 === 'compact') === compact), onclick: () => setStyle(v2) }, w(`style-${v2}`))));
        /* A big tree: Compact suggested, once (answered, never again); it never changes by itself. */
        const offer = !compact && t.people.length > COMPACT_OFFER && !store(styleKey(l, 'offer')) ? h('p', { class: 'binder-tree-offer', role: 'status' }, w('compact-offer'),
            h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': 'offer-compact', onclick: () => setStyle('compact') }, w('style-try')),
            h('button', { type: 'button', class: 'binder-text-btn binder-small', 'data-act': 'offer-no', onclick: () => { store(styleKey(l, 'offer'), 'done'); paint(); } }, w('style-no'))) : null;
        const cv = canvas(`family|${l.id}|${compact ? 'c' : 'd'}|${t.width}|${t.height}`, inner, t.width, t.height, { rows, box: t.dims, tool, fitAll: !big, keep: fp ? (() => { const kv = kinship(l, records).k.get(fid); const near = [fid, ...kv.parents.map((e) => e.id), ...kv.partners.map((e) => e.id)];
            return { must: near.map((id) => at.get(id)).filter(Boolean), more: kv.children.map((e) => at.get(e.id)).filter(Boolean),
                core: [fid, ...kv.partners.map((e) => e.id).sort((a, b) => shared(b) - shared(a)).slice(0, 1)].map((id) => at.get(id)).filter(Boolean),
                away: [fid, ...kv.partners.map((e) => e.id).sort((a, b) => shared(b) - shared(a)).slice(0, 1)].map((id) => ({ title: w('parents-of').replace('{name}', records.find((r) => r.id === id)?.title ?? ''),
                    label: w('parents-of').replace('{name}', records.find((r) => r.id === id)?.title ?? ''),
                    list: kin0.get(id).parents.map((e) => at.get(e.id)).filter(Boolean) })),
                kids: { title: w('children-of').replace('{name}', fp.r.title), label: w('children-of').replace('{name}', fp.r.title), list: kv.children.map((e) => at.get(e.id)).filter(Boolean) }, all: t.people }; })() : null, focus: fp ? { x: fp.x + CW / 2, y: fp.y + CH / 2 } : null, onTap: (id) => { rel.focus = id; open(records.find((r) => r.id === id)); } });
        /* THE KEY (19-12): each kind of line in the tree that is not plain, drawn as it is drawn there (a plain couple's
           line and a child's go without saying). */
        const key = (kind) => { const k2 = sv('svg', { width: 34, height: 14, viewBox: '0 0 34 14', class: 'bt-key', 'aria-hidden': 'true' });
            if (kind === 'sibling') k2.append(sv('line', { x1: 2, y1: 7, x2: 32, y2: 7, class: 'bt-sib' }));
            else if (kind === 'step') k2.append(sv('line', { x1: 1, y1: 7, x2: 33, y2: 7, class: 'bt-child step' }));
            else { k2.append(sv('line', { x1: 1, y1: 7, x2: 33, y2: 7, class: `bt-couple${kind === 'again' ? ' again' : ''}` })); if (kind === 'ended') k2.append(cut(17, 7));
                if (kind === 'married' || kind === 'civil') { k2.append(sv('circle', { cx: 13, cy: 7, r: 5.5, class: 'bt-ring bt-ring-a' })); if (kind === 'married') k2.append(sv('circle', { cx: 21, cy: 7, r: 5.5, class: 'bt-ring' })); } }
            return h('span', {}, k2, w(`legend-${kind}`)); };
        /* The rings are said only along with another kind: alone, a tree needs no key. */
        const odd = ['again', 'ended', 'step', 'sibling'].filter((x) => kinds.has(x));
        const shown = odd.length ? [...['married', 'civil'].filter((x) => kinds.has(x)), ...odd] : [];
        /* On a phone the key is folded (a tap opens it): the tree first. */
        const legend = shown.length ? h('details', { class: 'binder-tree-key', ...((globalThis.innerWidth ?? 1000) >= 600 ? { open: '' } : {}) },
            h('summary', {}, w('legend-lines')), h('p', { class: 'binder-tree-legend' }, shown.map(key))) : null;
        /* FRIENDS APART (19-12): someone outside the tree with a link (a friend, a neighbour) is not a relative waiting
           for a place: their own group, by what they are, folded on a phone; only the others are "not placed yet". */
        const chip = (r) => h('button', { type: 'button', class: 'binder-chip binder-unplaced-chip', onclick: () => open(r) }, r.title);
        const byLabel = new Map(); const lone = [];
        for (const r of t.unplaced) { const lb = kin0.get(r.id)?.links.find((e) => e.label)?.label ?? (kin0.get(r.id)?.links.length ? '—' : null);
            if (lb === null) lone.push(r); else { const key2 = cap(lb); if (!byLabel.has(key2)) byLabel.set(key2, []); byLabel.get(key2).push(r); } }
        const friendsN = t.unplaced.length - lone.length;
        const friends = friendsN ? h('details', { class: 'binder-tree-friends binder-tree-aside', ...((globalThis.innerWidth ?? 1000) >= 600 ? { open: '' } : {}) },
            h('summary', {}, `${w('friends-group')} · ${friendsN}`),
            [...byLabel].map(([lb, list]) => h('div', { class: 'binder-friends-row' }, h('span', { class: 'binder-kin-name' }, lb), h('div', { class: 'binder-unplaced-row' }, list.map(chip))))) : null;
        const aside = lone.length ? h('section', { class: 'binder-unplaced binder-tree-aside' }, h('h3', {}, `${w('not-placed')} · ${lone.length}`),
            h('div', { class: 'binder-unplaced-row' }, lone.map(chip)),
            h('p', { class: 'binder-dim binder-small' }, w('not-placed-hint'))) : null;
        if (!t.people.length) return h('div', { class: 'binder-tree' }, h('p', { class: 'binder-tree-empty' }, w('tree-empty')), aside);
        return h('div', { class: 'binder-tree' }, top2(big ? finder(records, ids, (id) => { rel.focus = id; rel.view = null; paint(); }) : null),
            big && fp ? h('p', { class: 'binder-tree-centre' }, `${w('centred-on')} `, h('button', { type: 'button', class: 'binder-text-btn', onclick: () => open(fp.r) }, fp.r.title)) : null,
            cv.wrap, offer, legend, outline(l, t), friends, aside);
    }
    const groupName = (g) => cap(g.startsWith('label:') ? g.slice(6) : w(g === 'partners' ? 'partner' : g));
    function asCircle(l, records) {
        const { CW, CH } = TREE;
        const { k } = kinship(l, records);
        const ids = records.filter((r) => !r.archived).map((r) => r.id);
        const linked = ids.filter((id) => { const v = k.get(id); return v.parents.length || v.partners.length || v.children.length || v.links.length || v.sibs.length; });
        const centre = focusOf(records, linked.length ? linked : ids);
        if (!centre) return h('div', { class: 'binder-tree' }, h('p', { class: 'binder-tree-empty' }, w('tree-empty')));
        /* Wide enough for the chart at a readable size: the chart; else the rows, fitted to the width (19-12). */
        const rw = root.clientWidth || globalThis.innerWidth || 1200; const room = rw - 40;
        const wide = circleLayout(l, records, centre, { hide: rel.hide });
        const c = wide && room / wide.width < 0.72 ? circleLayout(l, records, centre, { hide: rel.hide, perRow: Math.max(1, Math.floor((room / 0.72 - 36 + 26) / (TREE.CW + 26))) }) : wide;
        const inner = h('div', { class: 'binder-tree-canvas' });
        const svg = sv('svg', { width: c.width, height: c.height, viewBox: `0 0 ${c.width} ${c.height}`, class: 'binder-tree-lines' });
        const cx = c.center.x + CW / 2; const cy = c.center.y + CH / 2;
        const v = k.get(centre);
        for (const p of c.people) {
            const px0 = p.x + CW / 2; const py0 = p.y + CH / 2;
            let d;
            /* Stacked: family rows down a trunk on the left, other links (dotted) down their own on the right. */
            if (c.stacked && p.group !== 'parents') d = `M${cx} ${c.center.y + CH} V${c.center.y + CH + 18} H${p.group.startsWith('label:') ? c.trunk2 : c.trunk} V${p.y - 30} H${px0} V${p.y}`;
            else if (p.group === 'parents') d = `M${cx} ${c.center.y} V${c.center.y - 30} H${px0} V${p.y + CH}`;
            else if (p.group === 'children') d = `M${cx} ${c.center.y + CH} V${p.y - 30} H${px0} V${p.y}`;
            else if (p.group === 'siblings' || p.group === 'partners') d = `M${p.group === 'siblings' ? c.center.x : c.center.x + CW} ${cy} H${p.group === 'siblings' ? p.x + CW : p.x}`;
            else { /* Round the children's row, never across a card: down, out to the left of everyone, down, in. */
                const left = Math.min(...c.people.filter((q) => !q.group.startsWith('label:') && q.group !== 'parents').map((q) => q.x), c.center.x) - 18;
                d = `M${cx} ${c.center.y + CH} V${c.center.y + CH + 18} H${left} V${p.y - 18} H${px0} V${p.y}`; }
            const step = p.group === 'parents' ? v.parents.find((e) => e.id === p.id)?.detail : p.group === 'children' ? v.children.find((e) => e.id === p.id)?.detail : null;
            svg.append(sv('path', { d, class: `bt-child${p.group.startsWith('label:') ? ' bt-other' : ''}${step === 'adoptive' || step === 'step' ? ' step' : ''}` }));
            if (c.stacked && p.group === 'partners' && v.partners.find((x) => x.id === p.id)?.detail === 'married') svg.append(sv('circle', { cx: px0 - 4, cy: p.y - 14, r: 6, class: 'bt-ring bt-ring-a' }), sv('circle', { cx: px0 + 4, cy: p.y - 14, r: 6, class: 'bt-ring' }));
            if (!c.stacked && p.group === 'partners') { const e = v.partners.find((x) => x.id === p.id); if (e?.detail === 'married') { const mx = p.x - 23 - (p.x - c.center.x - CW - 46) / 2; svg.append(sv('circle', { cx: mx - 4, cy, r: 6, class: 'bt-ring bt-ring-a' }), sv('circle', { cx: mx + 4, cy, r: 6, class: 'bt-ring' })); } }
        }
        for (const lb of c.labels) svg.append(sv('text', { x: lb.x + 4, y: lb.y, class: 'bt-when bt-glabel' }, groupName(lb.group)));
        inner.append(svg, tcard(l, { ...c.center }, { focus: true }), ...c.people.map((p) => tcard(l, p)));
        const go = (id) => { rel.focus = id; rel.view = null; paint(); };
        const cv = canvas(`circle|${l.id}|${centre}|${c.width}|${c.height}|${[...rel.hide].join(',')}`, inner, c.width, c.height, { fitAll: true, focus: { x: cx, y: cy }, onTap: (id) => (id === centre ? open(records.find((r) => r.id === id)) : go(id)) });
        const chips = c.groups.length > 1 ? h('div', { class: 'binder-tree-chips', role: 'group', 'aria-label': w('show-links') }, c.groups.map((g) => h('button', { type: 'button', class: 'binder-chip', 'aria-pressed': String(!g.hidden),
            onclick: () => { if (rel.hide.has(g.group)) rel.hide.delete(g.group); else rel.hide.add(g.group); rel.view = null; paint(); } }, `${groupName(g.group)} · ${g.count}`))) : null;
        const P = new Map(records.map((r) => [r.id, r]));
        const list = h('nav', { class: 'binder-tree-outline', 'aria-label': w('tree-list') }, h('h3', {}, P.get(centre).title),
            h('ul', {}, c.groups.map((g) => h('li', {}, `${groupName(g.group)} : `, ...c.people.filter((p) => p.group === g.group).map((p) => h('button', { type: 'button', class: 'binder-text-btn', onclick: () => go(p.id) }, p.r.title))))));
        return h('div', { class: 'binder-tree' }, top2(linked.length > 8 ? finder(records, linked, go) : null),
            h('p', { class: 'binder-tree-centre' }, `${w('centred-on')} `, h('button', { type: 'button', class: 'binder-text-btn', onclick: () => open(P.get(centre)) }, P.get(centre).title), life(P.get(centre)) ? h('span', { class: 'binder-dim' }, ` · ${life(P.get(centre))}`) : null),
            chips, cv.wrap, list, c.people.length ? null : h('p', { class: 'binder-dim binder-small' }, w('not-placed-hint')));
    }
    /* The search of a view, put by the view on the row of the Family / Circle switch. */
    let head = null;
    const top2 = (el) => { head = el; return null; };
    function asRelations(l, records) {
        if (rel.list !== l.id) { rel.list = l.id; rel.mode = null; rel.focus = null; rel.view = null; rel.hide = new Set(); rel.find = ''; }
        const hasParents = records.some((r) => Array.isArray(r.fields?.parents) && r.fields.parents.length);
        const mode = rel.mode ?? (hasParents ? 'family' : 'circle');
        const toggle = h('div', { class: 'binder-seg binder-tree-mode', role: 'group', 'aria-label': w('relations') }, ['family', 'circle'].map((m) => h('button', { type: 'button', 'aria-pressed': String(m === mode), 'data-mode': m,
            onclick: () => { rel.mode = m; rel.view = null; paint(); } }, w(`layout-${m}`))));
        head = null;
        const body = mode === 'family' ? asFamily(l, records) : asCircle(l, records);
        return h('div', { class: 'binder-relations' }, h('div', { class: 'binder-tree-head' }, toggle, head), body);
    }

    /* ---- A PERSON'S CARD: their family and their dates (18-12) ---- */
    /* A day as a person reads it: "4 March 1921", "about 1850", "1921". */
    const dayText = (v) => {
        const m = /^(?:(about|before|after) )?(.+)$/.exec(String(v ?? '')); if (!m) return String(v ?? '');
        let d = m[2];
        if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { try { d = new Date(`${d}T00:00:00`).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }); } catch { /* as typed */ } }
        return m[1] ? `${w(m[1])} ${d}` : d;
    };
    /* Labels offered for a free link, and the other side of those that have one. */
    const LABELS = ['friend', 'godparent', 'colleague', 'neighbour', 'guardian'];
    const BACK = { godparent: 'godchild', guardian: 'ward' };
    const UNDO_MS = 10_000;
    function familyBox(l, r, kin, can) {
        if (!canTree(l) || !kin) return null;
        const others = (ui.data?.list?.id === l.id ? ui.data.records : []).filter((x) => x.id !== r.id && !x.archived);
        const ask2 = (op, args) => void soft(ask(op, { list: l.id, ...args })).then(() => { ui.open = null; return refresh(); });
        const detailWord = (e) => [e.detail ? w(`d-${e.detail}`) : '', [yearOf(e.from, words), yearOf(e.to, words)].filter(Boolean).join('–')].filter(Boolean).join(' · ');
        /* Every link between the two, as it was: what "Undo" gives back after a ×. */
        const again = (id) => [
            ...kin.parents.filter((e) => e.id === id).map((e) => ({ from: id, kind: 'parent', to: r.id, ...(e.detail ? { detail: e.detail } : {}) })),
            ...kin.children.filter((e) => e.id === id).map((e) => ({ from: r.id, kind: 'parent', to: id, ...(e.detail ? { detail: e.detail } : {}) })),
            ...kin.partners.filter((e) => e.id === id).map((e) => ({ from: r.id, kind: 'partner', to: id, ...(e.detail ? { detail: e.detail } : {}), ...(e.from ? { since: e.from } : {}), ...(e.to ? { until: e.to } : {}) })),
            ...kin.siblings.filter((e) => e.id === id && e.kept).map(() => ({ from: r.id, kind: 'sibling', to: id })),
            ...kin.links.filter((e) => e.id === id).map((e) => ({ from: r.id, kind: 'other', to: id, label: e.own ?? e.label, ...(e.back ? { back: e.back } : {}) })),
            ...kin.linkedFrom.filter((e) => e.id === id).map((e) => ({ from: id, kind: 'other', to: r.id, label: e.label, ...(e.back ? { back: e.back } : {}) }))];
        const unlink = (e, key) => { const redo = again(e.id); void soft(ask('unlink', { list: l.id, from: r.id, to: e.id })).then(() => { ui.open = null; const u = { card: r.id, row: key, title: e.title, redo, at: Date.now() }; ui.undo = u;
            /* The undo stays ten seconds, its bar shrinking to show it, then gets out of the way of the card (19-12, #645). */
            const t = setTimeout(() => { if (alive && ui.undo === u) { ui.undo = null; paint(); } }, UNDO_MS); t?.unref?.(); return refresh(); }); };
        const chip = (e, { off = true, row = '', key = '' } = {}) => h('span', { class: 'binder-kin' },
            h('button', { type: 'button', class: 'binder-text-btn', onclick: () => void openRecord(e.id, { from: r.title }) }, e.title),
            detailWord(e) ? h('small', { class: 'binder-dim' }, ` ${detailWord(e)}`) : null,
            can && off ? h('button', { type: 'button', class: 'binder-kin-off', 'aria-label': `${w('unlink')} · ${row}: ${e.title}`, title: w('unlink'), onclick: () => unlink(e, key) }, '×') : null);
        /* Its bar goes on where it was across a repaint (a negative delay: the time already gone). */
        const undo = ui.undo?.card === r.id ? h('p', { class: 'binder-kin-undo', role: 'status' },
            h('span', { class: 'binder-kin-undo-bar', 'aria-hidden': 'true', style: `animation-duration: ${UNDO_MS}ms; animation-delay: -${Math.min(UNDO_MS, Date.now() - (ui.undo.at ?? Date.now()))}ms` }),
            `${w('unlinked')} : ${ui.undo.title} `,
            h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': 'undo-unlink', onclick: () => { const u = ui.undo; ui.undo = null;
                void soft(u.redo.reduce((p, a) => p.then(() => ask('link', { list: l.id, ...a })), Promise.resolve())).then(refresh); } }, w('undo'))) : null;
        /* The picker: a name searched among the cards of this list; the kind of link said before. */
        const picker = (row) => {
            const q = h('input', { type: 'search', placeholder: w('search-person'), 'aria-label': w('search-person'), autocomplete: 'off' });
            const detail = row === 'parents' ? h('select', { 'aria-label': w('kind') }, ['', 'biological', 'adoptive', 'step'].map((d) => h('option', { value: d }, d ? w(`d-${d}`) : '—')))
                : row === 'partners' ? h('select', { 'aria-label': w('kind') }, ['married', 'civil', 'partner'].map((d) => h('option', { value: d }, w(`d-${d}`)))) : null;
            const since = row === 'partners' ? h('input', { type: 'text', inputmode: 'numeric', placeholder: w('since'), 'aria-label': w('since'), size: '10' }) : null;
            const used = [...new Set([...LABELS.map((x) => w(`lbl-${x}`)), ...(ui.data?.records ?? []).flatMap((x) => Object.values(x.fields ?? {}).filter(Array.isArray).flat().map((e) => e?.label).filter(Boolean))])];
            const dl = row === 'links' ? h('datalist', { id: `binder-labels-${r.id}` }, used.map((x) => h('option', { value: x }))) : null;
            const label = row === 'links' ? h('input', { type: 'text', list: `binder-labels-${r.id}`, placeholder: w('link-label'), 'aria-label': w('link-label'), maxlength: '40' }) : null;
            const found = h('div', { class: 'binder-kin-found', role: 'listbox', 'aria-label': w('choose-person') });
            const choose = (o) => {
                if (row === 'parents') return ask2('link', { from: o.id, kind: 'parent', to: r.id, ...(detail.value ? { detail: detail.value } : {}) });
                if (row === 'children') return ask2('link', { from: r.id, kind: 'parent', to: o.id });
                if (row === 'siblings') return ask2('link', { from: r.id, kind: 'sibling', to: o.id });
                if (row === 'partners') return ask2('link', { from: r.id, kind: 'partner', to: o.id, detail: detail.value, ...(since.value.trim() ? { since: since.value.trim() } : {}) });
                const lb = label.value.trim(); if (!lb) { label.focus(); return; }
                const key = LABELS.find((x) => w(`lbl-${x}`).toLowerCase() === lb.toLowerCase());
                return ask2('link', { from: o.id, kind: 'other', to: r.id, label: lb, ...(key && BACK[key] ? { back: w(`lbl-${BACK[key]}`) } : {}) });
            };
            const show = () => { const t = q.value.trim().toLowerCase();
                found.replaceChildren(...others.filter((o) => !t || o.title.toLowerCase().includes(t)).slice(0, 8).map((o) => h('button', { type: 'button', role: 'option', class: 'binder-chip', onclick: () => choose(o) }, o.title, lifeOf(o, words) ? h('small', {}, ` ${lifeOf(o, words)}`) : null))); };
            q.addEventListener('input', show); show();
            requestAnimationFrame(() => q.focus?.());
            return h('div', { class: 'binder-kin-pick' }, h('div', { class: 'binder-row binder-edit' }, detail, since, label, dl), q, found,
                h('button', { type: 'button', class: 'binder-text-btn binder-small', onclick: () => { ui.open = null; paint(); } }, w('cancel')));
        };
        let placed = false;
        const row = (key, name, list, { add = true, off = true } = {}) => {
            if (!list.length && !(can && add)) return null;
            const open1 = ui.open === `pick:${key}`;
            return h('div', { class: 'binder-kin-row', 'data-kin': key }, h('span', { class: 'binder-kin-name' }, name),
                h('div', { class: 'binder-kin-list' }, list.map((e) => chip(e, { off: off && (key !== 'siblings' || !!e.kept), row: name, key })),
                    can && add && !open1 ? h('button', { type: 'button', class: 'binder-kin-add', 'data-act': `pick-${key}`, 'aria-label': `${name || w('linked-people')}: ${w('choose-person')}`, title: w('choose-person'), onclick: () => { ui.open = `pick:${key}`; paint(); } }, list.length ? '+' : `+ ${w('choose-person')}`) : null),
                open1 ? picker(key) : null,
                /* #645: the undo where the finger just was, in its row -- over nothing, never a box over the card. */
                ui.undo?.row === key ? (placed = true, undo) : null);
        };
        const groups = new Map();
        for (const e of [...kin.links, ...kin.linkedFrom]) { const lb = e.label || '—'; if (!groups.has(lb)) groups.set(lb, []); groups.get(lb).push(e); }
        /* "This is me": the reader says which card is them (for them alone). */
        const mine = (ui.data?.list?.id === l.id ? ui.data.list.me : l.me) === r.id;
        const setMe = (card) => void soft(ask('me', { list: l.id, ...(card ? { card } : {}) })).then(refresh);
        const meRow = h('p', { class: 'binder-kin-me' },
            h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': mine ? 'not-me' : 'is-me', 'aria-pressed': String(mine), onclick: () => setMe(mine ? null : r.id) }, w(mine ? 'not-me' : 'is-me')),
            h('span', { class: 'binder-kin-me-hint' }, w('me-private')));
        const fam = [row('parents', w('parents'), kin.parents),
            row('partners', w('partner'), kin.partners),
            row('children', w('children'), kin.children),
            /* Brothers and sisters come from the parents; one whose parents are not known is linked here. */
            kin.siblings.length || !kin.parents.length ? row('siblings', w('siblings'), kin.siblings) : null];
        const linked = [...[...groups].map(([lb, list]) => row(`g:${lb}`, cap(lb), list, { add: false })),
            row('links', groups.size ? '' : w('none-yet'), [], { add: true })];
        /* Its row gone with the last of it (a group of one): the undo where that group was, under the heading. */
        return h('section', { class: 'binder-sec binder-kin-box' }, h('h3', {}, w('family')), meRow, ...fam,
            h('h3', { class: 'binder-kin-h' }, w('linked-people')), placed ? null : undo, ...linked);
    }
    function datesBox(l, r, kin, can) {
        if (!canTree(l)) return null;
        const df = l.fields.find((f) => f.type === 'dates');
        const rows = [];
        if (r.fields?.born) rows.push({ day: r.fields.born, label: l.fields.find((f) => f.id === 'born')?.name ?? w('born') });
        for (const p of kin?.partners ?? []) { if (p.from) rows.push({ day: p.from, label: `${w(p.detail === 'married' ? 'wedding' : 'union')} · ${p.title}` }); if (p.to) rows.push({ day: p.to, label: `${w('union-end')} · ${p.title}` }); }
        if (r.fields?.died) rows.push({ day: r.fields.died, label: l.fields.find((f) => f.id === 'died')?.name ?? w('died') });
        for (const d of df && Array.isArray(r.fields?.[df.id]) ? r.fields[df.id] : []) rows.push({ ...d, own: true });
        rows.sort((a, b) => String(a.day).replace(/^[a-z]+ /, '').localeCompare(String(b.day).replace(/^[a-z]+ /, '')));
        if (!rows.length && !can) return null;
        const day = h('input', { type: 'text', placeholder: w('date-hint'), 'aria-label': w('date'), size: '14' });
        const what = h('input', { type: 'text', placeholder: w('date-what'), 'aria-label': w('date-what'), maxlength: '80' });
        const add = () => { if (!day.value.trim() || !what.value.trim()) return; void soft(ask('date', { list: l.id, card: r.id, day: day.value.trim(), label: what.value.trim() })).then(refresh); };
        return h('section', { class: 'binder-sec binder-dates' }, h('h3', {}, w('key-dates')),
            rows.length ? h('ul', { class: 'binder-dates-list' }, rows.map((d) => h('li', {}, h('time', {}, dayText(d.day)), ` ${d.label}`,
                can && d.own ? h('button', { type: 'button', class: 'binder-kin-off', 'aria-label': `${w('remove')}: ${d.label}`, title: w('remove'), onclick: () => void soft(ask('date', { list: l.id, card: r.id, day: d.day, label: d.label, remove: true })).then(refresh) }, '×') : null))) : null,
            can ? h('div', { class: 'binder-row binder-edit binder-dates-add' }, day, what, h('button', { type: 'button', class: 'binder-ghost binder-small', 'data-act': 'add-date', onclick: add }, w('add'))) : null);
    }

    async function paint() {
        if (!alive) return;
        const parts = [];
        if (ui.error) parts.push(h('div', { class: 'binder-error', role: 'alert' }, ui.error));
        if (ui.mode === 'new-list') parts.push(await newList().catch(() => h('div')));
        else if (!ui.lists.length) parts.push(h('div', { class: 'binder-empty' }, h('p', {}, w('no-lists')), h('button', { type: 'button', class: 'binder-primary', onclick: () => { ui.mode = 'new-list'; paint(); } }, `+ ${w('new-list')}`)));
        else {
            parts.unshift(top());
            const l = ui.data?.list;
            if (ui.mode === 'record' && ui.record) parts.push(record());
            else if (ui.mode === 'settings' && l) parts.push(settings(l));
            else if (l) {
                const records = ui.data.records;
                const view = ui.view ?? l.view;
                parts.push(bar(l));
                if (ui.mode === 'new-item') parts.push(newItem(l));
                /* Empty: say why when a filter hides everything, not a bare "nothing here". */
                const emptyWhy = ui.archived ? w('none-archived') : ui.mine ? w('none-mine') : w('no-records');
                parts.push(records.length === 0 ? h('p', { class: 'binder-empty' }, emptyWhy)
                    : view === 'tree' && canTree(l) ? asRelations(l, records)
                    : view === 'columns' ? asColumns(l, records) : view === 'cards' ? asCards(l, records)
                        : view === 'matrix' && canMatrix(l) ? asMatrix(l, records) : asList(l, records));
            }
        }
        const s = scroller(); const was = s ? s.scrollTop : 0;
        box.replaceChildren(...parts);
        tell(s, was);
        if (ui.at && ui.at !== recentAt) { recentAt = ui.at; remember(ui.at); }
        syncSheet();
    }

    /* THE SHEET OF THE BINDERS (19-12): opened by the title (narrow) or « All ▾ » (wide); out of the binder's box (a
       fixed layer over the page), kept across repaints (its search, its focus); a dialog: the focus kept in it,
       Escape and « Close » close it, the page's Back too (its place said: 'binders'); the focus back on its button. */
    const RECENT_KEY = 'binder-recent';
    let recentAt = null; let sheet = null; let sheetFill = null; let sheetFrom = null;
    const recentIds = () => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
    function remember(id) { try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 12))); } catch { /* not kept */ } }
    function openSheet(from) { sheetFrom = from ?? null; ui.open = 'binders'; ui.sheetQ = ''; paint(); }
    const closeSheet = () => { if (ui.open === 'binders') { ui.open = null; paint(); } };
    function syncSheet() {
        if (ui.open !== 'binders' || !ui.lists.length || !alive) {
            if (!sheet) return;
            sheet.remove(); sheet = null; sheetFill = null;
            /* The focus back on the button that opened it (drawn again: the one in sight). */
            const opener = [...box.querySelectorAll('[data-act="binders"]')].find((b) => b.getClientRects().length > 0);
            (sheetFrom?.isConnected ? sheetFrom : opener)?.focus?.();
            sheetFrom = null;
            return;
        }
        if (!sheet) {
            const id = `binder-sheet-${Math.random().toString(36).slice(2, 8)}`;
            const title = h('h2', { id });
            const find = h('input', { type: 'search', class: 'binder-sheet-find', placeholder: w('binders-find'), 'aria-label': w('binders-find'), autocomplete: 'off', spellcheck: 'false' });
            find.addEventListener('input', () => { ui.sheetQ = find.value; sheetFill(); });
            const body = h('div', { class: 'binder-sheet-body' });
            /* What a search found, said (politely) to a screen reader; « Close » at the foot, under the thumb (20-12). */
            const found = h('p', { class: 'binder-sr', 'aria-live': 'polite' });
            const cardsWord = (n) => (Number(n) === 1 ? w('cards-1') : w('cards-n').replace('{n}', String(n ?? 0)));
            const panel = h('div', { class: 'binder-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
                h('div', { class: 'binder-sheet-grab', 'aria-hidden': 'true' }),
                h('div', { class: 'binder-sheet-head' }, title), found,
                find, body, h('div', { class: 'binder-sheet-foot' }, h('button', { type: 'button', class: 'binder-sheet-close', 'data-act': 'close-binders', onclick: closeSheet }, w('close'))));
            /* The focus kept inside; Escape closes it here, and goes no further (the page's own Escape stays out). */
            panel.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closeSheet(); return; }
                if (e.key !== 'Tab') return;
                const f = [...panel.querySelectorAll('button, input')].filter((x) => !x.disabled && x.getClientRects().length > 0);
                if (!f.length) return;
                if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
                else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
            });
            sheet = h('div', { class: 'binder binder-sheet-wrap', 'data-theme': box.closest('[data-theme]')?.getAttribute('data-theme') ?? null },
                h('div', { class: 'binder-sheet-shade', onclick: closeSheet }), panel);
            themed(sheet, box);
            sheetFill = () => {
                const c = binderChoices(ui.lists, { recent: recentIds(), query: ui.sheetQ ?? '', lang });
                title.textContent = w('binders-n').replace('{n}', ui.lists.length);
                find.hidden = !c.search;
                const item = (l) => h('button', { type: 'button', class: 'binder-sheet-item', 'data-list': l.id, 'aria-current': l.id === ui.at ? 'true' : null, onclick: () => pick(l.id) },
                    mark(), h('span', { class: 'binder-sheet-name' }, l.title), l.id === ui.at ? h('span', { class: 'binder-sheet-check', 'aria-hidden': 'true' }, '✓') : null,
                    h('small', { 'aria-hidden': 'true' }, String(l.count ?? '')), h('span', { class: 'binder-sr' }, cardsWord(l.count)));
                const q = (ui.sheetQ ?? '').trim();
                found.textContent = q ? (c.all.length === 1 ? w('binders-found-1') : c.all.length ? w('binders-found').replace('{n}', c.all.length) : w('binders-none')) : '';
                const sec = (t) => h('div', { class: 'binder-sheet-sec' }, t);
                body.replaceChildren(...(c.recent.length ? [sec(w('binders-recent')), ...c.recent.map(item), sec(w('binders-all'))] : []),
                    ...(c.all.length ? c.all.map(item) : [h('p', { class: 'binder-dim binder-sheet-none' }, w('binders-none'))]));
            };
            sheetFill();
            document.body.append(sheet);
            /* The search takes the focus with a mouse; on a touch screen the binder shown does (no keyboard sprung on the person). */
            const fine = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
            (find.hidden || !fine ? body.querySelector('[aria-current="true"]') ?? body.querySelector('button') : find)?.focus?.();
            return;
        }
        sheetFill();
    } // end of the sheet

    /* WHERE IT IS, said to the page when a person went elsewhere (a card, a binder, its
     * settings), and only then: the page keeps it (its Back, its address). Going to a card
     * puts it in sight from its top; back on the list, the list is where it was. */
    const here = () => ({ list: ui.at, card: ui.mode === 'record' && ui.record ? ui.record.record.id : null, page: ui.open === 'binders' && ui.mode === 'list' ? 'binders' : ui.mode === 'record' && ui.record ? 'card' : ui.mode === 'settings' ? 'settings' : 'list', from: ui.mode === 'record' ? ui.from : null });
    const keyOf = (p) => `${p.list}|${p.page}|${p.card ?? ''}`;
    let told = null;
    function tell(s, scrolled) {
        const p = here(); const key = keyOf(p);
        const was = told; told = key;
        const from = was?.split('|')[1];
        if (s && from === 'list' && p.page !== 'list' && p.page !== 'binders') {
            listTop = scrolled;
            /* Its top in sight: the box that scrolls, moved by what is above the view. */
            const above = box.getBoundingClientRect().top - (s === document.scrollingElement ? 0 : s.getBoundingClientRect().top);
            if (above < 0) s.scrollTop += above;
        } else if (s && from && from !== 'list' && p.page === 'list' && listTop !== null) { s.scrollTop = listTop; listTop = null; }
        if (key !== was && was !== null && !quiet) onPlace?.(p);
    }
    let listTop = null; let quiet = false;
    /* What scrolls it: the nearest box that scrolls, else the page. */
    function scroller() {
        if (typeof getComputedStyle !== 'function' || !box.isConnected) return null;
        for (let e = box.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowY; if (o === 'auto' || o === 'scroll') return e; }
        return document.scrollingElement ?? null;
    }

    /* A menu closes on a tap elsewhere, or Escape. */
    const menus = ['states', 'tools'];
    const closeDots = () => { for (const o of document.querySelectorAll('.binder-dot-wrap.open')) o.classList.remove('open'); matrixTrailClear?.(); matrixSideClear?.(); };
    const away = (e) => { if (menus.includes(ui.open) && !e.target?.closest?.('.binder-pop')) { ui.open = null; paint(); } if (!e.target?.closest?.('.binder-dot-wrap, .binder-side')) closeDots(); };
    const escape = (e) => { if (e.key === 'Escape') { if (ui.open === 'binders') { ui.open = null; paint(); return; } if (menus.includes(ui.open)) { ui.open = null; paint(); } closeDots(); matrixLeave?.(); } };
    /* tap-ok: a press outside closes it (16-12). */
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    /* Where it opens: the page's place (a reload), else its first binder. Said to the page once drawn. */
    void (async () => {
        await refresh();
        if (start?.card && alive) { quiet = true; try { await openRecord(start.card); } finally { quiet = false; } }
        if (alive) onPlace?.(here());
    })();
    /* One record opened, from elsewhere on the page (a list beside a chat): its list, then it. */
    async function openRecord(id, { from = null } = {}) {
        if (!alive) return false;
        try {
            /* Asked quietly: a record not found says nothing on the screen. */
            const got = await call('get', { id: String(id ?? '') });
            if (!got?.ok) return false;
            const d = got.data;
            if (!ui.lists.some((l) => l.id === d.list.id)) await load();
            if (!ui.lists.some((l) => l.id === d.list.id)) return false;
            if (ui.at !== d.list.id) { ui.at = d.list.id; ui.view = null; ui.data = await ask('show', { list: ui.at, archived: ui.archived, mine: ui.mine }); }
            leave(); ui.from = from ?? null; ui.record = d; ui.mode = 'record'; paint();
            return true;
        } catch { return false; }
    }
    /* One level up: a card or a binder's settings, its list. */
    function back() {
        if (ui.mode !== 'record' && ui.mode !== 'settings') return false;
        leave(); ui.from = null; ui.record = null; ui.mode = 'list'; void refresh();
        return true;
    }
    /* Shown where the page says (its Back), said to no one: the page knows. */
    async function go(p = {}) {
        if (!alive) return false;
        quiet = true;
        try {
            if (ui.open === 'binders') { ui.open = null; }
            if (p.card) return await openRecord(p.card);
            if (p.list && ui.lists.some((l) => l.id === p.list) && p.list !== ui.at) { ui.at = p.list; ui.view = null; }
            if (ui.mode !== 'list' || ui.record) { leave(); ui.from = null; ui.record = null; ui.mode = 'list'; }
            await refresh();
            return true;
        } finally { quiet = false; }
    }
    return { refresh, open: openRecord, go, back, get place() { return here(); }, destroy() { alive = false; untaps(); sheet?.remove(); sheet = null; document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); box.remove(); }, get state() { return { at: ui.at, mode: ui.mode } } };
}
