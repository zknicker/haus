import AppKit
import HausModels
import NovaClient

/// One open Decision from the Inbox: the question, its evidence, one button per option and
/// a field for the person's own words. An answer closes the Decision, so the panel closes
/// with it; a failure keeps the panel open with the reason and the controls enabled again.
@MainActor final class DecisionDialog: SurfaceDialog, NSTextFieldDelegate {
    let decision: OpenDecision
    let asker: String
    let source = NSTextField(labelWithString: "")
    let evidence = NSTextField(wrappingLabelWithString: "")
    let answer = NSTextField()
    private(set) var choices: [NSButton] = []
    private(set) var send = NSButton()
    private(set) var cancel = NSButton()
    private(set) var sending = false
    private(set) var outcome: DecisionOutcome?
    private let nonce = "decision-answer-" + UUID().uuidString.lowercased()

    override var keyLoop: [NSView] { choices.map { $0 as NSView } + [answer, send, cancel] }
    var initialFocus: NSView {
        let recommended = choices.first { $0.tag == decision.decision.recommendedIndex }
        return recommended.flatMap { $0.canBecomeKeyView ? $0 : nil } ?? answer
    }

    init(_ decision: OpenDecision, asker: String) {
        self.decision = decision
        self.asker = asker
        let question = decision.decision.question
        super.init(title: question)
        cardSize.width = 440
        heading.lineBreakMode = .byWordWrapping
        heading.maximumNumberOfLines = 0
        heading.cell?.wraps = true
        source.stringValue = Self.sourceText(decision.source, asker: asker)
        source.textColor = .secondaryLabelColor
        source.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        source.lineBreakMode = .byTruncatingTail
        evidence.stringValue = decision.decision.evidence
        evidence.isSelectable = true
        evidence.isHidden = decision.decision.evidence.isEmpty
        for view in [source, evidence] { card.addSubview(view) }
        choices = decision.decision.options.enumerated().map { index, option in
            let recommended = index == decision.decision.recommendedIndex
            // Return belongs to the answer field, so the recommendation is a tint, not a default button.
            let choice = button(option, #selector(choose))
            if recommended { choice.bezelColor = .controlAccentColor }
            choice.tag = index
            choice.identifier = .init("decision.option.\(index)")
            choice.setAccessibilityIdentifier(choice.identifier?.rawValue)
            choice.setAccessibilityLabel(recommended ? option + " (recommended)" : option)
            return choice
        }
        answer.placeholderString = "Answer \(asker)"
        answer.setAccessibilityLabel("Answer \(asker)")
        answer.identifier = .init("decision.answer")
        answer.setAccessibilityIdentifier("decision.answer")
        answer.delegate = self
        answer.lineBreakMode = .byTruncatingTail
        answer.usesSingleLineMode = true
        card.addSubview(answer)
        send = button("Send answer", #selector(sendText))
        send.identifier = .init("decision.send")
        send.setAccessibilityIdentifier("decision.send")
        cancel = button("Cancel", #selector(cancelAnswer), key: "\u{1b}")
        setAccessibilityHelp(source.stringValue)
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    var answerText: String { answer.stringValue.trimmingCharacters(in: .whitespacesAndNewlines) }

    @objc func choose(_ sender: NSButton) { submit(.option(sender.tag), from: sender) }

    @objc func sendText() {
        let text = answerText
        guard !text.isEmpty else {
            show("Write an answer before sending it.")
            window?.makeFirstResponder(answer)
            return
        }
        submit(.text(text), from: answer)
    }

    @objc func cancelAnswer() { if !sending { dismiss() } }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        if selector == #selector(NSResponder.cancelOperation(_:)) && sending { return true }
        return handled(selector) { sendText() }
    }

    override func dismiss() {
        guard !sending || outcome != nil else { return }
        super.dismiss()
    }

    override func show(_ message: String?) {
        super.show(message)
        needsLayout = true
    }

    private func submit(_ reply: DecisionAnswer, from control: NSView) {
        guard !sending, let host else { return }
        sending = true
        setControlsEnabled(false)
        show(nil)
        let id = decision.id
        let nonce = self.nonce
        Task { [weak self] in
            do {
                let outcome = try await host.client.answerDecision(id, reply, nonce: nonce)
                self?.finish(outcome, in: host)
            } catch {
                print("Decision answer failed", error.localizedDescription)
                guard let self else { return }
                sending = false
                setControlsEnabled(true)
                show("Your answer didn’t send. Try again.")
                window?.makeFirstResponder(control)
            }
        }
    }

    private func finish(_ outcome: DecisionOutcome, in host: Surface) {
        self.outcome = outcome
        let next = Self.nextRow(after: decision.id, in: host.client.sections.rows ?? [])
        dismiss()
        if let next { host.focusEntry(next) } else { host.focusComposer() }
        let message = outcome == .answered
            ? "Sent to \(asker)" : "This Decision closed before your answer went through."
        NSAccessibility.post(element: host, notification: .announcementRequested,
            userInfo: [.announcement: message, .priority: NSAccessibilityPriorityLevel.high.rawValue])
    }

    private func setControlsEnabled(_ enabled: Bool) {
        let controls = choices.map { $0 as NSControl } + [send, cancel, answer]
        for control in controls { control.isEnabled = enabled }
    }

    override func layout() {
        let width = cardSize.width - 40
        cardSize.height = arrange(width: width, apply: false)
        super.layout()
        _ = arrange(width: width, apply: true)
    }

    /// Lays the card out top to bottom in its unflipped coordinates and returns its height.
    private func arrange(width: CGFloat, apply: Bool) -> CGFloat {
        var placed: [(NSView, CGRect)] = []
        var y: CGFloat = 20
        func put(_ view: NSView, _ height: CGFloat, gap: CGFloat, x: CGFloat = 20, w: CGFloat? = nil) {
            placed.append((view, CGRect(x: x, y: y, width: w ?? width, height: height)))
            y += height + gap
        }
        func fit(_ field: NSTextField) -> CGFloat {
            ceil(field.cell?.cellSize(forBounds: CGRect(x: 0, y: 0, width: width, height: 10_000)).height ?? 17)
        }
        put(heading, fit(heading), gap: 4)
        put(source, 16, gap: 12)
        if !evidence.isHidden { put(evidence, fit(evidence), gap: 14) }
        var x: CGFloat = 20
        for button in choices {
            let size = CGSize(width: min(width, button.fittingSize.width), height: 28)
            if x > 20 && x + size.width > 20 + width {
                x = 20
                y += 36
            }
            placed.append((button, CGRect(origin: CGPoint(x: x, y: y), size: size)))
            x += size.width + 8
        }
        if !choices.isEmpty { y += 40 }
        let sendWidth = ceil(send.fittingSize.width)
        placed.append((send, CGRect(x: 20 + width - sendWidth, y: y - 2, width: sendWidth, height: 28)))
        put(answer, 24, gap: 14, w: width - sendWidth - 8)
        if !status.isHidden { put(status, fit(status), gap: 12) }
        let cancelWidth = ceil(cancel.fittingSize.width)
        placed.append((cancel, CGRect(x: 20 + width - cancelWidth, y: y, width: cancelWidth, height: 28)))
        let height = y + 28 + 16
        if apply {
            for (view, rect) in placed {
                view.frame = CGRect(x: rect.minX, y: height - rect.maxY, width: rect.width, height: rect.height)
            }
        }
        return height
    }

    /// The Inbox row that takes focus once an answered row leaves: the one after it, else the
    /// one before it. Each row's control keeps its identity, so focus survives the reload.
    static func nextRow(after id: String, in rows: [SectionRow]) -> String? {
        guard let index = rows.firstIndex(where: { $0.id == id }) else { return rows.first?.id }
        let rest = rows.indices.contains(index + 1) ? rows[index + 1] : index > 0 ? rows[index - 1] : nil
        return rest?.id
    }

    private static func sourceText(_ source: DecisionSource, asker: String) -> String {
        switch source {
        case .channel(_, let name): "\(asker) · #\(name)"
        case .captain: asker
        case .task(_, let name, _): "\(asker) · \(name)"
        }
    }
}
