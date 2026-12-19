import AppKit
import NovaClient

extension TurnDialog {
    /// Start appears only after the Server confirmed a Stop from here, while this follow is
    /// still current and the viewer may start Agents. Nothing starts without the button.
    var offersStart: Bool {
        agentStopped && starting == nil && !isConfirmingStop && host?.client.canStart(follow) == true
    }

    func configureStart() {
        startButton.bezelStyle = .push
        startButton.target = self
        startButton.action = #selector(startStoppedAgent)
        startButton.identifier = .init("turn.start")
        startButton.setAccessibilityIdentifier("turn.start")
        startButton.setAccessibilityLabel("Start \(agentName)")
        startButton.setAccessibilityHelp("Lets new messages reach \(agentName) again. Messages Stop cleared aren’t resent")
        startButton.isHidden = true
        card.addSubview(startButton)
    }

    @objc func startStoppedAgent() {
        guard offersStart, let client = host?.client else { return update() }
        stopNotice = "Starting \(agentName)…"
        let follow = follow
        starting = Task { [weak self] in
            guard !Task.isCancelled else { return }
            let outcome = await client.startAgent(of: follow)
            guard let self, !Task.isCancelled, self.window != nil else { return }
            self.starting = nil
            self.settleStart(outcome)
        }
        update() // Start hides while awaiting the Server; focus moves to Done.
    }

    private func settleStart(_ outcome: TurnStartOutcome) {
        switch outcome {
        case .started:
            agentStopped = false
            stopNotice = "\(agentName) started. Messages Stop cleared weren’t resent."
        case .stillStopped: stopNotice = "\(agentName) is still stopped."
        case .inactive: stopNotice = "This Agent can’t be started from here anymore. Nothing was sent."
        case .failed(let reason): stopNotice = "Couldn’t start \(agentName). " + reason
        }
        update()
    }
}
