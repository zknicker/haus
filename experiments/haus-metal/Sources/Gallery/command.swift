import AppKit

enum Action: Int32 {
    case none, open, theme, pause, reset, variant, palette, amount, toggle, trigger, size, speed, choose
    case select, flag, panel, notice, menu, edit, clear, submit, attach, copy, model, project, device
    case typeSize, search, date, reply, order, remove, step, effort, lift, move, drop, cancel, split, react, color,
        tint, peek, preview, answer, closeTab, openTab, saturation, hue
    case boardCard, boardHandle, boardLift, boardPreview, boardLane, boardCancel
    case dueDate, calendarMonth, calendarDay, calendarClear, repository, openProject, nativePicker
    case saveMode
}

enum Input: Int32 { case field, notes, message, prompt, search, command, answer, code, oneTimeCode, hex }

enum Copy: Int32 { case target, snippet, sent, link, color, name, draft, markdown, history, message, issueCode, issueLink }

enum MenuDecoration: Int32 { case header = 1, separator }

extension Command {
    var copyContent: Copy? { action == .copy ? Copy(rawValue: value) : nil }
    var action: Action { Action(rawValue: option)! }
    var isSticker: Bool {
        (action == .react && semanticRole == .check) || (action == .panel && semanticRole == .popup && control_key == -1)
    }
    var menuDecoration: MenuDecoration? { MenuDecoration(rawValue: selected >> 2) }
    var menuSelected: Bool { selected & 1 != 0 }
    var menuEnabled: Bool { menuDecoration == nil && selected & 2 == 0 }
    var adjustable: Bool { semanticRole == .slider || isSidebarSplitter }
    var controlID: KitControlID {
        let key: Int32
        switch action {
        case .submit, .search, .split, .hue, .saturation, .amount: key = control_key
        default: key = control_key == 0 ? value : control_key
        }
        return KitControlID(option, role: role, value: key)
    }
    var id: String { controlID.rawValue }
}

extension Scene {
    static func storyIndex() -> ([Command], [String: [Int]]) {
        var index = [Command](repeating: Command(), count: 256)
        let count = Int(gallery_index(&index, Int32(index.count)))
        precondition(count > 0 && count <= index.count)
        var layer = ""
        var pages: [Command] = []
        var layers: [String: [Int]] = [:]
        for entry in index.prefix(count) {
            if entry.menuDecoration == .header {
                layer = entry.title
            } else {
                layers[layer, default: []].append(pages.count)
                pages.append(entry)
            }
        }
        return (pages, layers)
    }

    var story: StoryID { StoryID(rawValue: state.page)! }
    var current: Command { pages.first { $0.value == state.page }! }
    var focused: Command? { controls.first { $0.id == focus } }
    var modal: Bool { items.contains { $0.type == .modal } }
    var visiblePages: [Command] { controls.filter { $0.action == .open } }
    var accessibleItems: ArraySlice<Command> {
        guard let i = items.lastIndex(where: { $0.type == .modal }) else { return items[...] }
        return items[i...]
    }

    func identifier(_ item: Command) -> String { item.id }
    func text(_ item: Command) -> String {
        if item.type == .target {
            switch item.action {
            case .search: return query.isEmpty ? "Search" : query
            case .edit: return draft.isEmpty ? item.title : draft
            default: return item.semanticRole == .message ? readableText(item) : item.title
            }
        }
        if item.type == .composerReply { return state.reply == 2 ? "You" : "Blippy" }
        guard item.type == .value else { return item.title }
        switch item.title {
        case "submitted": return submitted
        case "sent context": return sentContext
        case "attachment": return attachment
        case "draft": return draft
        case "tint": return state.colorHex
        case "date": return date.formatted(date: .abbreviated, time: state.variant == 1 ? .shortened : .omitted)
        case "due-date", "calendar-month", "calendar-weekday", "calendar-day":
            return IssueCalendar.text(item.title, item.value)
        case "tokens":
            let format = IntegerFormatStyle<Int32>.number.locale(Locale(identifier: "en_US"))
            return item.value < 10_000 ? item.value.formatted(format)
                : item.value.formatted(format.notation(.compactName).precision(.fractionLength(0...1)))
        case "token-rate":
            return (Double(item.value) / 1000).formatted(.percent.precision(.fractionLength(0...1)))
        case "points": return String(format: "%g pt", Double(item.value) / 1000)
        case "overflow": return "+\(item.value)"
        case "count": return item.value > 99 ? "99+" : String(item.value)
        case "hex": return hex(item.value)
        default: preconditionFailure(item.title)
        }
    }

    func hex(_ index: Int32) -> String {
        let palette = light == 0 ? Theme.dark : Theme.light
        let values: [Theme.Ink] = [.accent, .success, .warning, .danger]
        return String(format: "#%06X", palette[values[Int(index)].rawValue] >> 8)
    }

    func readableText(_ item: Command) -> String {
        if item.copyContent == .markdown { return richMarkdown(item.title, palette: Palette(self)).string }
        if item.copyContent == .history { return history }
        return item.copyContent == .sent ? submitted : item.title
    }
}
