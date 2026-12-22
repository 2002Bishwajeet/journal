// TEMPORARY probe for #1624: the system WKWebView, the desktop app's engine on macOS.
import AppKit
import WebKit

let app = NSApplication.shared
var failed = false
let pages = try FileManager.default.contentsOfDirectory(atPath: ".").filter { $0.hasPrefix("page-") }.sorted()
for page in pages {
for (name, width, zoom) in [("plain", 700.0, 1.0), ("zoom125", 700.0, 1.25), ("zoom80", 700.0, 0.8), ("narrow", 390.0, 1.0)] {
    let rect = NSRect(x: 0, y: 0, width: width, height: 1600)
    let view = WKWebView(frame: rect)
    let window = NSWindow(contentRect: rect, styleMask: [.borderless], backing: .buffered, defer: false)
    window.contentView = view
    window.orderFrontRegardless()
    view.pageZoom = zoom
    let url = URL(fileURLWithPath: page)
    view.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    var result: String?
    let deadline = Date().addingTimeInterval(60)
    while result == nil && Date() < deadline {
        RunLoop.main.run(until: Date().addingTimeInterval(0.5))
        view.evaluateJavaScript("window.probeResult || null") { value, _ in result = value as? String }
    }
    print("PROBE wkwebview-\(ProcessInfo.processInfo.operatingSystemVersionString) \(page) \(name) \(result ?? "NO RESULT")")
    if result == nil { failed = true }
    var done = false
    view.takeSnapshot(with: nil) { image, _ in
        if let tiff = image?.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
            try? png.write(to: URL(fileURLWithPath: "shots/wkwebview-\(page)-\(name).png"))
        }
        done = true
    }
    while !done { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
}
}
exit(failed ? 1 : 0)
