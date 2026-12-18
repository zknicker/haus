import AppKit

#if SWIFT_PACKAGE
    import Display
#endif

public enum RendererError: Error { case noGPU, capture }

@MainActor public protocol DisplayScene {
    var size: CGSize { get }
    var items: [Command] { get }
    var controls: [Command] { get }
    var light: Int32 { get }
    var textScale: CGFloat { get }
    var highContrast: Bool { get }
    var focus: String? { get }
    var focusRing: String? { get }
    var composerFocused: Bool { get }
    var pointer: CGPoint? { get }
    var stickerViews: [KitSticker] { get }
    var hover: String? { get }
    var pressed: String? { get }
    func identifier(_ item: Command) -> String
    func text(_ item: Command) -> String
    func photo(_ item: Command) -> NSImage?
}

extension DisplayScene {
    public func photo(_ item: Command) -> NSImage? { NSImage(named: item.title) }
    public var textScale: CGFloat { 1 }
    public var focusRing: String? { focus }
    public var pointer: CGPoint? { nil }
    public var stickerViews: [KitSticker] { [] }
    public var composerFocused: Bool {
        guard let focus else { return false }
        return controls.contains { $0.semanticRole == .editor && identifier($0) == focus }
    }
    func composerEdge(_ shell: Command) -> Theme.Ink {
        if shell.ink == Theme.Ink.danger.rawValue { return .danger }
        return composerFocused ? .composer_focus : .field_border
    }
    public var highContrast: Bool { NSWorkspace.shared.accessibilityDisplayShouldIncreaseContrast }

    public func controlFrame(_ target: Command) -> Command {
        guard [.message, .field, .editor, .search, .tab].contains(target.semanticRole),
            let frame = items.last(where: {
                $0.type == .controlFrame && $0.option == target.option && $0.bounds.contains(target.bounds)
            })
        else { return target }
        return frame
    }

    public func hit(_ point: CGPoint) -> Command? {
        var padding: Command?
        for i in items.indices.reversed() {
            let item = items[i]
            if item.type == .modal { break }
            guard item.bounds.contains(point) else { continue }
            switch item.type {
            case .target: return item
            case .disabled: return nil
            case .controlFrame:
                if padding == nil, items.indices.contains(i + 1), items[i + 1].type == .target {
                    padding = items[i + 1]
                }
            default: continue
            }
        }
        return padding
    }
}

extension DisplayScene {
    var hiddenItems: IndexSet {
        var hidden = IndexSet()
        for (i, region) in items.enumerated() where region.type == .reveal {
            let active =
                pointer.map(region.bounds.contains) == true
                || controls.contains {
                    guard region.bounds.contains(CGPoint(x: $0.bounds.midX, y: $0.bounds.midY)) else {
                        return false
                    }
                    let id = identifier($0)
                    return id == hover || id == focusRing
                }
            if !active { hidden.insert(integersIn: i + 1..<i + 1 + Int(region.value)) }
        }
        return hidden
    }
}

public enum Kind: Int32 {
    case fill, stroke, text, symbol, shader, target, percent, value, disabled, photo, menuItem, modal,
        readout, card, candidate, initialText, controlFrame, reveal, swatch, colorArea, hue, disclosureBody,
        controlAppearance, sticker, scrollShadow, composer, composerReply, composerFiles, attachmentMark, splitRange
}

public enum ControlRole: Int32 {
    case button, check, toggle, radio, tab, disclosure, slider, popup, field, editor, search, link,
        row, message, progress, date, movable, splitter, gridCell, colorWell, status, checkbox,
        segment
}

extension Command {
    public var semanticRole: ControlRole { ControlRole(rawValue: role)! }
    public var type: Kind { Kind(rawValue: kind)! }
    public var bounds: CGRect {
        CGRect(x: CGFloat(box.x), y: CGFloat(box.y), width: CGFloat(box.w), height: CGFloat(box.h))
    }
    public var title: String { String(cString: text) }
}
