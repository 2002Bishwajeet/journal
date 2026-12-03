import * as Y from 'yjs';
import { getCover, setCover, setDarkCover } from '@/lib/editor/cover';

/**
 * Collect every `attachment://<fileId>/<payloadKey>` image in a prosemirror fragment.
 * The fileId matters: a copy/pasted image keeps the src of the note it came from.
 */
export function collectImageRefs(fragment: Y.XmlFragment): Array<{ fileId: string; payloadKey: string }> {
    const refs: Array<{ fileId: string; payloadKey: string }> = [];

    const walkNode = (node: Y.XmlElement | Y.XmlFragment) => {
        if (node instanceof Y.XmlElement && node.nodeName === 'image') {
            const src = node.getAttribute('src');
            if (typeof src === 'string' && src.startsWith('attachment://')) {
                const parts = src.replace('attachment://', '').split('/');
                if (parts.length >= 2) {
                    refs.push({ fileId: parts[0], payloadKey: parts[1] });
                }
            }
        }
        for (let i = 0; i < node.length; i++) {
            const child = node.get(i);
            if (child instanceof Y.XmlElement || child instanceof Y.XmlFragment) {
                walkNode(child);
            }
        }
    };

    walkNode(fragment);
    return refs;
}

/**
 * The doc with every image and cover src on file `from` (`attachment://<from>/<key>`) pointing at
 * file `to`: a public copy's own file (#1540), as the share page shows only its own file's images.
 */
export function retargetAttachments(yjsBlob: Uint8Array, from: string, to: string): Uint8Array {
    const ydoc = new Y.Doc();
    try {
        Y.applyUpdate(ydoc, yjsBlob);
        const prefix = `attachment://${from}/`;
        const retarget = (src: string) => (src.startsWith(prefix) ? `attachment://${to}/${src.slice(prefix.length)}` : src);
        const walk = (node: Y.XmlElement | Y.XmlFragment) => {
            if (node instanceof Y.XmlElement && node.nodeName === 'image') {
                const src = node.getAttribute('src');
                if (typeof src === 'string' && src.startsWith(prefix)) node.setAttribute('src', retarget(src));
            }
            for (const child of node.toArray()) {
                if (child instanceof Y.XmlElement || child instanceof Y.XmlFragment) walk(child);
            }
        };
        walk(ydoc.getXmlFragment('prosemirror'));
        const cover = getCover(ydoc);
        if (cover) {
            setCover(ydoc, { ...cover, src: retarget(cover.src) });
            if (cover.dark) setDarkCover(ydoc, { ...cover.dark, src: retarget(cover.dark.src) });
        }
        return Y.encodeStateAsUpdate(ydoc);
    } finally {
        ydoc.destroy();
    }
}
