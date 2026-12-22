// @vitest-environment happy-dom
/**
 * The storage bridge of a mounted html block (#410): the app answers only the
 * port the block's own page handed it (#945), from that block's store, and keeps
 * the state while the frame reloads. On the share page a viewer starts from the owner's state and
 * changes only a copy in memory.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Markdown from 'react-markdown';
import { LiveBlockPreview } from '@2002bishwajeet/live-blocks';
import { LiveBlockAwarePre } from '@/components/share/LiveBlockAwarePre';
import { LiveBlockStatesContext } from '@/components/share/liveBlockStatesContext';
import { shareRehypePlugins, shareRemarkPlugins } from '@/lib/share/markdownPipeline';
import { memoryBlockStateStore, type BlockStateStore } from '@2002bishwajeet/live-blocks/core';
import { blockStateRoom, getBlockState, getBlockStates, setBlockState } from '@/lib/liveBlockState';
import * as Y from 'yjs';
import type { Editor, JSONContent } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import { createEditorExtensions } from '@/components/editor/editorExtensions';
import { EditorContext, type EditorContextValue } from '@/components/editor/EditorContext';

beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root;
let note: HTMLDivElement;

async function render(element: React.ReactElement): Promise<HTMLIFrameElement[]> {
  note = document.body.appendChild(document.createElement('div'));
  root = createRoot(note);
  await act(async () => root.render(element));
  const frames = [...note.querySelectorAll('iframe')];
  for (const frame of frames) await connect(frame);
  return frames;
}

afterEach(async () => {
  await act(async () => root.unmount());
  note.remove();
  document.documentElement.removeAttribute('class');
});

const ports = new WeakMap<HTMLIFrameElement, MessagePort>();

/** Posts `data` to the app on `window`, as `source` with `transfer`, as a frame's page does. */
const postOnWindow = (data: unknown, source: unknown, transfer: MessagePort[] = []) =>
  act(async () => {
    window.dispatchEvent(new MessageEvent('message', { data, source: source as Window, ports: transfer }));
  });

const newPort = () => Object.assign(new EventTarget(), { postMessage: vi.fn(), start: vi.fn() }) as unknown as MessagePort;
const tokenOf = (frame: HTMLIFrameElement) => frame.getAttribute('srcdoc')!.match(/bridge: '([^']+)'/)![1];

/** Does what the bridge script in `frame`'s page does as it starts: hands the app a port. */
async function connect(frame: HTMLIFrameElement) {
  const port = newPort();
  await postOnWindow({ journalLiveBlock: 1, bridge: tokenOf(frame) }, frame.contentWindow, [port]);
  ports.set(frame, port);
  return port;
}

/** Sends `data` to the app on `port`, and returns what it sent back there. */
function askOn(port: MessagePort, data: unknown) {
  const postMessage = vi.mocked(port.postMessage);
  postMessage.mockClear();
  port.dispatchEvent(new MessageEvent('message', { data }));
  return postMessage.mock.calls.map((call) => call[0]);
}

const ask = (frame: HTMLIFrameElement, data: unknown) => askOn(ports.get(frame)!, data);

let requestNumber = 0;
const get = (key: string) => ({ journalLiveBlock: 1, storage: 'get', request: ++requestNumber, key });
const set = (key: string, value: unknown) => ({ journalLiveBlock: 1, storage: 'set', request: ++requestNumber, key, value });
const valueOf = (replies: unknown[]) => (replies[0] as { value?: unknown }).value;

describe('a mounted mermaid block’s theme (#946)', () => {
  const mount = async () => {
    note = document.body.appendChild(document.createElement('div'));
    root = createRoot(note);
    await act(async () => root.render(<LiveBlockPreview kind="mermaid" source="graph TD; A-->B" />));
    for (let i = 0; i < 200 && !note.querySelector('iframe')?.hasAttribute('srcdoc'); i++) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    return note.querySelector('iframe')!;
  };
  const lookOf = (port: MessagePort) => vi.mocked(port.postMessage).mock.lastCall![0].look as { style: string; themeVariables: string };

  it('should hand the page the look as it connects, and redraw it in a new theme without loading it again', async () => {
    const frame = await mount();
    const srcdoc = frame.getAttribute('srcdoc');
    const port = await connect(frame);
    expect(lookOf(port).style).toContain('color-scheme:light!important}');
    expect(JSON.parse(lookOf(port).themeVariables).darkMode).toBe(false);

    await act(async () => {
      document.documentElement.classList.add('dark');
      // The theme is observed through a MutationObserver, which reports asynchronously.
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(frame.getAttribute('srcdoc')).toBe(srcdoc);
    expect(lookOf(port).style).toContain('color-scheme:dark!important}');
    expect(JSON.parse(lookOf(port).themeVariables).darkMode).toBe(true);
  });
});

describe('a mounted html block’s storage', () => {
  const twoBlocks = async (a: BlockStateStore, b: BlockStateStore) =>
    render(
      <>
        <LiveBlockPreview kind="html" source="<p>A</p>" store={a} />
        <LiveBlockPreview kind="html" source="<p>B</p>" store={b} />
      </>,
    );

  it("should answer each block from its own state, on that block's port only", async () => {
    const [frameA, frameB] = await twoBlocks(memoryBlockStateStore('{"secret":"A"}'), memoryBlockStateStore('{"secret":"B"}'));
    const replies = ask(frameA, get('secret'));
    expect(replies).toEqual([{ journalLiveBlock: 1, reply: requestNumber, value: 'A' }]);
    expect(ports.get(frameB)!.postMessage).not.toHaveBeenCalled();
    expect(valueOf(ask(frameB, get('secret')))).toBe('B');
  });

  it("should give each block's page a token of its own", async () => {
    const [frameA, frameB] = await twoBlocks(memoryBlockStateStore(undefined), memoryBlockStateStore(undefined));
    expect(tokenOf(frameA)).not.toBe(tokenOf(frameB));
  });

  it('should ignore a request that does not arrive on the handed port, even from the frame', async () => {
    const [frame] = await twoBlocks(memoryBlockStateStore('{"secret":"A"}'), memoryBlockStateStore('{"secret":"B"}'));
    const postToFrame = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => {});
    await postOnWindow(get('secret'), frame.contentWindow);
    expect(postToFrame).not.toHaveBeenCalled();
    expect(ports.get(frame)!.postMessage).not.toHaveBeenCalled();
  });

  it('should give a page navigated to in the frame, which has the window but no token, no bridge', async () => {
    const [frame] = await render(<LiveBlockPreview kind="html" source="<p>A</p>" store={memoryBlockStateStore('{"secret":"A"}')} />);
    const intruder = newPort();
    await postOnWindow({ journalLiveBlock: 1, bridge: 'guess' }, frame.contentWindow, [intruder]);
    expect(intruder.start).not.toHaveBeenCalled();
    expect(askOn(intruder, get('secret'))).toEqual([]);
    // The block's own port is still the one that counts.
    expect(valueOf(ask(frame, get('secret')))).toBe('A');
  });

  it('should keep the state when the frame reloads with the theme, and save it when the block goes away', async () => {
    const store = memoryBlockStateStore(undefined);
    const write = vi.spyOn(store, 'write');
    const [frame] = await render(<LiveBlockPreview kind="html" source="<p>A</p>" store={store} />);
    expect(ask(frame, set('count', 3))).toEqual([{ journalLiveBlock: 1, reply: requestNumber }]);
    const before = frame.getAttribute('srcdoc');
    await act(async () => {
      document.documentElement.classList.add('dark');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    // A new frame for the new document (#1044), whose page has the same token and hands over a port of its own.
    const reloaded = note.querySelector('iframe')!;
    expect(reloaded).not.toBe(frame);
    expect(reloaded.getAttribute('srcdoc')).not.toBe(before);
    expect(tokenOf(reloaded)).toBe(tokenOf(frame));
    await connect(reloaded);
    expect(valueOf(ask(reloaded, get('count')))).toBe(3);

    ask(reloaded, set('count', 4));
    await act(async () => root.unmount());
    expect(write).toHaveBeenLastCalledWith('{"count":4}');
    root = createRoot(note);
  });
});

describe('a live block on the share page', () => {
  const MARKDOWN = '```html id=k3f9\n<p>counter</p>\n```\n\n```html\n<p>no id</p>\n```';

  const sharePage = (states: Record<string, string>) =>
    render(
      <LiveBlockStatesContext.Provider value={states}>
        {createElement(Markdown, { remarkPlugins: shareRemarkPlugins, rehypePlugins: shareRehypePlugins, components: { pre: LiveBlockAwarePre } }, MARKDOWN)}
      </LiveBlockStatesContext.Provider>,
    );

  it("should start from the owner's saved state, found by the id in the fence", async () => {
    const [withId, withoutId] = await sharePage({ k3f9: '{"count":3}' });
    expect(valueOf(ask(withId, get('count')))).toBe(3);
    expect(valueOf(ask(withoutId, get('count')))).toBeUndefined();
  });

  it("should keep a viewer's change in memory only: the owner's state is back on the next page load", async () => {
    vi.useFakeTimers();
    const states = { k3f9: '{"count":3}' };
    const [frame] = await sharePage(states);
    ask(frame, set('count', 10));
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    expect(valueOf(ask(frame, get('count')))).toBe(10);
    expect(states).toEqual({ k3f9: '{"count":3}' });

    await act(async () => root.unmount());
    note.remove();
    const [reloaded] = await sharePage(states);
    expect(valueOf(ask(reloaded, get('count')))).toBe(3);
  });

  it('should find the id behind raw HTML elsewhere in the note, which makes the pipeline rebuild the tree', async () => {
    await act(async () => root.unmount());
    note.remove();
    const [frame] = await render(
      <LiveBlockStatesContext.Provider value={{ k3f9: '{"count":3}' }}>
        {createElement(
          Markdown,
          { remarkPlugins: shareRemarkPlugins, rehypePlugins: shareRehypePlugins, components: { pre: LiveBlockAwarePre } },
          `Some <u>underlined</u> text.\n\n${MARKDOWN}`,
        )}
      </LiveBlockStatesContext.Provider>,
    );
    expect(valueOf(ask(frame, get('count')))).toBe(3);
  });
});

describe('an html block in the editor (#950)', () => {
  const code = (language: string, text: string): JSONContent => ({ type: 'codeBlock', attrs: { language }, content: [{ type: 'text', text }] });
  let editor: Editor | null = null;

  /** The editor on `content`, with its blocks' state in `states` as EditorProvider keeps it. */
  function Note({ content, readOnly, states }: { content: JSONContent[]; readOnly: boolean; states: Y.Doc }) {
    const current = useEditor({ extensions: createEditorExtensions(), content: { type: 'doc', content }, editable: !readOnly, immediatelyRender: true });
    editor = current;
    const value: EditorContextValue = {
      editor: current,
      isReady: true,
      isLoading: false,
      isAIReady: false,
      readOnly,
      cover: null,
      setCoverFromFile: async () => {},
      removeCover: async () => {},
      setCoverPosition: () => {},
      blockState: {
        get: (id) => getBlockState(states, id),
        set: (id, json) => setBlockState(states, id, json),
        room: (id) => blockStateRoom(states, id),
      },
      liveBlocksTrusted: true,
    };
    return (
      <EditorContext.Provider value={value}>
        <EditorContent editor={current} />
      </EditorContext.Provider>
    );
  }

  const infos = () => {
    const found: (string | null)[] = [];
    editor!.state.doc.descendants((node) => {
      if (node.type.name === 'codeBlock') found.push(node.attrs.language as string | null);
    });
    return found;
  };

  /** Sets `count` in each frame, and lets the writes reach the store. */
  const setCount = async (frames: HTMLIFrameElement[], count: number) => {
    vi.useFakeTimers();
    for (const frame of frames) expect(ask(frame, set('count', count))).toEqual([{ journalLiveBlock: 1, reply: requestNumber }]);
    await act(async () => {
      vi.advanceTimersByTime(5000);
    });
    vi.useRealTimers();
  };

  it("should give a copy of a block an id of its own on its first save, and never the first one's state", async () => {
    const states = new Y.Doc();
    setBlockState(states, 'k3f9', '{"count":3}');
    const [first, copy] = await render(<Note content={[code('html id=k3f9', '<p>A</p>'), code('html id=k3f9 wide', '<p>B</p>')]} readOnly={false} states={states} />);
    expect(valueOf(ask(first, get('count')))).toBe(3);
    expect(valueOf(ask(copy, get('count')))).toBeUndefined();

    await setCount([copy], 7);
    const [, copyInfo] = infos();
    expect(copyInfo).toMatch(/^html wide id=[a-z0-9]{8}$/);
    const copyId = copyInfo!.slice(-8);
    expect(getBlockStates(states)).toEqual({ k3f9: '{"count":3}', [copyId]: '{"count":7}' });
    expect(valueOf(ask(first, get('count')))).toBe(3);
  });

  it("should keep a viewer's changes in memory in a note the host can only view: the note and its blocks' ids stay as they were", async () => {
    const states = new Y.Doc();
    setBlockState(states, 'k3f9', '{"count":3}');
    const before = Y.encodeStateAsUpdate(states);
    const frames = await render(<Note content={[code('html id=k3f9', '<p>A</p>'), code('html', '<p>B</p>')]} readOnly states={states} />);
    expect(valueOf(ask(frames[0], get('count')))).toBe(3);

    await setCount(frames, 10);
    expect(Y.encodeStateAsUpdate(states)).toEqual(before);
    expect(infos()).toEqual(['html id=k3f9', 'html']);
    for (const frame of frames) expect(valueOf(ask(frame, get('count')))).toBe(10);
  });

  it("should show the note's state as it is now after a switch to read-only, and a synced change, until the viewer changes it (#1211)", async () => {
    const states = new Y.Doc();
    setBlockState(states, 'k3f9', '{"count":3}');
    const content = [code('html id=k3f9', '<p>A</p>')];
    const [frame] = await render(<Note content={content} readOnly={false} states={states} />);
    await setCount([frame], 5);

    // The native trial ends mid-session (#1176): the same block, now read-only.
    await act(async () => root.render(<Note content={content} readOnly states={states} />));
    expect(valueOf(ask(frame, get('count')))).toBe(5);
    setBlockState(states, 'k3f9', '{"count":6}');
    expect(valueOf(ask(frame, get('count')))).toBe(6);

    await setCount([frame], 9);
    expect(getBlockState(states, 'k3f9')).toBe('{"count":6}');
    expect(valueOf(ask(frame, get('count')))).toBe(9);
  });

  it("should forget a viewer's changes once the note is editable again, so a later switch to read-only shows the note's state (#1211)", async () => {
    const states = new Y.Doc();
    setBlockState(states, 'k3f9', '{"count":3}');
    const content = [code('html id=k3f9', '<p>A</p>')];
    const [frame] = await render(<Note content={content} readOnly states={states} />);
    await setCount([frame], 9);
    expect(valueOf(ask(frame, get('count')))).toBe(9);

    await act(async () => root.render(<Note content={content} readOnly={false} states={states} />));
    await act(async () => root.render(<Note content={content} readOnly states={states} />));
    expect(valueOf(ask(frame, get('count')))).toBe(3);
  });
});
