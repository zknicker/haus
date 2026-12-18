import AppKit

/// A searchable single-choice list on the Haus surface. The host places it, activates the
/// chosen item and decides where focus lands. The list owns the search field, row focus,
/// pointer, keyboard and accessibility, so every client behaves the same.
@MainActor public final class KitSearchList: NSObject {
    public struct Item {
        public enum Kind { case option, heading, divider }
        public let id: String
        fileprivate(set) public var sourceIndex = 0
        public var title: String
        public var kind = Kind.option
        public var selected = false
        public var enabled = true
        public var icon: String?
        /// Stays visible while a search hides the other options.
        public var pinned = false
        public var available: Bool { kind == .option && enabled }

        public init(id: String, title: String, kind: Kind = .option, selected: Bool = false,
                    enabled: Bool = true, icon: String? = nil, pinned: Bool = false) {
            self.id = id
            self.title = title
            self.kind = kind
            self.selected = selected
            self.enabled = enabled
            self.icon = icon
            self.pinned = pinned
        }
    }

    public enum Dismissal { case cancel, tab(backwards: Bool) }

    public let title: String
    public let surface: KitAnchoredMenu
    public let search: KitMenuSearch?
    public let effort: KitEffortSlider?
    public private(set) var items: [Item]
    public private(set) var empty: NSTextField?
    public private(set) var accessibility: KitSearchListAccessibility?
    /// Called with an index into `items` when a row is chosen by pointer, keyboard or accessibility.
    public var onCommit: ((Int) -> Void)?
    public var onDismiss: ((Dismissal) -> Void)?
    /// Keyboard or accessibility input began, so the host can show focus rings.
    public var onInput: (() -> Void)?
    /// A search changed the rows. The host places the list, then `onFilter` runs once focus settles.
    public var onPlace: (() -> Void)?
    public var onFilter: (() -> Void)?
    public var announce: ((String) -> Void)?
    private let source: [Item]
    private let noun: String
    private let hint: String?
    private weak var previous: NSResponder?
    var typed = ""
    var lastKey: TimeInterval = 0
    var wheel: CGFloat = 0
    private var tracking: NSTrackingArea!

    public static func models(title: String, items: [Item], levels: [String], selected: Int) -> KitSearchList {
        KitSearchList(title: title, items: items, isSelection: true,
            search: KitMenuSearch(placeholder: "Search models", title: "Models"),
            effort: levels.count > 1 ? KitEffortSlider(levels: levels, selected: selected) : nil,
            noun: "models", hint: "Try a model or provider name.")
    }

    public init(title: String, items: [Item], isSelection: Bool, search: KitMenuSearch? = nil,
                effort: KitEffortSlider? = nil, noun: String = "items", hint: String? = nil) {
        self.title = title
        self.source = items.enumerated().map { index, item in
            var row = item
            row.sourceIndex = index
            return row
        }
        self.items = self.source
        self.search = search
        self.effort = effort
        self.noun = noun
        self.hint = hint
        surface = KitAnchoredMenu(rows: Self.rows(items), isSelection: isSelection, header: search, footer: effort)
        super.init()
        tracking = NSTrackingArea(
            rect: .zero, options: [.activeInKeyWindow, .mouseMoved, .mouseEnteredAndExited, .inVisibleRect],
            owner: self)
        surface.addTrackingArea(tracking)
    }

    static func rows(_ items: [Item]) -> [KitAnchoredMenu.Row] {
        items.map {
            switch $0.kind {
            case .heading: .header($0.title)
            case .divider: .separator
            case .option: .item(label: $0.title, selected: $0.selected, enabled: $0.enabled, icon: $0.icon)
            }
        }
    }

    // MARK: Lifecycle

    /// Call after adding the surface to its host and placing it once.
    public func start(fromEnd: Bool = false, animated: Bool) {
        previous = surface.window?.firstResponder
        accessibility = KitSearchListAccessibility(self)
        let available = items.indices.filter { items[$0].available }
        focus((surface.isSelection ? available.first { items[$0].selected } : nil)
            ?? (fromEnd ? available.last : available.first))
        if let search {
            search.onChange = { [weak self] in self?.filter($0) }
            search.onCommand = { [weak self] in self?.command($0) ?? false }
            effort?.slider.leave = { [weak self] in self?.onDismiss?(.cancel) }
            effort?.slider.search = { [weak self] in self?.surface.window?.makeFirstResponder(self?.search?.field) }
            surface.layoutSubtreeIfNeeded()
            surface.window?.makeFirstResponder(search.field)
        }
        KitOverlayMotion.enter(
            surface, from: surface.placementAnchor, scale: surface.isSelection ? 0.95 : 0.9,
            verticalOffset: surface.appearsBelow ? -4 : 4, animated: animated)
    }

    /// Stops input at once, returns focus to `responder` (or what had it before `start`) and animates out.
    public func close(restoring responder: NSResponder? = nil, animated: Bool) {
        surface.isClosing = true
        surface.removeTrackingArea(tracking)
        // Only take focus back from the list's own controls, never from an overlay opened over it.
        if let window = surface.window, let current = window.firstResponder,
            current === search?.field.currentEditor() || current === effort?.slider,
            let target = responder ?? previous
        {
            window.makeFirstResponder(target)
        }
        KitOverlayMotion.exit(surface, toward: surface.placementAnchor, animated: animated)
    }

    public func place(
        anchor: CGRect, viewport: CGRect, palette: Palette, width: CGFloat, trailing: Bool,
        preferAbove: Bool = false, listHeight: CGFloat? = nil
    ) {
        search?.style(palette)
        effort?.style(palette)
        surface.place(
            anchor: anchor, viewport: viewport, palette: palette, width: width, trailing: trailing,
            preferAbove: preferAbove, listHeight: listHeight)
        placeEmpty(palette)
        accessibility?.update()
    }

    private func placeEmpty(_ palette: Palette) {
        guard let empty, let search else { return }
        let message = NSMutableAttributedString(
            string: "No \(noun) match “" + search.field.stringValue + "”",
            attributes: [.font: palette.fonts[7], .foregroundColor: palette[.text]])
        if let hint {
            message.append(NSAttributedString(string: "\n" + hint,
                attributes: [.font: palette.fonts[1], .foregroundColor: palette[.muted]]))
        }
        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        paragraph.minimumLineHeight = 17
        paragraph.paragraphSpacing = 5
        message.addAttribute(.paragraphStyle, value: paragraph, range: NSRange(location: 0, length: message.length))
        empty.attributedStringValue = message
        let width = surface.panel.width - 40
        let y = search.frame.maxY + 18
        empty.frame = CGRect(x: surface.panel.midX - width / 2, y: y, width: width,
            height: min(100, max(0, (effort?.frame.minY ?? surface.panel.maxY) - y)))
    }

    // MARK: Search

    private func filter(_ input: String) {
        let query = input.trimmingCharacters(in: .whitespacesAndNewlines)
        var result: [Item] = []
        var group: Item?
        for item in source {
            switch item.kind {
            case .heading: group = item
            case .divider: if !result.isEmpty { result.append(item) }
            case .option:
                guard query.isEmpty || item.pinned || item.title.localizedCaseInsensitiveContains(query)
                    || group?.title.localizedCaseInsensitiveContains(query) == true else { continue }
                if let group, !result.contains(where: { $0.id == group.id }) { result.append(group) }
                result.append(item)
            }
        }
        items = result
        surface.replaceRows(Self.rows(result))
        empty?.removeFromSuperview()
        empty = nil
        if result.isEmpty {
            let label = NSTextField(wrappingLabelWithString: "")
            empty = label
            surface.addSubview(label)
            announce?("No \(noun) match “\(query)”")
        }
        accessibility = KitSearchListAccessibility(self)
        onPlace?()
        // An empty query returns to the chosen row; typing starts from the first match.
        let chosen = query.isEmpty && surface.isSelection ? result.firstIndex { $0.selected && $0.enabled } : nil
        focus(chosen ?? result.firstIndex(where: \.available))
        onFilter?()
    }

    private func command(_ command: Selector) -> Bool {
        onInput?()
        switch command {
        case #selector(NSResponder.moveDown(_:)): step(1)
        case #selector(NSResponder.moveUp(_:)): step(-1)
        case #selector(NSResponder.insertNewline(_:)): commitFocus()
        case #selector(NSResponder.cancelOperation(_:)):
            if let field = search?.field, !field.stringValue.isEmpty,
                let editor = field.currentEditor() as? NSTextView
            {
                editor.selectAll(nil)
                editor.insertText("", replacementRange: editor.selectedRange())
            } else {
                onDismiss?(.cancel)
            }
        case #selector(NSResponder.insertTab(_:)), #selector(NSResponder.insertBacktab(_:)):
            if let slider = effort?.slider {
                surface.window?.makeFirstResponder(slider)
            } else {
                onDismiss?(.tab(backwards: command == #selector(NSResponder.insertBacktab(_:))))
            }
        default: return false
        }
        return true
    }

    // MARK: Focus

    public func focus(_ index: Int?) {
        surface.focused = index
        if let index { surface.reveal(index) }
        accessibility?.update()
    }

    /// Pointer to keyboard handoff: the hovered enabled row becomes the focus, then hover is cleared.
    private func takeHover() {
        if let hovered = surface.hovered, items.indices.contains(hovered), items[hovered].available { focus(hovered) }
        surface.hovered = nil
        surface.showsFocus = true
    }

    func step(_ direction: Int) {
        takeHover()
        let indices = items.indices.filter { items[$0].available }
        guard !indices.isEmpty else { return }
        let start = indices.firstIndex { $0 == surface.focused } ?? (direction > 0 ? -1 : 0)
        focus(indices[(start + direction + indices.count) % indices.count])
    }

    /// Space continues a multiword match, but still activates an exact choice.
    @discardableResult func match(_ text: String, timestamp: TimeInterval) -> Bool {
        if timestamp - lastKey > 0.5 { typed = "" }
        let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive]
        if text == " " {
            guard !typed.isEmpty else { return false }
            if let index = surface.focused, items[index].title.compare(typed, options: options) == .orderedSame {
                return false
            }
        }
        let repeats = typed == text
        let prefix = repeats ? typed : typed + text
        let start = surface.focused.map { repeats || prefix.count == 1 ? $0 + 1 : $0 } ?? 0
        let order = Array(start..<items.count) + Array(0..<start)
        guard let index = order.first(where: {
            items[$0].available && items[$0].title.range(of: prefix, options: options.union(.anchored)) != nil
        }) else { return false }
        typed = prefix
        lastKey = timestamp
        focus(index)
        return true
    }

    public func commitFocus() {
        takeHover()
        if let index = surface.focused { commit(index) }
    }

    func commit(_ index: Int) {
        if items.indices.contains(index), items[index].available { onCommit?(index) }
    }

}
