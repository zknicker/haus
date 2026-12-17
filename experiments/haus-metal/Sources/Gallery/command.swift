import AppKit

enum Action: Int32 {
    case none, open, theme, pause, reset, variant, palette, amount, toggle, trigger, size, speed, choose
    case select, flag, panel, notice, menu, edit, clear, submit, attach, copy, model, project, device
    case typeSize, search, date, reply, order, remove, step, effort, lift, move, drop, cancel, split, react, color,
        tint, peek, preview, answer, closeTab, openTab, saturation, hue
}

enum Input: Int32 { case field, notes, message, prompt, search, command, answer, code, oneTimeCode, hex }

enum Copy: Int32 { case target, snippet, sent, link, color, name, draft, markdown, history, message }

extension Command {
    var copyContent: Copy? { action == .copy ? Copy(rawValue: value) : nil }
    var action: Action { Action(rawValue: option)! }
    var adjustable: Bool { semanticRole == .slider || semanticRole == .splitter }
    var id: String {
        switch action {
        case .submit, .search, .split, .hue, .saturation: return String(option)
        case .order: return "\(option)/\(title)"
        case .react: return "\(option)/\(role)/\(value)"
        case .amount: return semanticRole == .slider ? String(option) : "\(option)/button"
        case .open, .variant, .choose, .select, .edit, .pause, .trigger:
            return "\(option)/\(value)"
        default: return "\(option)/\(value)/\(title)"
        }
    }
}

extension Scene {
    func identifier(_ item: Command) -> String { item.id }
    func text(_ item: Command) -> String {
        if item.type == .target {
            switch item.action {
            case .search: return query.isEmpty ? "Search" : query
            case .edit: return draft.isEmpty ? item.title : draft
            default: return item.semanticRole == .message ? readableText(item) : item.title
            }
        }
        guard item.type == .value else { return item.title }
        switch item.title {
        case "submitted": return submitted
        case "sent context": return sentContext
        case "attachment": return attachment
        case "draft": return draft
        case "tint": return state.colorHex
        case "date": return date.formatted(date: .abbreviated, time: state.variant == 1 ? .shortened : .omitted)
        case "points": return String(format: "%g pt", Double(item.value) / 1000)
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
        if item.copyContent == .markdown { return inlineMarkdown(item.title, palette: Palette(self)).string }
        if item.copyContent == .history { return history }
        return item.copyContent == .sent ? submitted : item.title
    }
}
