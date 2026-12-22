import AppKit
import WebKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private let server = LocalServer()
    private let web = WebController()
    private var window: NSWindow!
    private var starting = false
    private let spinner = NSProgressIndicator()
    private let message = NSTextField(wrappingLabelWithString: "")
    private let retry = NSButton(title: "Try Again", target: nil, action: nil)
    private lazy var status: NSStackView = {
        let stack = NSStackView(views: [spinner, message, retry])
        stack.orientation = .vertical
        stack.spacing = 14
        return stack
    }()

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = menu()
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "NEAR"
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 480, height: 420)
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("NEAR")
        // The title bar takes the colour of the theme, so the window is one surface.
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        paint(savedColor() ?? .black)

        let content = NSView()
        window.contentView = content
        spinner.style = .spinning
        message.alignment = .center
        message.textColor = .secondaryLabelColor
        retry.target = self
        retry.action = #selector(start)
        for view in [web.view, status] as [NSView] {
            view.translatesAutoresizingMaskIntoConstraints = false
            content.addSubview(view)
        }
        NSLayoutConstraint.activate([
            web.view.topAnchor.constraint(equalTo: content.topAnchor),
            web.view.bottomAnchor.constraint(equalTo: content.bottomAnchor),
            web.view.leadingAnchor.constraint(equalTo: content.leadingAnchor),
            web.view.trailingAnchor.constraint(equalTo: content.trailingAnchor),
            status.centerXAnchor.constraint(equalTo: content.centerXAnchor),
            status.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            message.widthAnchor.constraint(lessThanOrEqualToConstant: 400),
        ])
        web.failed = { [weak self] in self?.show(error: $0) }
        web.loaded = { [weak self] in self?.reveal() }
        web.tinted = { [weak self] in self?.paint($0) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        start()
    }

    private func paint(_ color: NSColor) {
        guard let rgb = color.usingColorSpace(.sRGB) else { return }
        window.backgroundColor = rgb
        let light = 0.2126 * rgb.redComponent + 0.7152 * rgb.greenComponent + 0.0722 * rgb.blueComponent
        window.appearance = NSAppearance(named: light > 0.5 ? .aqua : .darkAqua)
        // Remembered so the next launch opens in this colour.
        UserDefaults.standard.set([rgb.redComponent, rgb.greenComponent, rgb.blueComponent].map(Double.init), forKey: "background")
    }
    private func savedColor() -> NSColor? {
        guard let c = UserDefaults.standard.array(forKey: "background") as? [Double], c.count == 3 else { return nil }
        return NSColor(srgbRed: c[0], green: c[1], blue: c[2], alpha: 1)
    }

    /// Shows the interface once it has loaded, instead of an empty page.
    private func reveal() {
        guard web.view.isHidden else { return }
        spinner.stopAnimation(nil)
        status.isHidden = true
        web.view.isHidden = false
        window.makeFirstResponder(web.view)
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else { return }
        web.view.alphaValue = 0
        NSAnimationContext.runAnimationGroup { context in
            context.duration = 0.25
            web.view.animator().alphaValue = 1
        }
    }

    private func show(error: String) {
        spinner.stopAnimation(nil)
        spinner.isHidden = true
        message.stringValue = error
        retry.isHidden = false
        status.isHidden = false
        web.view.isHidden = true
    }

    @objc private func start() {
        guard !starting else { return }
        starting = true
        web.view.isHidden = true
        status.isHidden = false
        spinner.isHidden = false
        spinner.startAnimation(nil)
        retry.isHidden = true
        message.stringValue = "Starting NEAR…"
        Task {
            defer { starting = false }
            do {
                try await server.start()
                web.load()
            } catch {
                show(error: error.localizedDescription)
            }
        }
    }

    @objc private func reload() {
        if web.view.isHidden { start() } else { web.view.reload() }
    }
    @objc private func zoomIn() { web.view.pageZoom = min(2, web.view.pageZoom + 0.1) }
    @objc private func zoomOut() { web.view.pageZoom = max(0.6, web.view.pageZoom - 0.1) }
    @objc private func actualSize() { web.view.pageZoom = 1 }
    @objc private func openInBrowser() { NSWorkspace.shared.open(LocalServer.home) }

    // Closing the window keeps the app in the Dock, so drafts survive an accidental close.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        window.makeKeyAndOrderFront(nil)
        return true
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard !web.view.isHidden else { return .terminateNow }
        Task {
            guard await web.hasUnsavedChanges() else { return sender.reply(toApplicationShouldTerminate: true) }
            let alert = NSAlert()
            alert.messageText = "Quit with an open editor or unsaved changes?"
            alert.informativeText = "Changes that were not saved will be lost."
            alert.addButton(withTitle: "Cancel")
            alert.addButton(withTitle: "Quit")
            sender.reply(toApplicationShouldTerminate: alert.runModal() == .alertSecondButtonReturn)
        }
        return .terminateLater
    }
    func applicationWillTerminate(_ notification: Notification) { server.stop() }

    private func menu() -> NSMenu {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            let holder = NSMenuItem()
            holder.submenu = menu
            main.addItem(holder)
            return menu
        }
        func item(_ title: String, _ action: Selector, _ key: String = "",
                  _ flags: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = flags
            item.target = target
            return item
        }
        _ = add("NEAR", [
            item("About NEAR", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("Hide NEAR", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(),
            item("Quit NEAR", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = add("Edit", [
            item("Undo", Selector(("undo:")), "z"),
            item("Redo", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        _ = add("View", [
            item("Reload", #selector(reload), "r", target: self),
            item("Open in Browser", #selector(openInBrowser), target: self),
            .separator(),
            item("Actual Size", #selector(actualSize), "0", target: self),
            item("Zoom In", #selector(zoomIn), "+", target: self),
            item("Zoom Out", #selector(zoomOut), "-", target: self),
            .separator(),
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        NSApp.windowsMenu = add("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Close", #selector(NSWindow.performClose(_:)), "w"),
        ])
        return main
    }
}

@main
struct Main {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        app.run()
        withExtendedLifetime(delegate) {}
    }
}
