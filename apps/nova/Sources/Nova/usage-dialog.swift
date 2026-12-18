import AppKit
import NovaClient

extension Surface {
    /// Opens Usage over the current page, scoped to one Captain.
    func showUsage(agentID: String) {
        actions.close()
        if !commands.isHidden { commands.close() }
        guard activeDialog == nil, client.server != nil else { return }
        let dialog = UsageDialog(agentID: agentID)
        dialog.present(in: self, focus: dialog.range)
        dialog.load(from: client)
    }

    var openUsage: UsageDialog? { activeDialog as? UsageDialog }
}

/// Token usage for a range of days and one Captain or all of them, read from the
/// Server's daily ledger. The range and scope change the view without another read.
@MainActor final class UsageDialog: SurfaceDialog {
    static let metrics = ["Processed", "Fresh input", "Output", "Cache hit rate"]

    let range = UsageRangeControl(labels: UsageRange.allCases.map { "\($0.rawValue)d" },
        trackingMode: .selectOne, target: nil, action: nil)
    let scope = UsageScopeButton(frame: .zero, pullsDown: false)
    let bars = UsageBars()
    let configurations = NSTextField(wrappingLabelWithString: "")
    let metrics: [(title: NSTextField, value: NSTextField)] = UsageDialog.metrics.map { name in
        let title = NSTextField(labelWithString: name)
        title.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        title.textColor = .secondaryLabelColor
        title.setAccessibilityElement(false)
        let value = NSTextField(labelWithString: "–")
        value.font = .monospacedDigitSystemFont(ofSize: 20, weight: .semibold)
        value.setAccessibilityLabel(name)
        return (title, value)
    }
    private(set) lazy var done = button("Done", #selector(finish), key: "\r")
    private(set) var ledger: UsageLedger?
    private(set) var usage: UsageView?
    private(set) var selectedRange = UsageRange.month
    private(set) var agentID: String?
    private var reading: Task<Void, Never>?

    init(agentID: String) {
        self.agentID = agentID
        super.init(title: "Usage")
        cardSize = CGSize(width: 560, height: 420)
        range.setAccessibilityLabel("Token usage range")
        range.identifier = .init("usage.range")
        for (index, days) in UsageRange.allCases.enumerated() {
            range.setToolTip("\(days.rawValue) days", forSegment: index)
            range.setWidth(48, forSegment: index)
        }
        range.selectedSegment = UsageRange.allCases.firstIndex(of: selectedRange) ?? 1
        range.target = self
        range.action = #selector(rangeChanged)
        scope.setAccessibilityLabel("Token usage scope")
        scope.identifier = .init("usage.scope")
        scope.target = self
        scope.action = #selector(scopeChanged)
        configurations.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        configurations.textColor = .secondaryLabelColor
        configurations.setAccessibilityLabel("Configurations")
        let fields: [NSView] = metrics.flatMap { [$0.title, $0.value] }
        let parts: [NSView] = [range, scope, bars, configurations] + fields
        for part in parts { card.addSubview(part) }
        _ = done
        apply()
    }

    required init?(coder: NSCoder) { nil }

    override var keyLoop: [NSView] { [range, scope, done] }

    func load(from client: Conversation) {
        reading?.cancel()
        show("Loading usage…")
        reading = Task { [weak self] in
            do {
                let ledger = try await client.tokenUsage()
                guard let self, !Task.isCancelled else { return }
                self.ledger = ledger
                self.show(nil)
                self.apply()
            } catch is CancellationError {
                return
            } catch {
                guard let self, !Task.isCancelled else { return }
                self.show("Couldn’t load usage. " + error.localizedDescription)
            }
        }
    }

    override func dismiss() {
        reading?.cancel()
        super.dismiss()
    }

    @objc func finish() { dismiss() }

    @objc func rangeChanged() {
        let ranges = UsageRange.allCases
        guard ranges.indices.contains(range.selectedSegment) else { return }
        selectedRange = ranges[range.selectedSegment]
        apply()
    }

    @objc func scopeChanged() {
        agentID = scope.selectedItem?.representedObject as? String
        apply()
    }

    private func apply() {
        guard let ledger else {
            scope.isEnabled = false
            return
        }
        let view = UsageView(ledger.days, roster: ledger.roster, range: selectedRange, agentID: agentID)
        usage = view
        agentID = view.selected?.id
        scope.isEnabled = !view.captains.isEmpty
        rebuildScope(view)
        let totals = view.totals
        let values = [compact(totals.totalTokens), compact(totals.freshInput), compact(totals.outputTokens),
            totals.cacheHitRate.formatted(.percent.precision(.fractionLength(0...1)))]
        for (metric, value) in zip(metrics, values) { metric.value.stringValue = value }
        bars.show(view.daily, days: selectedRange.rawValue)
        configurations.stringValue = view.configurations.isEmpty
            ? "No Captain usage in the last \(selectedRange.rawValue) days."
            : view.configurations.prefix(4).map {
                "\($0.agentName) · \($0.runtimeID) · \($0.modelID) — \(compact($0.totals.totalTokens))"
            }.joined(separator: "\n")
        needsLayout = true
    }

    private func rebuildScope(_ view: UsageView) {
        let ids: [String?] = [nil] + view.captains.map(\.id)
        if scope.menu?.items.map({ $0.representedObject as? String }) != ids
            || scope.itemTitles != ["All Captains"] + view.captains.map(\.name) {
            scope.removeAllItems()
            scope.menu?.addItem(NSMenuItem(title: "All Captains", action: nil, keyEquivalent: ""))
            for captain in view.captains {
                let item = NSMenuItem(title: captain.name, action: nil, keyEquivalent: "")
                item.representedObject = captain.id
                scope.menu?.addItem(item)
            }
        }
        let index = view.captains.firstIndex { $0.id == view.selected?.id }.map { $0 + 1 } ?? 0
        scope.selectItem(at: index)
    }

    private func compact(_ value: Int) -> String {
        value.formatted(.number.notation(.compactName).precision(.fractionLength(0...1)))
    }

    override func layout() {
        super.layout()
        let width = cardSize.width, height = cardSize.height
        range.sizeToFit()
        range.frame.origin = CGPoint(x: 20, y: height - 80)
        scope.frame = CGRect(x: width - 240, y: height - 82, width: 220, height: 28)
        let column = (width - 40) / CGFloat(metrics.count)
        for (index, metric) in metrics.enumerated() {
            let x = 20 + column * CGFloat(index)
            metric.title.frame = CGRect(x: x, y: height - 112, width: column - 8, height: 16)
            metric.value.frame = CGRect(x: x, y: height - 140, width: column - 8, height: 26)
        }
        bars.frame = CGRect(x: 20, y: 150, width: width - 40, height: height - 300)
        configurations.frame = CGRect(x: 20, y: 56, width: width - 40, height: 84)
        status.frame = CGRect(x: 20, y: 14, width: width - 140, height: 32)
        done.frame = CGRect(x: width - 108, y: 14, width: 92, height: 32)
    }
}

final class UsageRangeControl: NSSegmentedControl {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}

final class UsageScopeButton: NSPopUpButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}
