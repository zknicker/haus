import AppKit
import HausModels
import NovaClient

extension Surface {
    /// Opens sharing for the Drive file at `path` over the current page without navigating.
    func openSharing(path: String) {
        actions.close()
        if !commands.isHidden { commands.close() }
        guard activeDialog == nil else { return }
        SharingDialog(path: path).open(in: self)
    }

    var openSharingDialog: SharingDialog? { activeDialog as? SharingDialog }
}

/// Shows whether one Drive file is public, copies its public link and turns the link off.
/// Each change is the Server's answer, never a local guess.
final class SharingDialog: SurfaceDialog {
    let path: String
    let access = NSTextField(labelWithString: "")
    let detail = NSTextField(wrappingLabelWithString: "")
    let linkField = NSTextField(labelWithString: "")
    var clipboard: () -> NSPasteboard = { .general }
    private(set) var sharing: FileSharing?
    private(set) var busy = false
    private(set) var copyButton: NSButton!
    private(set) var disableButton: NSButton!
    private(set) var doneButton: NSButton!
    private var work: Task<Void, Never>?
    override var keyLoop: [NSView] { [copyButton, disableButton, doneButton] }

    init(path: String) {
        self.path = path
        super.init(title: "Share")
        cardSize = CGSize(width: 440, height: 204)
        access.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .medium)
        access.setAccessibilityLabel("Access")
        detail.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        detail.textColor = .secondaryLabelColor
        linkField.font = .monospacedSystemFont(ofSize: NSFont.smallSystemFontSize, weight: .regular)
        linkField.lineBreakMode = .byTruncatingMiddle
        linkField.isSelectable = true
        linkField.setAccessibilityLabel("Public link")
        for view in [access, detail, linkField] { card.addSubview(view) }
        disableButton = focusable("Disable public link", #selector(disableLink))
        copyButton = focusable("Copy public link", #selector(copyLink))
        doneButton = focusable("Done", #selector(close), key: "\r")
        setAccessibilityHelp("Copy this file’s public link or turn it off")
        render()
    }

    required init?(coder: NSCoder) { nil }

    func open(in surface: Surface) {
        show("Loading…")
        present(in: surface, focus: doneButton)
        reload()
    }

    /// Reads the file and its link from the Server again.
    func reload() {
        guard let surface = host else { return }
        work?.cancel()
        busy = true
        render()
        work = Task { [weak self, client = surface.client, path] in
            do {
                let sharing = try await client.fileSharing(path: path)
                guard let self, !Task.isCancelled else { return }
                self.finish(sharing, notice: nil)
                if self.window?.firstResponder === self.doneButton { self.window?.makeFirstResponder(self.copyButton) }
            } catch is CancellationError {
            } catch {
                guard let self, !Task.isCancelled else { return }
                self.busy = false
                self.render()
                self.show("Couldn’t load this file. " + error.localizedDescription)
            }
        }
    }

    @objc func copyLink() {
        guard !busy, let sharing, let client = host?.client else { return }
        busy = true
        render()
        show(nil)
        work = Task { [weak self, id = sharing.artifactID] in
            do {
                let link = try await client.sharePublicLink(artifactID: id)
                guard let self, !Task.isCancelled else { return }
                let board = self.clipboard()
                board.clearContents()
                let copied = board.setString(link.url.absoluteString, forType: .string)
                var shared = sharing
                shared.link = link
                self.finish(shared, notice: copied ? "Public link copied" : "Couldn’t copy the public link")
            } catch {
                self?.fail("Couldn’t copy the public link. " + error.localizedDescription)
            }
        }
    }

    @objc func disableLink() {
        guard !busy, let sharing, sharing.canDisable, let client = host?.client else { return }
        busy = true
        render()
        show(nil)
        work = Task { [weak self, id = sharing.artifactID] in
            do {
                try await client.disablePublicLink(artifactID: id)
                guard let self, !Task.isCancelled else { return }
                var revoked = sharing
                revoked.link = nil
                self.finish(revoked, notice: "Public link disabled")
            } catch {
                self?.fail("Couldn’t disable the public link. " + error.localizedDescription)
            }
        }
    }

    @objc func close() { dismiss() }

    override func dismiss() {
        work?.cancel()
        super.dismiss()
    }

    private func finish(_ sharing: FileSharing, notice: String?) {
        let focusedDisable = window?.firstResponder === disableButton
        self.sharing = sharing
        busy = false
        render()
        if focusedDisable, !disableButton.isEnabled { window?.makeFirstResponder(copyButton) }
        show(notice)
    }

    private func fail(_ notice: String) {
        busy = false
        render()
        show(notice)
    }

    private func render() {
        let link = sharing?.link
        heading.stringValue = sharing.map { "Share “\($0.filename)”" } ?? "Share"
        setAccessibilityLabel(heading.stringValue)
        access.stringValue = sharing == nil ? "" : link == nil ? "Private" : "Public link"
        detail.stringValue = sharing == nil ? "" : link == nil
            ? "Only members of this Server can open this file."
            : "Anyone with the link can view this file."
        linkField.stringValue = link?.url.absoluteString ?? ""
        linkField.isHidden = link == nil
        copyButton.isEnabled = sharing != nil
        disableButton.isEnabled = link?.canDisable == true
        disableButton.toolTip = link != nil && link?.canDisable != true
            ? "Only whoever created the link or an Owner or Admin can disable it." : nil
        needsLayout = true
    }

    private func focusable(_ title: String, _ action: Selector, key: String = "") -> NSButton {
        let button = SharingButton(title: title, target: self, action: action)
        button.bezelStyle = .push
        button.keyEquivalent = key
        button.identifier = .init("dialog." + title.lowercased())
        button.setAccessibilityIdentifier(button.identifier?.rawValue)
        card.addSubview(button)
        return button
    }

    override func layout() {
        super.layout()
        let width = cardSize.width - 40
        access.frame = CGRect(x: 20, y: cardSize.height - 72, width: width, height: 20)
        detail.frame = CGRect(x: 20, y: cardSize.height - 94, width: width, height: 18)
        linkField.frame = CGRect(x: 20, y: cardSize.height - 124, width: width, height: 20)
        status.frame = CGRect(x: 20, y: 52, width: width, height: 18)
        doneButton.frame = CGRect(x: cardSize.width - 20 - 80, y: 14, width: 80, height: 30)
        copyButton.frame = CGRect(x: doneButton.frame.minX - 8 - 140, y: 14, width: 140, height: 30)
        disableButton.frame = CGRect(x: 20, y: 14, width: 150, height: 30)
    }
}

/// Dialog buttons stay reachable by keyboard whether or not Full Keyboard Access is on.
final class SharingButton: NSButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}
