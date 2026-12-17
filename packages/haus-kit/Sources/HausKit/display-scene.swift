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
    var focus: String? { get }
    var hover: String? { get }
    var pressed: String? { get }
    func identifier(_ item: Command) -> String
    func text(_ item: Command) -> String
}

public enum Kind: Int32 { case fill, stroke, text, symbol, shader, target, percent, value }

public extension Command {
    var type: Kind { Kind(rawValue: kind)! }
    var bounds: CGRect {
        CGRect(x: CGFloat(box.x), y: CGFloat(box.y), width: CGFloat(box.w), height: CGFloat(box.h))
    }
    var title: String { String(cString: text) }
}
