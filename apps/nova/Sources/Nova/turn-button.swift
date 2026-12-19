import AppKit
import HausKit
import HausModels
import NovaClient

/// Opens the live turn of the Agent typing in this chat. It sits at the trailing end of the
/// typing lane and only exists while a run is engaged here. In a Task chat a short step
/// summary sits beside it, so live work is visible without opening the turn.
@MainActor final class TurnButton: NSButton {
    private(set) var engagement: ChatEngagement?
    private weak var surface: Surface?
    let step = NSTextField(labelWithString: "")

    init() {
        super.init(frame: .zero)
        bezelStyle = .inline
        controlSize = .small
        font = .systemFont(ofSize: NSFont.smallSystemFontSize, weight: .medium)
        title = "Turn details"
        identifier = .init("turn.open")
        setAccessibilityIdentifier("turn.open")
        target = self
        action = #selector(open)
        isHidden = true
        step.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        step.lineBreakMode = .byTruncatingTail
        step.identifier = .init("turn.step")
        step.setAccessibilityIdentifier("turn.step")
        step.isHidden = true
    }

    required init?(coder: NSCoder) { nil }

    override var acceptsFirstResponder: Bool { isEnabled && !isHidden }
    override var canBecomeKeyView: Bool { !isHiddenOrHasHiddenAncestor && isEnabled }

    func place(in surface: Surface, lane: CGRect, above strip: NSView) {
        self.surface = surface
        if superview == nil {
            surface.addSubview(self, positioned: .above, relativeTo: strip)
            surface.addSubview(step, positioned: .above, relativeTo: strip)
        }
        let client = surface.client
        let runs = lane.height > 0 ? client.inspectableRuns : []
        engagement = runs.first
        isHidden = runs.isEmpty
        guard let engagement, let name = client.turnAgentName(engagement) else { return clearStep() }
        title = runs.count == 1 ? "Turn details" : "Turn details (\(runs.count))"
        setAccessibilityLabel(runs.count == 1 ? "Show \(name)’s turn details" : "Choose an Agent’s turn to inspect")
        toolTip = accessibilityLabel()
        sizeToFit()
        let size = CGSize(width: frame.width + 8, height: min(lane.height - 6, 20))
        frame = CGRect(x: lane.maxX - size.width - 16, y: lane.midY - size.height / 2,
                       width: size.width, height: size.height).integral
        placeStep(client.liveStep(for: engagement), agent: name, lane: lane, palette: Palette(surface.scene))
    }

    /// Right-aligns the step to the button and keeps clear of the strip's faces and dots.
    private func placeStep(_ label: String?, agent: String, lane: CGRect, palette: Palette) {
        guard let label else { return clearStep() }
        step.stringValue = label
        step.setAccessibilityLabel("\(agent): \(label)")
        step.textColor = palette[.muted]
        let leading = lane.minX + 128
        let width = min(ceil(step.intrinsicContentSize.width) + 6, max(0, frame.minX - 8 - leading))
        let height = step.intrinsicContentSize.height
        step.frame = CGRect(x: frame.minX - 8 - width, y: lane.midY - height / 2, width: width, height: height).integral
        step.isHidden = width < 40
    }

    private func clearStep() {
        step.stringValue = ""
        step.isHidden = true
    }

    @objc private func open() {
        guard let surface, surface.activeDialog == nil else { return }
        let runs = surface.client.inspectableRuns
        if runs.count == 1, let run = runs.first { return show(run) }
        guard !runs.isEmpty else { return }
        let menu = NSMenu()
        for run in runs {
            guard let name = surface.client.turnAgentName(run) else { continue }
            let item = menu.addItem(withTitle: name, action: #selector(choose(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = run
        }
        menu.popUp(positioning: nil, at: NSPoint(x: 0, y: bounds.minY), in: self)
    }

    @objc private func choose(_ sender: NSMenuItem) {
        if let run = sender.representedObject as? ChatEngagement { show(run) }
    }

    private func show(_ run: ChatEngagement) {
        guard let surface, surface.activeDialog == nil, let name = surface.client.turnAgentName(run),
            let follow = surface.client.followTurn(run) else { return }
        TurnDialog(follow, agentName: name).present(in: surface)
    }
}

extension Surface {
    func turnAction(for message: ChatMessage) -> (@MainActor () -> Void)? {
        guard case .agent = message.author, let run = message.runID, !run.isEmpty,
            message.serverID == client.server?.id, message.chatID == client.chatID else { return nil }
        return { [weak self, id = message.id, name = message.author.name] in
            guard let self, activeDialog == nil, let follow = client.followTurn(messageID: id) else { return }
            TurnDialog(follow, agentName: name).present(in: self)
        }
    }
}
