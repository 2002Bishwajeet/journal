# TEMPORARY probe for #1624: WebKitGTK, the desktop app's engine on Linux.
import glob, os, sys, time
import gi
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gtk, GLib, WebKit2

context = GLib.MainContext.default()
failed = False

def pump(seconds):
    end = time.time() + seconds
    while time.time() < end:
        context.iteration(False)
        time.sleep(0.01)

for page in sorted(glob.glob('page-*.html')):
    for name, width, zoom in [('plain', 700, 1.0), ('zoom125', 700, 1.25), ('zoom80', 700, 0.8), ('narrow', 390, 1.0)]:
        view = WebKit2.WebView()
        window = Gtk.OffscreenWindow()
        window.set_default_size(width, 1600)
        window.add(view)
        window.show_all()
        view.set_zoom_level(zoom)
        view.load_uri('file://' + os.path.abspath(page))
        state = {}
        def got(v, res, _):
            value = v.evaluate_javascript_finish(res)
            if value.is_string():
                state['result'] = value.to_string()
        end = time.time() + 60
        while 'result' not in state and time.time() < end:
            pump(0.5)
            view.evaluate_javascript('window.probeResult || null', -1, None, None, None, got, None)
        version = f'{WebKit2.get_major_version()}.{WebKit2.get_minor_version()}.{WebKit2.get_micro_version()}'
        print(f'PROBE webkitgtk-{version} {page} {name} {state.get("result", "NO RESULT")}', flush=True)
        failed = failed or 'result' not in state
        shot = {}
        def snapped(v, res, _):
            v.get_snapshot_finish(res).write_to_png(f'shots/webkitgtk-{page}-{name}.png')
            shot['done'] = True
        view.get_snapshot(WebKit2.SnapshotRegion.FULL_DOCUMENT, WebKit2.SnapshotOptions.NONE, None, snapped, None)
        end = time.time() + 20
        while 'done' not in shot and time.time() < end:
            pump(0.1)
        window.destroy()
sys.exit(1 if failed else 0)
