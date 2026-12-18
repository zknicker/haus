import AppKit
import NovaClient

extension Surface {
    /// Opens the Captain's profile over the current page without navigating.
    func showCaptainProfile(agentID: String) {
        actions.close()
        if !commands.isHidden { commands.close() }
        guard activeDialog == nil else { return }
        let panel = CaptainProfilePanel()
        panel.open(agentID: agentID, in: self)
    }

    var openCaptainProfile: CaptainProfilePanel? {
        activeDialog as? CaptainProfilePanel
    }
}

/// A modal card with the Server's profile for one Captain. Done, Return and Escape close it
/// and return focus to the control that opened it.
final class CaptainProfilePanel: SurfaceModal {
    static let labels = ["Name", "Handle", "Description", "Project", "Machine", "Model", "Created"]

    let heading = NSTextField(labelWithString: "Captain")
    let status = NSTextField(wrappingLabelWithString: "")
    let done = NSButton(title: "Done", target: nil, action: nil)
    let rows: [(label: NSTextField, value: NSTextField)] = CaptainProfilePanel.labels.map { title in
        let label = NSTextField(labelWithString: title)
        label.font = .systemFont(ofSize: 12)
        label.textColor = .secondaryLabelColor
        label.setAccessibilityElement(false)
        let value = NSTextField(wrappingLabelWithString: "")
        value.font = .systemFont(ofSize: 13)
        value.isSelectable = true
        value.setAccessibilityLabel(title)
        return (label: label, value: value)
    }
    private(set) var agentID: String?
    private(set) var profile: CaptainProfile?
    private(set) var card = CGRect.zero
    private var reading: Task<Void, Never>?
    override var keyLoop: [NSView] { [done] }

    init() {
        super.init(title: "Captain")
        heading.font = .systemFont(ofSize: 15, weight: .semibold)
        heading.setAccessibilityRole(.staticText)
        status.font = .systemFont(ofSize: 13)
        status.textColor = .secondaryLabelColor
        done.bezelStyle = .rounded
        done.keyEquivalent = "\r"
        done.target = self
        done.action = #selector(close)
        for view in [heading, status, done] + rows.flatMap({ [$0.label, $0.value] }) { addSubview(view) }
    }

    required init?(coder: NSCoder) { nil }

    func open(agentID: String, in surface: Surface) {
        self.agentID = agentID
        show(nil, notice: "Loading profile…")
        present(in: surface, focus: done)
        reading = Task { [weak self] in
            let notice: String
            do {
                let profile = try await surface.client.captainProfile(agentID: agentID)
                guard let self, self.agentID == agentID, !Task.isCancelled else { return }
                return show(profile, notice: nil)
            } catch is CancellationError {
                return
            } catch {
                notice = "Couldn’t load this Captain. " + error.localizedDescription
            }
            guard let self, self.agentID == agentID, !Task.isCancelled else { return }
            fail(notice)
        }
    }

    @objc func close() { dismiss() }

    override func dismiss() {
        reading?.cancel()
        super.dismiss()
    }

    private func show(_ profile: CaptainProfile?, notice: String?) {
        self.profile = profile
        let values = profile?.fields.map(\.value) ?? []
        for (index, row) in rows.enumerated() {
            row.value.stringValue = values.indices.contains(index) ? values[index] : ""
            row.label.isHidden = profile == nil
            row.value.isHidden = profile == nil
        }
        heading.stringValue = profile?.name ?? "Captain"
        status.stringValue = notice ?? ""
        status.isHidden = notice == nil
        arrange()
    }

    private func fail(_ notice: String) {
        show(nil, notice: notice)
        guard let window else { return }
        NSAccessibility.post(element: window, notification: .announcementRequested, userInfo: [
            .announcement: notice, .priority: NSAccessibilityPriorityLevel.high.rawValue,
        ])
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        if !isHidden { arrange() }
    }

    private func arrange() {
        needsDisplay = true
        let width = min(440, bounds.width - 48), inset: CGFloat = 20, column: CGFloat = 96
        let text = width - inset * 2
        var y: CGFloat = inset
        func place(_ view: NSTextField, x: CGFloat, width: CGFloat) -> CGFloat {
            view.preferredMaxLayoutWidth = width
            let height = ceil(view.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
            view.frame = CGRect(x: x, y: y, width: width, height: height)
            return height
        }
        var placed: [NSView] = []
        y += place(heading, x: inset, width: text) + 14
        placed.append(heading)
        if !status.isHidden {
            y += place(status, x: inset, width: text) + 14
            placed.append(status)
        }
        for row in rows where !row.value.isHidden {
            let height = max(place(row.label, x: inset, width: column - 8),
                place(row.value, x: inset + column, width: text - column))
            y += height + 10
            placed += [row.label, row.value]
        }
        done.sizeToFit()
        let button = CGSize(width: max(76, done.frame.width), height: done.frame.height)
        done.frame = CGRect(origin: CGPoint(x: inset + text - button.width, y: y + 6), size: button)
        let height = done.frame.maxY + inset
        card = CGRect(x: round((bounds.width - width) / 2), y: round(max(24, (bounds.height - height) / 2)),
            width: width, height: height)
        for view in placed + [done] { view.frame.origin.x += card.minX; view.frame.origin.y += card.minY }
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.black.withAlphaComponent(0.32).setFill()
        bounds.fill()
        let path = NSBezierPath(roundedRect: card, xRadius: 12, yRadius: 12)
        NSColor.windowBackgroundColor.setFill()
        path.fill()
        NSColor.separatorColor.setStroke()
        path.stroke()
    }

    override func mouseDown(with event: NSEvent) {
        if !card.contains(convert(event.locationInWindow, from: nil)) { close() }
    }

    override func accessibilityChildren() -> [Any]? {
        ([heading, status] + rows.map(\.value) + [done]).filter { !$0.isHidden }
    }
}
