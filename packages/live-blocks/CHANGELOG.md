# Changelog

One line per release. The page a block runs in and the bridge to its host (the srcdoc, the CSP, `sandbox="allow-scripts"`, the bridge `token` and its message shapes) are versioned with the package: a change that would break a block rendered by an older runtime is a major version.

## Unreleased

- The light theme's default `--muted-foreground` is darker (`#6B6862`), so muted text has a contrast of at least 4.5:1 (#1700).

## 0.2.1

- A block that sets its own `:root` `color-scheme` no longer gets a white frame in WebKit: the frame's colour scheme is always the host's (#1527).
- A mermaid block that reloads after being offscreen keeps its height until the diagram (or its error) is drawn, and a react block's page renders before its first height report, so the box no longer collapses and regrows (#1611).
- In WebKit (Safari, and webviews built on it), mermaid draws a flowchart's labels as svg text, not HTML in a `<foreignObject>`, so a tall flowchart keeps every label in its node and stays in its box (#1525). Other diagrams keep HTML labels (#1624).

## 0.2.0

- License changed from AGPL-3.0-only to MIT (#1587). The rest of Journal stays AGPL-3.0.
- `LiveBlockPreview` takes `offscreen`: an html, react or mermaid block unloads its frame while it is out of view and keeps its height (#1487).

## 0.1.0

- First release: the live-block runtime from Journal (#1075). `LiveBlockPreview`, `LiveBlock` for a host that shows notes it did not write, `parseCodeInfo` and `liveBlockKind`; `@2002bishwajeet/live-blocks/core` without React, and the `journal-ui` kit as `@2002bishwajeet/live-blocks/ui`.
