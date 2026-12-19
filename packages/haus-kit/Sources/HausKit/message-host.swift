import AppKit
#if SWIFT_PACKAGE
    import Display
#endif

/// Coordinates are in the transcript document, even for a row with its own text view.
public struct KitMessageTarget {
    let box, fullBounds: CGRect
    let text: String
    let reactions: Set<String>
    let writable: Bool
    let viewTurn: (@MainActor () -> Void)?

    public init(box: CGRect, fullBounds: CGRect, text: String, reactions: Set<String>, writable: Bool,
                viewTurn: (@MainActor () -> Void)? = nil) {
        self.box = box
        self.fullBounds = fullBounds
        self.text = text
        self.reactions = reactions
        self.writable = writable
        self.viewTurn = viewTurn
    }

    var selected: UInt64 {
        guard !reactions.isEmpty else { return 0 }
        var mask: UInt64 = 0
        for index in 0..<64 {
            guard let glyph = kit_reaction(Int32(index)) else { break }
            if reactions.contains(String(cString: glyph)) { mask |= 1 << index }
        }
        return mask
    }
}

@MainActor public protocol KitMessageHost: NSView {
    var actions: MessageActions { get }
    var messageScroll: KitMessageScrollView { get }
    var messageScope: String? { get }
    var messageLight: Int32 { get }
    var motionAllowed: Bool { get }
    func messageID(at point: CGPoint) -> String?
    func messageTarget(_ id: String) -> KitMessageTarget?
    func scheduleCopyMotion()
    func messageMenuChanged()
    func restoreMessageFocus(_ control: NSUserInterfaceItemIdentifier?)
    func reply(to id: String)
    func react(to id: String, emoji: String)
}
