import AppKit
import HausModels
import NovaClient

/// The From, Chat and Time filters of message search, each a native pop-up, plus Clear filters.
final class ChatSearchFilters: NSStackView {
    let from = ChatSearchFilters.popup("Filter by from")
    let chat = ChatSearchFilters.popup("Filter by chat")
    let time = ChatSearchFilters.popup("Filter by time")
    let clear = NSButton(title: "Clear filters", target: nil, action: nil)
    var changed: () -> Void = {}
    var first: NSView { from }
    var last: NSView { clear }

    var selection: ChatSearchFilter {
        ChatSearchFilter(
            agentID: from.selectedItem?.representedObject as? String,
            chatID: chat.selectedItem?.representedObject as? String,
            window: (time.selectedItem?.representedObject as? String).flatMap(ChatSearchFilter.Window.init) ?? .any)
    }

    init() {
        super.init(frame: .zero)
        orientation = .horizontal
        alignment = .centerY
        spacing = 4
        for (title, popup) in [("From", from), ("Chat", chat), ("Time", time)] {
            let label = NSTextField(labelWithString: title)
            label.font = .systemFont(ofSize: 12)
            label.textColor = .secondaryLabelColor
            label.setAccessibilityElement(false)
            popup.target = self
            popup.action = #selector(picked)
            addArrangedSubview(label)
            addArrangedSubview(popup)
            setCustomSpacing(16, after: popup)
        }
        for window in ChatSearchFilter.Window.allCases { Self.add(window.title, window.rawValue, to: time) }
        clear.controlSize = .small
        clear.bezelStyle = .push
        clear.target = self
        clear.action = #selector(clearAll)
        clear.isHidden = true
        addArrangedSubview(clear)
        from.nextKeyView = chat
        chat.nextKeyView = time
        time.nextKeyView = clear
    }

    required init?(coder: NSCoder) { nil }

    func reset(chats: [ChatSummary], agents: [AgentSummary]) {
        fill(from, any: "Anyone", agents.map { ($0.displayName, $0.id) }, keeping: nil)
        fill(chat, any: "Any", chats.map { (Self.title($0), $0.id) }, keeping: nil)
        time.selectItem(at: 0)
        clear.isHidden = true
    }

    /// Refreshes choices and reports whether a chosen Chat or author disappeared.
    func update(chats: [ChatSummary], agents: [AgentSummary]) -> Bool {
        let before = selection
        fill(from, any: "Anyone", agents.map { ($0.displayName, $0.id) }, keeping: before.agentID)
        fill(chat, any: "Any", chats.map { (Self.title($0), $0.id) }, keeping: before.chatID)
        clear.isHidden = !selection.isFiltered
        return selection != before
    }

    /// Chooses the option with this id and sends the pop-up's action, as picking it from the menu does.
    func choose(_ popup: NSPopUpButton, id: String?) -> Bool {
        guard popup.isEnabled, !popup.isHiddenOrHasHiddenAncestor,
            let index = popup.itemArray.firstIndex(where: { $0.representedObject as? String == id })
        else { return false }
        popup.selectItem(at: index)
        return popup.sendAction(popup.action, to: popup.target) && popup.indexOfSelectedItem == index
    }

    @objc private func picked(_ sender: NSPopUpButton) {
        clear.isHidden = !selection.isFiltered
        changed()
    }

    @objc private func clearAll() {
        for popup in [from, chat, time] { popup.selectItem(at: 0) }
        clear.isHidden = true
        window?.makeFirstResponder((superview as? ChatSearchPanel)?.search)
        changed()
    }

    private func fill(_ popup: NSPopUpButton, any: String, _ options: [(String, String)], keeping id: String?) {
        let current: [(String, String?)] = [(any, nil)] + options.map { ($0.0, Optional($0.1)) }
        let existing = popup.itemArray.map { ($0.title, $0.representedObject as? String) }
        if existing.elementsEqual(current, by: { $0.0 == $1.0 && $0.1 == $1.1 }) { return }
        popup.removeAllItems()
        for (title, value) in current { Self.add(title, value, to: popup) }
        popup.selectItem(at: current.firstIndex { $0.1 == id && id != nil } ?? 0)
    }

    /// Adds through the menu, unlike `addItem(withTitle:)`, so two Chats with one name stay distinct choices.
    private static func add(_ title: String, _ value: String?, to popup: NSPopUpButton) {
        let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        item.representedObject = value
        popup.menu?.addItem(item)
    }

    private static func popup(_ label: String) -> NSPopUpButton {
        let popup = NSPopUpButton(frame: .zero, pullsDown: false)
        popup.controlSize = .small
        popup.font = .systemFont(ofSize: 12)
        popup.setAccessibilityLabel(label)
        return popup
    }

    static func title(_ chat: ChatSummary) -> String {
        chat.kind == .channel ? "#" + (chat.name ?? "channel") : chat.peerAgentDisplayName ?? "DM"
    }
}
