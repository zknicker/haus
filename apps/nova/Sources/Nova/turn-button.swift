import AppKit
import HausModels
import NovaClient

/// Opens the live turn of the Agent typing in this chat. It sits at the trailing end of the
/// typing lane and only exists while a run is engaged here.
@MainActor final class TurnButton: NSButton {
    private(set) var engagement: ChatEngagement?
    private weak var surface: Surface?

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
    }

    required init?(coder: NSCoder) { nil }

    override var acceptsFirstResponder: Bool { isEnabled && !isHidden }
    override var canBecomeKeyView: Bool { !isHiddenOrHasHiddenAncestor && isEnabled }

    func place(in surface: Surface, lane: CGRect, above strip: NSView) {
        self.surface = surface
        if superview == nil { surface.addSubview(self, positioned: .above, relativeTo: strip) }
        let client = surface.client
        let run = lane.height > 0 ? client.engagedRuns.first : nil
        let name = run.flatMap { client.agentName($0.agentID) }
        engagement = name == nil ? nil : run
        isHidden = engagement == nil
        guard let name else { return }
        setAccessibilityLabel("Show \(name)’s turn details")
        toolTip = accessibilityLabel()
        sizeToFit()
        let size = CGSize(width: frame.width + 8, height: min(lane.height - 6, 20))
        frame = CGRect(x: lane.maxX - size.width - 16, y: lane.midY - size.height / 2,
                       width: size.width, height: size.height).integral
    }

    @discardableResult @objc func open() -> TurnDialog? {
        guard let surface, surface.activeDialog == nil, let engagement,
            let name = surface.client.agentName(engagement.agentID),
            let follow = surface.client.followTurn(engagement) else { return nil }
        let dialog = TurnDialog(follow, agentName: name)
        dialog.present(in: surface)
        return dialog
    }
}
