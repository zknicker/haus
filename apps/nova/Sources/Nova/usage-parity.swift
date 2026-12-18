import AppKit
import NovaClient

extension Parity {
    private struct UsageRequest: Decodable {
        let agentId, agentName, otherId, otherName: String
    }

    struct UsageMetrics: Encodable {
        let days: Int
        let scope: String
        let processed, freshInput, output, cacheHitRate: String
        let totals: TokenTotals
    }

    struct UsageReport: Encodable {
        let agentId: String
        let month, week, allWeek, otherWeek: UsageMetrics
        let options: [String]
        let keyboard, covered, focusRestored: Bool
    }

    static func usage(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(UsageRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.connection == .live, client.selected?.isAll == true else {
            throw Failure(reason: "Usage must start live from #all")
        }
        guard let row = surface.buttons.first(where: { surface.sidebarRow($0)?.chat?.captainID == request.agentId }),
            window.makeFirstResponder(row), let menu = surface.sidebarMenu(row), let item = menu.item(withTitle: "Profile")
        else { throw Failure(reason: "The Captain row does not offer Profile") }
        menu.performActionForItem(at: menu.index(of: item))
        try await wait("Load the Captain profile") { surface.openCaptainProfile?.profile?.agentID == request.agentId }
        guard let profile = surface.openCaptainProfile, let open = buttons(in: profile).first(where: { $0.title == "Usage" })
        else { throw Failure(reason: "The Captain profile has no Usage button") }
        try hit(open, in: surface)
        try await wait("Open Usage scoped to the Captain") { surface.openUsage?.usage != nil }
        guard let dialog = surface.openUsage, surface.openCaptainProfile == nil else {
            throw Failure(reason: "Usage did not replace the Captain profile")
        }
        let controls: [NSView] = [dialog.range, dialog.scope, dialog.done, dialog.bars]
        guard dialog.isAccessibilityElement(), dialog.accessibilityLabel() == "Usage",
            dialog.accessibilitySubrole() == .dialog, dialog.isAccessibilityModal()
        else { throw Failure(reason: "Usage is not exposed as a labeled modal dialog") }
        guard dialog.range.accessibilityLabel() == "Token usage range",
            dialog.scope.accessibilityLabel() == "Token usage scope"
        else { throw Failure(reason: "Missing range or scope label") }
        guard dialog.metrics.map({ $0.value.accessibilityLabel() ?? "" }) == UsageDialog.metrics
        else { throw Failure(reason: "Missing metric label") }
        // AppKit can expose the control's cell or individual segments instead of the view.
        let children = dialog.accessibilityChildren() as? [NSObject] ?? []
        for control in controls {
            let parts = NSAccessibility.unignoredChildren(from: [control]) as? [NSObject] ?? []
            guard !parts.isEmpty, parts.allSatisfy(children.contains) else {
                throw Failure(reason: "Usage omitted \(Swift.type(of: control)) from accessible children")
            }
        }
        guard dialog.selectedRange == .month, dialog.scope.titleOfSelectedItem == request.agentName,
            dialog.agentID == request.agentId
        else { throw Failure(reason: "Usage did not open on 30 days scoped to \(request.agentName)") }
        let covered = try verifyUsageCovered(dialog, row: row, in: surface)
        let keyboard = try verifyUsageKeys(dialog, in: window)
        let month = try metrics(dialog)

        try chooseRange(.week, in: dialog, surface: surface)
        let week = try metrics(dialog)
        guard week.scope == request.agentName else { throw Failure(reason: "The range change dropped the Agent filter") }
        let options = dialog.scope.itemTitles
        guard options.first == "All Captains", options.contains(request.agentName), options.contains(request.otherName)
        else { throw Failure(reason: "The Agent filter does not list every Captain") }
        try chooseScope("All Captains", id: nil, in: dialog)
        let allWeek = try metrics(dialog)
        try chooseScope(request.otherName, id: request.otherId, in: dialog)
        let otherWeek = try metrics(dialog)
        try chooseScope(request.agentName, id: request.agentId, in: dialog)
        guard dialog.selectedRange == .week, try metrics(dialog).totals == week.totals else {
            throw Failure(reason: "Returning to the Captain did not restore its 7-day totals")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))

        guard window.makeFirstResponder(dialog.range) else { throw Failure(reason: "Could not refocus the range") }
        try chatKey(dialog.range, 53)
        guard surface.openUsage == nil, window.firstResponder === row else {
            throw Failure(reason: "Escape did not close Usage and return focus to the Captain row")
        }
        return UsageReport(agentId: request.agentId, month: month, week: week, allWeek: allWeek,
            otherWeek: otherWeek, options: options, keyboard: keyboard, covered: covered, focusRestored: true)
    }

    private static func metrics(_ dialog: UsageDialog) throws -> UsageMetrics {
        guard let usage = dialog.usage, let scope = dialog.scope.titleOfSelectedItem else {
            throw Failure(reason: "Usage has no view")
        }
        let values = dialog.metrics.map(\.value.stringValue)
        guard values.count == 4, !values.contains("–"),
            dialog.bars.values.count == usage.range.rawValue, dialog.bars.values.reduce(0, +) == usage.totals.totalTokens
        else { throw Failure(reason: "Usage metrics or daily bars disagree with the ledger") }
        return UsageMetrics(days: usage.range.rawValue, scope: scope, processed: values[0], freshInput: values[1],
            output: values[2], cacheHitRate: values[3], totals: usage.totals)
    }

    private static func chooseRange(_ range: UsageRange, in dialog: UsageDialog, surface: Surface) throws {
        let control = dialog.range
        let point = control.convert(CGPoint(x: control.bounds.midX, y: control.bounds.midY), to: surface.superview)
        guard control.isEnabled, !control.isHiddenOrHasHiddenAncestor, surface.hitTest(point) === control,
            let index = UsageRange.allCases.firstIndex(of: range)
        else { throw Failure(reason: "The range control is unreachable") }
        control.selectedSegment = index
        control.sendAction(control.action, to: control.target)
        guard dialog.selectedRange == range, dialog.usage?.range == range else {
            throw Failure(reason: "Choosing \(range.rawValue) days did not change the range")
        }
    }

    private static func chooseScope(_ title: String, id: String?, in dialog: UsageDialog) throws {
        let popup = dialog.scope
        guard popup.isEnabled, !popup.isHiddenOrHasHiddenAncestor, let menu = popup.menu,
            let index = menu.items.firstIndex(where: { $0.title == title && $0.representedObject as? String == id })
        else { throw Failure(reason: "The Agent filter does not offer \(title)") }
        menu.performActionForItem(at: index)
        guard popup.titleOfSelectedItem == title, dialog.agentID == id, dialog.usage?.selected?.id == id else {
            throw Failure(reason: "The Agent filter did not commit \(title)")
        }
    }

    private static func verifyUsageCovered(_ dialog: UsageDialog, row: NSView, in surface: Surface) throws -> Bool {
        let point = row.convert(CGPoint(x: row.bounds.midX, y: row.bounds.midY), to: surface.superview)
        guard let hit = surface.hitTest(point), hit === dialog || hit.isDescendant(of: dialog) else {
            throw Failure(reason: "Usage left the window behind it interactive")
        }
        return true
    }

    private static func verifyUsageKeys(_ dialog: UsageDialog, in window: NSWindow) throws -> Bool {
        guard window.firstResponder === dialog.range else { throw Failure(reason: "Usage did not focus the range") }
        guard dialog.range.nextKeyView === dialog.scope, dialog.scope.nextKeyView === dialog.done,
            dialog.done.nextKeyView === dialog.range
        else { throw Failure(reason: "Tab leaves the Usage dialog") }
        window.selectNextKeyView(nil)
        guard window.firstResponder === dialog.scope else { throw Failure(reason: "Tab did not reach the Agent filter") }
        window.selectPreviousKeyView(nil)
        guard window.firstResponder === dialog.range else { throw Failure(reason: "Shift-Tab did not return to the range") }
        return true
    }

    private static func buttons(in view: NSView) -> [NSButton] {
        view.subviews.flatMap { ($0 as? NSButton).map { [$0] } ?? buttons(in: $0) }
    }
}
