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
    var hover: String? { get }
    var pressed: String? { get }
    func identifier(_ item: Command) -> String
    func text(_ item: Command) -> String
}

extension DisplayScene {
    public var textScale: CGFloat { 1 }
    public var highContrast: Bool { NSWorkspace.shared.accessibilityDisplayShouldIncreaseContrast }

    public func hit(_ point: CGPoint) -> Command? {
        for item in items.reversed() {
            if item.type == .modal { break }
            guard item.bounds.contains(point) else { continue }
            switch item.type {
            case .target: return item
            case .disabled: return nil
            case .fieldFrame: return controls.first { $0.option == item.option }
            default: continue
            }
        }
        return nil
    }
}

public enum Kind: Int32 {
    case fill, stroke, text, symbol, shader, target, percent, value, disabled, photo, menuItem, modal,
        readout, card, candidate, initialText, fieldFrame
}

public enum ControlRole: Int32 {
    case button, check, toggle, radio, tab, disclosure, slider, popup, field, editor, search, link,
        row, message, progress, date, movable, splitter, gridCell, colorWell
}

extension Command {
    public var semanticRole: ControlRole { ControlRole(rawValue: role)! }
    public var type: Kind { Kind(rawValue: kind)! }
    public var bounds: CGRect {
        CGRect(x: CGFloat(box.x), y: CGFloat(box.y), width: CGFloat(box.w), height: CGFloat(box.h))
    }
    public var title: String { String(cString: text) }
}
