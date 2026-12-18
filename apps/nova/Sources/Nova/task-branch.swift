import AppKit
import HausKit
import NovaClient

/// The Task a Channel message started, shown under that message. Pressing it opens the
/// Task's details, the same dialog Find tasks opens.
@MainActor final class TaskBranchButton: NSButton {
    nonisolated static let height: CGFloat = 26
    nonisolated static let pitch: CGFloat = height + 6
    let branch: TaskBranch
    private var preferredWidth: CGFloat = 0

    init(_ branch: TaskBranch, palette: Palette, target: Transcript) {
        self.branch = branch
        super.init(frame: .zero)
        title = branch.title
        self.target = target
        action = #selector(Transcript.openTaskBranch(_:))
        identifier = .init("task/" + branch.taskID)
        setAccessibilityIdentifier(identifier?.rawValue)
        isBordered = false
        bezelStyle = .regularSquare
        font = .systemFont(ofSize: 13, weight: .medium)
        lineBreakMode = .byTruncatingTail
        imagePosition = .imageLeading
        imageHugsTitle = true
        image = NSImage(
            systemSymbolName: branch.archived ? "archivebox" : "arrow.turn.down.right",
            accessibilityDescription: nil)
        contentTintColor = palette[branch.archived ? .muted : .accent_text]
        wantsLayer = true
        layer?.cornerRadius = Self.height / 2
        layer?.borderWidth = 1
        layer?.borderColor = palette[.line].cgColor
        focusRingType = .exterior
        let state = branch.archived ? "Archived" : branch.unread > 0 ? "\(branch.unread) unread" : nil
        setAccessibilityRole(.button)
        setAccessibilityLabel("Open task \(branch.title), \(branch.shortID)")
        setAccessibilityValue(state ?? "Active")
        toolTip = ([branch.shortID] + (state.map { [$0] } ?? [])).joined(separator: " · ")
        preferredWidth = CGFloat(KitMetrics.labelWidth(branch.title)) + 52
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var acceptsFirstResponder: Bool { true }
    override var canBecomeKeyView: Bool { true }

    override var focusRingMaskBounds: NSRect { bounds }
    override func drawFocusRingMask() {
        NSBezierPath(roundedRect: bounds, xRadius: bounds.height / 2, yRadius: bounds.height / 2).fill()
    }

    /// Stack a message's Task branches below its media and reactions, on the message's side.
    static func place(_ buttons: [TaskBranchButton], for row: MessageRow, in view: NSView) {
        var y = row.box.maxY + row.mediaHeight + row.claimHeight + row.reactionHeight + 5
        for button in buttons {
            let width = min(max(120, button.preferredWidth), view.bounds.width * 0.6)
            button.frame = CGRect(x: row.end ? row.box.maxX - width : row.box.minX, y: y, width: width, height: height)
            y += pitch
        }
    }
}

extension Transcript {
    func taskBranch(_ taskID: String) -> TaskBranchButton? {
        rowDecorations.lazy.flatMap(\.tasks).first { $0.branch.taskID == taskID }
    }

    @objc func openTaskBranch(_ sender: TaskBranchButton) {
        surface?.openTaskDetails(id: sender.branch.taskID)
    }
}
