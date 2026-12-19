# Clavarium Binder

Lists of records, kept together by people and AI agents, each with its id.

A binder holds lists: batches of work, development tasks, customers, people,
a roadmap, anything followed over time. A list starts from a template (its
states, its fields, the view it opens in) and everything is changed afterwards.
A record has a title, a description, a state, its fields, short notes, as many things attached
as wanted (messages of a chat, files, assets, branches, links, other records),
owners, a due date (with an optional lead reminder a few days before it), and its history.

    binder                         your lists
    binder show Batches            the records of a list, by state
    binder add Batches "Dark mode" --description "The whole site in dark, for evening reading."
    binder note 12 "the login page only"
    binder attach 12 branch site:dark-mode
    binder add Tasks "Quote for Ann" --attach "mail:work-mail/CAF12%40example.org | Quote · Ann · 4 Nov"
    binder move 12 Doing           past a gate, only once a person approved it

Each verb says how it is used: `binder add --help`.

A People list keeps a family and its relations: `binder link Family "Henri" parent "Paul"`
(Henri is Paul's parent), `partner` (`--detail married --from 1948`), `other --label friend`;
cards by number or by name, kept by number. Children and brothers and sisters are read from the
parents. `binder date Family Paul 1950 "Baptism"` adds a key date; days may be a year or
approximate (`about 1850`, `before 1900`). Its Relations view draws the family tree, or one person's
circle of links. The data follows GEDCOM's ideas (a person, a family; birth, death, marriage) so an
export can come later.

A card born of a mail, a file or an event carries it: attached when the card is
made (`--attach REF`, again for each: a mail's Tether ref `mail:...`, `event:ID`,
a file path), or with `binder attach`. An agent's card added with nothing
attached is answered with a line saying so.

The description is for a person, read at a glance: short and clear, what it is
and why, in 1 to 3 lines (paragraphs, `- ` lists, `**bold**` and links are
shown as such; 4000 characters at most). An agent writes one for each record it
adds.

An MCP server gives the same verbs to an AI agent. A person sees the binder on
its screen (`ui/`), drawn by Binder in the page of the application that runs it.

A sibling of [Clavarium Parley](https://github.com/clavarium/clavarium-parley) and
[Clavarium Docket](https://github.com/clavarium/clavarium-docket), built the same
way, universal (nothing in it is specific to Clavarium).

## What an agent cannot do

- **Rewrite the binder.** It is held by its keeper (the application, or
  `binder serve`), out of the agent's reach. An agent asks through its own
  folder; the keeper answers, and says who asked by that folder.
- **Approve.** A list may have a gate (Batches: "Approved"): a record reaches
  it, or any state after it, only once a person ticked it. An agent proposes,
  and works on what was approved.
- **See what it was not given.** Access is given per list: read, or change.
  It may make a list of its own from a template (`binder new batches`): given
  to it alone, and seen by a person as any other; a few at most.
- **Delete.** It archives; a person deletes, and deleted is deleted.

## Without an application

    binder serve --store ~/binder-data --side ./.binder=Assistant --lang fr

keeps a binder and shows its page on `http://127.0.0.1:4180/`. Put the store
where the agents cannot write.

See [docs/protocol.md](docs/protocol.md). No dependency; Node 22 or later.

**Status:** first version (0.1), not yet published.

License: MIT.
