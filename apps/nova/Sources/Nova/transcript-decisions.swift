import AppKit
import HausKit
import HausModels

extension AgentBlock {
    /// The line under a Decision Message its addressee can still answer. The key names the
    /// Message, so a relayout keeps the same button and the focus on it.
    static func answer(_ decision: Decision) -> NSAttributedString {
        let block = AgentBlock(key: decision.messageID + "/decision",
            kind: .decision(id: decision.id, chatID: decision.chatID, question: decision.question),
            authorAgentID: decision.askerAgentID)
        let text = NSMutableAttributedString(string: "\n", attributes: [.font: NSFont.systemFont(ofSize: KitMetrics.bodySize)])
        text.append(NSAttributedString(string: "\u{200b}", attributes: [.agentBlock: block, .font: NSFont.systemFont(ofSize: 1)]))
        return text
    }
}

/// Answers one open Decision from its Message through the same panel as the Inbox. It holds
/// durable IDs only; the panel reads the Decision again before showing it.
final class DecisionAnswerButton: NSButton {
    static let height: CGFloat = 28
    let decisionID, chatID: String

    init(decisionID: String, chatID: String, question: String) {
        self.decisionID = decisionID
        self.chatID = chatID
        super.init(frame: .zero)
        title = "Answer…"
        bezelStyle = .push
        setButtonType(.momentaryPushIn)
        identifier = .init("decision.inline/" + decisionID)
        setAccessibilityIdentifier(identifier?.rawValue)
        setAccessibilityLabel("Answer Decision: " + question)
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    // Reachable with Tab like the page cards beside it, whatever the Full Keyboard Access setting.
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 36 || event.keyCode == 76 { performClick(nil) } else { super.keyDown(with: event) }
    }
}
