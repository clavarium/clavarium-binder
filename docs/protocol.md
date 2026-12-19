# The protocol

Binder is four small things: a command and an MCP server for agents, a keeper
that holds the binder, and a screen for people.

## The store: the keeper's alone

| File | What it holds |
|---|---|
| `state.json` | every list and record as it is now, rewritten whole (by a rename) after each change |
| `log.jsonl` | every change, one per line: `{at, by, op, list?, record?, change?}` |

`by` is who did it: `{id, kind, name}`, kind `person` or `agent`. A record
deleted is deleted: its lines in the log are emptied down to who and when, and
one `delete` line says by whom.

## An agent's folder

| File | Written by | What it holds |
|---|---|---|
| `asks.jsonl` | the agent | `{id, at, op, args}`, one per ask |
| `answers.jsonl` | the keeper | `{ask, at, ok, text}`: the answer to an ask, by its id |

The folder is `--dir`, else `$BINDER_DIR`, else the nearest `.binder` from
where the command stands. The keeper knows who asks by the folder: the
application gives each folder its `who`. An ask waits for its answer up to 20
seconds; an ask older than a minute is answered "too late" and never done.
Exit codes of the command: 0 done, 1 refused, 2 no folder, 3 nobody keeps the
binder, 64 not understood.

## The verbs

| Command | MCP tool | Who |
|---|---|---|
| `binder` | `lists()` | anyone: the lists given to them |
| `binder show LIST [--state S] [--mine] [--archived] [--changed-since DAY] [--quiet-for DAYS]` (`binder list LIST`, `--since DAY`: the same) | `show` (`since`: the same as `changedSince`) | read |
| `binder get ID` | `get` | read |
| `binder search TEXT` | `search` | read |
| `binder add LIST TITLE [...] [--attach REF]...` | `add` (`attach`: its sources, at once) | change |
| `binder edit ID [...]` | `edit` | change |
| `binder move ID STATE` | `move` | change; past a gate, only an approved record |
| `binder note ID TEXT` | `note` | change |
| `binder attach ID KIND REF [TITLE]` | `attach` | change |
| `binder detach ID WHAT` | `detach` | change |
| `binder archive ID`, `binder restore ID` | `archive` | change |
| `binder new TEMPLATE [TITLE]` (`binder new-list`: the same) | `new-list` | an agent's list, from a template |
| `binder columns LIST add NAME [--after S\|--before S]`, `binder columns LIST rename OLD NEW` | `columns` | where a person allows it |
| `binder field LIST add NAME [TYPE]`, `binder field LIST remove NAME` | `field` | where a person allows it; remove, a person's |
| `binder view LIST VIEW` | `view` | change: the view it opens in (`tree`: a People list) |
| `binder link LIST A KIND B [--detail D] [--from DAY] [--to DAY] [--label L] [--back L]` | `link` | change: a People list; A is B's KIND (parent, child, partner, other) |
| `binder unlink LIST A B` | `unlink` | change |
| `binder date LIST A DAY "label"`, `binder date LIST A DAY --remove` | `date` | change: a key date of a card |

`binder VERB --help` (or `binder help VERB`) prints that verb's help, the same text as its MCP tool,
and does nothing else. An option the command does not know is refused (exit 64, with the verb's usage
and the nearest option it knows), nothing asked; `--name=value` is the same as `--name value`; a word
that starts with `-` comes after `--`. A list (`--owner`, `--field`) is given with commas, or by the
option again; in MCP, `owner` is an array or a text with commas. The first plain `binder` since the
machine started ends with three lines on what binder can do.

`add` and `edit` take a `description` (`--description`): a few lines for a
person, what the record is and why; Markdown-ish (paragraphs, `- ` lists,
`**bold**`, `[text](https://...)` and bare http(s) links), 4000 characters at
most, empty to remove it. It is in the history like any other change.

A person's alone (from the screen): `approve`, `delete`, `edit-list`,
`grant`, `archive-list`, `delete-list`; a note is changed by whoever wrote it
(`edit-note`). `create-list` is a person's, and an agent's from a template
(`binder new TEMPLATE ["title"]`, MCP `new-list`): the list is given to that
agent alone, to change, and a person sees it as any; per agent, as many such
lists not archived as the store's setting `agentLists` says.

## The store's settings

A person's alone to change; anyone reads them. Each change is a line of the
log, op `edit-settings`, with what changed (`change`), and no list or record.

| Setting | What it is | Range | By default |
|---|---|---|---|
| `agentLists` | lists an agent may have made and not archived | 0 to 50 (0: an agent makes none) | 5 |

| Op (keeper) | Args | Gives |
|---|---|---|
| `settings` | none | `{agentLists}` |
| `edit-settings` | `{agentLists}` | `{agentLists}`; an agent is refused |

An agent at the limit is refused, and told the number.

## The application's side

    import { keeper } from 'clavarium-binder/host';
    const k = keeper(storeDir, { sides: () => [{ dir, who }] });
    setInterval(() => k.pump(), 1000);      // answer the agents
    k.act(op, args, person);                // a person's change: { ok, text, data }
    k.due();                                // records whose due time came: tell their owners (below)
    k.store.onChange((line) => ...);        // every change, as the log says it

What is due: `k.due()` gives `[{ kind, when, record, card, list, days? }]`, each
a moment whose time came -- a date alone at 09:00, a date and time at that time,
by the keeper's clock (`now`) in its local time -- for a record not archived, in
a list not archived, in a state not done. Two kinds, each given once:
`{ kind: 'due' }` at the due time, and, where the record has a lead time
(`remindBefore`, a whole number of days set with `binder edit ID --remind-before
DAYS`), `{ kind: 'due-soon', days }` that many days before the due -- but only
while the due is still ahead. The store keeps what it gave (`told` and
`toldBefore`, in state.json), so a restart does not give it again; a due date or
a lead changed gives the one it changed again when its new time comes. Call it
every minute or so, and tell its `owners` as the application does.

And the screen: `mount(element, { call, words, lang, people, picture, openAttached, place, onPlace, onBack })`
from `clavarium-binder/ui`, with `ui/binder-ui.css` and `ui/texts/*.json`.
It gives back `refresh()`, `destroy()`, and `open(id, { from })`: one record shown
whole, in its list, from elsewhere on the page (a list beside a chat);
it resolves `false`, saying nothing on the screen, for a record not in a
list shown; `from` is what its way back names (where the person came from).

Where it is belongs to the page (its Back, its address): `onPlace(place)` is
called each time a person goes elsewhere in it, with
`{ list, card, page: 'list' | 'card' | 'settings', from }`; `place: { list, card }`
opens it there (a reload); `go(place)` shows a place without saying it (the
page's Back); `back()` goes one level up (a card, a binder's settings: its
list); `onBack(place)`, called when its "‹" is pressed, returns `true` when the
page takes it (and then calls `go`). `binder serve` keeps it in its address
(`#list=...&card=...`), a card one step of the browser's Back.

What a card shows: what is set, nothing about what is empty. The fields set
make one line under its title; its state is said unless the card is in the
first state and that is the list's only state not done (with no gate). Its
picture -- the `cover` chosen (`binder edit ID --cover REF`, an attached
picture or a photo field), else its photo field set, else its only picture
attached, else none -- is put forward
on its page and in Tiles, through the page's `picture(value)`.
