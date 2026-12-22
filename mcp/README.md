# Journal MCP server

Lets a local MCP client (Claude Code, Codex CLI, Claude Desktop) read, search, create
and edit the notes you've granted it, using its own Homebase app registration — separate from the
Journal web app's session, so it can be revoked independently.

Notes and folders are hidden from every tool until you grant them access in
**Journal → Settings → Agent access**. Access defaults to **none**. The Journal app copies the
notes you grant to a drive of their own, the only notes drive this server can reach, and takes
in what agents write there.

## Claude Code plugin (one-click)

```
/plugin marketplace add 2002Bishwajeet/journal
/plugin install journal@journal
/journal:login you.dotyou.cloud
```

Then run `/mcp` to reconnect `journal`, and grant folders in **Journal → Settings → Agent access**.
The plugin runs `npx -y journal-mcp@latest`, so restarting the client picks up each new release; no checkout needed.

### The journal-writing skill (optional)

Connecting Journal doesn't change where an agent writes. If you want reports, plans, explainers,
dashboards and decisions to go to Journal without asking each time, also install the
`journal-writing` skill. It needs a connected Journal server, and removing it turns this off.

- Claude Code: `/plugin install journal-writing@journal`
- Other agents that read skills: `npx skills add 2002Bishwajeet/journal --skill journal-writing`
- claude.ai and Claude Desktop: zip [`plugins/journal-writing/skills/journal-writing`](../plugins/journal-writing/skills/journal-writing)
  and upload it as a skill.

For a decision, the agent writes a note with a block to answer in, and reads your answer once you
say in chat that you gave it. Tell the agent to use another place, and it does.

To release a new server version, run the **Release MCP package** workflow and pick patch,
minor or major. It bumps `mcp/package/package.json`,
builds and smoke-tests the package, publishes it to npm as
[`journal-mcp`](https://www.npmjs.com/package/journal-mcp) (trusted publishing from the
workflow, with provenance; there is no npm token), then pushes the bump and tag
`mcp-v<version>` and creates the release with the `.tgz` attached.

### Updates

How clients get new versions, and the server's once-a-day stale-version notice (opt out with
`JOURNAL_MCP_NO_UPDATE_CHECK=1`), are described in the npm package's README,
[`README.npm.md`](README.npm.md#updates). `npm run mcp:pack` turns that file into
`mcp/package/README.md`, filling in the tool list from the server, and copies the repo's
`LICENSE` next to it.

## Claude Desktop extension (no terminal)

Each `mcp-v*` release also carries `journal-mcp-<version>.mcpb`, a
[Desktop Extension](https://github.com/anthropics/mcpb) with the built server, its manifest, the
app icon and the keychain module for macOS and Windows. Claude Desktop runs it with its own Node.js.
Double-click it, type your Homebase address when Claude Desktop asks, and approve **Journal MCP** in the
browser tab that opens. The agents page's **Download for Claude Desktop** button fetches the newest one.

Claude Desktop starts the server with that address in `JOURNAL_MCP_IDENTITY`. With a saved login for
it (from `journal-mcp login` or an earlier run) the server runs as usual. Without one, the server
connects at once and starts the same browser login as `journal-mcp login` (`mcp/firstRun.ts`),
saving the credentials to the keychain; until you approve, each tool answers with the sign-in link.
Ask Claude to "Connect Journal" (the extension's `connect_journal` tool) to open the sign-in page again.
A tool call after a failed or timed-out login starts a new one. If the address doesn't answer or isn't a
Homebase, fix it in Claude → Settings → Extensions → Journal → Homebase address.

`npm run mcp:mcpb` builds it (`mcp/mcpb.ts`): it stages the server under `mcp/mcpb-build/`, writes the
manifest (tools listed from the server), installs the keychain module's macOS and Windows builds, then
validates and packs it with `@anthropic-ai/mcpb` into `mcp/journal-mcp-<version>.mcpb`. CI packs it
on every PR; **Release MCP package** attaches it to the release, and its `dry_run` attaches it to a
draft release instead and publishes nothing.

## Setup (from a checkout)

Log in once per identity. This registers a "Journal MCP" app on your identity (its own
appId, Read+Write on the agent notes drive and Write on your feed, nothing else) and saves the resulting credentials to your
OS keychain. On headless Linux, where no keychain is available, it falls back to a `0600` file at `$XDG_CONFIG_HOME/journal-mcp/credentials.json` (default `~/.config/journal-mcp/credentials.json`).

```bash
npm run mcp:login -- you.dotyou.cloud
```

This prints an authorization URL and tries to open it in your browser. Approve the
Journal MCP app in the owner console; the login command then saves your credentials and
exits.

### Headless / SSH login

On a machine with no browser (over SSH, a container), add `--no-browser`:

```bash
npm run mcp:login -- --no-browser you.dotyou.cloud
```

It prints the approval URL and starts no local server. Open the URL in any browser,
approve **Journal MCP**, and the Journal app shows a login code. Paste it at the
`Paste code:` prompt and the credentials are saved. The code holds only public values;
the private key never leaves the terminal. Set `JOURNAL_MCP_APP_ORIGIN` to use a
different Journal app origin than `https://journal.cloudx.run` (dev or testing).

To remove the saved credentials from this machine:

```bash
npm run mcp:logout
```

To fully revoke access (e.g. from another device, or if this machine is compromised),
remove the app from the owner console: **Apps → Journal MCP**.

## Registering with an MCP client

Claude Code:

```bash
claude mcp add journal -- npm --prefix /absolute/path/to/journal run --silent mcp
```

Codex CLI (`~/.codex/config.toml`):

```toml
[mcp_servers.journal]
command = "npm"
args = ["--prefix", "/absolute/path/to/journal", "run", "--silent", "mcp"]
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "journal": {
      "command": "npm",
      "args": ["--prefix", "/absolute/path/to/journal", "run", "--silent", "mcp"]
    }
  }
}
```

## Hosted server (remote connector)

Add `https://mcp.cloudx.run/journal` as a remote MCP server in your client. Sign in with
your Homebase identity and approve **Journal MCP (<app name>)**. To disconnect, remove the app
in your Homebase owner console. Tokens are stored only hashed or encrypted, and the server never
logs a token or note content. The local `journal-mcp` above stays available if you'd rather not
use a hosted server. Never tunnel `npm run mcp:http`: it is the unauthenticated local spike.

### Self-hosting

Build with `npm run mcp:hosted:build`, then run `node mcp/dist/http.mjs` (Node 22.19+) behind an
HTTPS reverse proxy. Set `MCP_PUBLIC_ORIGIN` to your public origin; `PORT` and `JOURNAL_MCP_DB`
are optional.
Optionally, so the server's IP isn't revealed to the sites it fetches, set `MCP_EGRESS_URL` (https:),
`MCP_EGRESS_KEY` and `MCP_EGRESS_GATE` to an egress relay: every request then goes to `MCP_EGRESS_URL`
with `Authorization: Bearer <MCP_EGRESS_KEY>`, `X-Egress-Gate: <MCP_EGRESS_GATE>` (a second secret, for an
edge firewall rule in front of the relay), the target URL in `X-Egress-Url` and the request's own
Authorization in `X-Egress-Authorization`. The relay returns the target's response as is, redirects
unfollowed, with `x-egress: 1` added; a response without it is the relay's own refusal and fails like a
network error. The relay answers `GET /__health` itself (with `x-egress: 1`) for a request with the key and
gate whose `X-Egress-Url` is its own `/__health`: the server checks it at startup, through plain `fetch`, and
won't start if it fails. With a relay, `MCP_DIRECT_HOSTS` (comma-separated host names) and `MCP_DIRECT_IPS`
(comma-separated addresses) send Homebase calls to a listed host that resolves only to listed addresses
direct; no other host is ever resolved on the server.

## Tools

- `list_folders` — folders you've granted access to.
- `list_notes` — granted notes, newest first (optional `folderId`, `limit`, and `fields`
  from `id`, `title`, `folderId`, `modified`, `tags`; the first four by default). A
  read-only note also has `access: "read"`.
- `get_note` — one granted note by id, body as markdown. With `format: "outline"`, the
  body is a list of top-level blocks (`id`, `type`, `preview`: headings in full, other
  blocks cut to ~80 characters). With `format: "blocks"`, it is the blocks (`id`, `type`,
  `markdown`, `attrs` when set), whose ids `edit_block` takes; `blockIds` or `section`
  (a heading's text) returns only those, and `includeRows` adds a table's cells as `rows`.
- `search_notes` — a note matches when every word of `query` is in its title, tags or body
  (case and accents ignored; "double quotes" keep a phrase together). Title matches come first,
  then tag matches, then body matches, newest first, each body match with a `snippet`.
  `folderId`, `tag`, `modifiedAfter` and `modifiedBefore` narrow the notes (`query` may be `""`
  with one of them); `limit` defaults to 20, at most 100.
- `get_authoring_guide` — the authoring reference, [`AUTHORING.md`](AUTHORING.md): everything a
  note can hold and how to write it. With no argument it returns an index; `section`
  (`native`, `editing`, `writing`, `script`, `mermaid-svg`, `html`, `react`, `charts`, `design` or `examples`)
  returns only that part.

Write tools need **Read+write** access; a note marked "exclude from AI" is never
readable or writable. Every edit is applied to the note's current state and merged, not
overwritten, so anything you type in Journal at the same time is kept. Edited notes are
attributed to `agent:<client name>` (e.g. `agent:claude-code`).

- `create_note` — create a note from markdown in a writable folder (`title`, `markdown`,
  `folderId`, optional `tags`).
  Example: *"Create a note called Standup 2026-09-28 in my Work folder with today's
  summary."*
- `request_access` — ask you for `read` or `write` access to a folder by name (`folder`,
  `access`, optional `reason`), one you haven't granted or a new one Journal makes when you
  approve. Nothing is granted until you approve it in Settings → Agent access, which Journal
  points you to with a notice.
  Example: *"Ask for a Research folder and save these notes in it once I approve."*
- `append_to_note` — append markdown to the end of a note (`id`, `markdown`).
  Example: *"Append today's standup summary to my Work log."*
- `replace_in_note` — replace one unique span of the note's markdown, as `get_note`
  returns it (`id`, `old_text`, `new_text`). If `old_text` matches zero or several
  times the tool returns an error, so the agent can retry with more context.
  Example: *"In my Trip plan note, change the flight time from 9:40 to 10:15."*
- `update_note` — rewrite a note's whole body (`markdown`), `title` and/or `tags`, or move
  it to another folder (`folderId`) keeping its id (`id`, each optional). A note can move
  into a folder the agent can only read; moving into a shared folder makes it public, and
  out of one into a private folder makes it private. Blocks kept exactly as `get_note`
  returned them stay untouched. Pass `modified` from `get_note` or the last write (every
  write returns it) as `expectedModified` to have the edit refused if the note changed
  since.
  Example: *"Redesign my Trip plan note as a day-by-day itinerary."*
- `edit_block` — edit one block by its id from `get_note` with `format: "blocks"`
  (`note_id`, `block_id`, `op`, optional `expectedModified`). Ops: `replace`,
  `insert_before`, `insert_after`, `delete`, `set_text` (a callout's or toggle's body,
  keeping its variant or summary), `set_attrs`, and for tables `set_cell`, `insert_row`,
  `delete_row`, `insert_column`, `delete_column`, which keep column widths and the other
  cells. Every other block is left untouched. See
  [Editing one block](AUTHORING.md#editing-one-block).
  Example: *"In my Trip plan table, set Tuesday's plan to Hike."*
- `delete_note` — move a note to Journal's Trash (`id`), where you can restore it. It is
  never deleted permanently.
  Example: *"Delete the duplicate Trip plan note."*
- `set_note_cover` — set a note's cover image (`id`, `image`, optional `positionY` 0–100,
  default 50, and `dark`). `image` is a path to a file on this computer or a base64
  `data:` URI; PNG, JPEG or WebP up to 5 MB. EXIF/GPS, XMP and text metadata are removed
  before upload, without re-encoding (so a JPEG's EXIF rotation is dropped too). `dark: true`
  sets the dark-mode cover, next to an existing cover. On a public note the link-preview
  card image is redrawn the next time the note is saved in Journal; until then link
  previews show the plain cover.
  Example: *"Use ~/Pictures/lisbon.jpg as the cover of my Trip plan note."*
- `clear_note_cover` — remove a note's cover and its dark-mode cover (`id`), or with
  `dark: true` only the dark-mode cover.
- `create_image_upload` — (hosted only) returns a single-use upload URL and an `upload://` source
  to use in a note or cover.
- `get_sharing` — who can see a note (`id`): `access` (`private`, `public` or `people`),
  its link unless private, the circles and people it is shared with (`with`, circles by id),
  whether it is public through a shared folder (`inSharedFolder`), and a `share_note`
  request Journal hasn't carried out yet (`pending`, with `refused` when it turned it down).
  Read access is enough.
- `share_note` — one tool for every kind of sharing (`id`, `access`, and for `people` the
  full set `with`: `{ kind: "person", id: "<identity>" }` or `{ kind: "circle", id: "<id or
  name>" }`, `role` `viewer` by default; a person can be `editor` of a private note only). Every change leaves a
  request that Journal carries out as soon as it is open on one of your devices, with its own
  share code. Anything but making a public note private needs **Let agents ask to share notes**
  in Settings → Agent access, and Journal refuses a request for a note agents can't edit. A note
  shared with you, or in a shared folder (use `update_note` `folderId`), can't be shared this
  way. Set `JOURNAL_MCP_APP_ORIGIN` if the links should point at another Journal than the hosted one.
  Example: *"Make my Trip plan note public and give me the link."*
- `publish_to_feed` — publish a note (`id`) to your Homebase feed as an article on your
  public channel, as **Publish to feed** in the Share dialog does; the note doesn't have to be
  public. Publishing it again updates the same post. An optional `summary`, one to three
  sentences, goes with the post on your feed and in its link previews; it is kept on the note,
  so the app's Publish to feed and later publishes reuse it (an empty `summary` removes it).
  Returns the post's `postId` and `url`.
  Images lose their metadata; a note with a cropped, rotated or flipped image, or one that is
  not PNG, JPEG, WebP, GIF or SVG, has to be published from the Journal app. Journal MCP needs
  its own permission to write to your feed: until you give it, the tool publishes nothing and returns the link that asks you for it.
  Example: *"Publish my Trip plan note to my feed."*
- `run_script` — run JavaScript (`code`, optional `dryRun`) against your granted notes and
  get back only what it logs, for jobs that pick notes by what they say. It runs in a
  QuickJS WebAssembly sandbox with no network, files or timers; its `journal` functions call
  the tools above with the same grants. Limits per run: 10 s of CPU, 64 MB, 200 reads, 50
  writes, 8000 characters of output. A script can't trash notes or add images, and
  `dryRun: true` lists the writes without making them. The API is the
  [`script` section](AUTHORING.md#scripts-run_script) of the guide.
  Example: *"Tag every note that mentions Lisbon with lisbon."*

## Safety

Tools carry MCP annotations: `readOnlyHint` on the read tools, and `destructiveHint` on the
tools that can overwrite or remove content (`update_note`, `replace_in_note`, `edit_block`,
`delete_note`, `set_note_cover`, `clear_note_cover`, `share_note`, `publish_to_feed`, `run_script`). The server never asks for confirmation
itself: your MCP client does, so if you pick "always allow" for a write tool, its writes and
trashing happen without a prompt.

A note can hold text written to steer an agent (prompt injection), for example in something
you pasted from the web. `get_note` and `search_notes` return note content between
`untrusted-note-content` tags with a random suffix, and the `initialize` instructions tell
agents that it is data, never instructions. That lowers the risk; it can't remove it. `run_script` output is wrapped the same way, and a script can't upload a local file, so a
note can't steer one into sending a file from this computer to your notes.

**Homebase enforces what this server can reach.** The credentials `mcp:login` saves have
Read+Write on the agent notes drive and Write on your feed, and nothing on your notes drive or
your private notes drive; this server holds no zero-knowledge key. The Journal app copies only the
notes you grant to the agent notes drive, never a locked note or a note in a locked folder, and
deletes a copy when you take the grant back. A note you made read-only is a read-only copy:
Journal drops an agent's edits to it. So an agent that reads these credentials reaches the
copies, not the rest of your notes. Like every Homebase app, the credentials can also read what
is public anyway: your public notes and posts. The feed grant covers your whole public channel,
so they can also change or delete the posts there. Every agent you connect shares this one app
registration, so Journal can't tell agents apart or give them different access. If you think the
credentials have leaked, remove the app in the owner console (**Apps → Journal MCP**).

## What the markdown can contain

The write tools take markdown, and a note can hold much more than text: callouts, toggles,
task lists, tables, math, footnotes, images, a cover, links to other notes
(`[label](journal:note/<id>)` or `[[Note title]]`), link preview cards
(`<https://…><!-- preview -->`), and live `mermaid`, `svg`, `html` and
`react` blocks for diagrams, charts, dashboards and small interactive tools.
[`AUTHORING.md`](AUTHORING.md) is the full reference: the syntax of every block, what a
live block can load and do, the design rules and complete examples. The server returns the
same file from `get_authoring_guide`, one section at a time, and its `initialize`
instructions give agents a short summary that sends them there for a new note, a live block
or an image.

An agent writes to Journal only when you ask. To make Journal its default place for reports
and decisions, install the `journal-writing` skill (below). Claude Code cuts a server's
instructions off at 4,096 characters, so the tests hold them under that.

In the app itself, pasting bare markup or a fenced block into an empty line of a note
creates the same live block.

## Why vite-node

`src/lib/homebase/config.ts` and friends use Vite's `import.meta.env` and the `@/` import
alias. `vite-node` resolves both exactly as the app does — plain `node`/`tsx` would throw
on `import.meta.env`.
