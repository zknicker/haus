import AppKit

enum Action: Int32 {
    case none, open, theme, pause, reset, variant, palette, amount, toggle, trigger, size, speed, choose
}

enum Kind: Int32 { case fill, stroke, text, symbol, shader, target, percent }

extension Command {
    var type: Kind { Kind(rawValue: kind)! }
    var bounds: CGRect {
        CGRect(x: CGFloat(box.x), y: CGFloat(box.y), width: CGFloat(box.w), height: CGFloat(box.h))
    }
    var title: String { String(cString: text) }
    var action: Action { Action(rawValue: option)! }
    var id: String {
        if [.pause, .trigger].contains(action) { return String(option) }
        return "\(option)/\(action == .amount ? 0 : value)/\(title)"
    }
}

@MainActor final class Scene {
    private(set) var state = GalleryState()
    private(set) var items: [Command] = []
    private(set) var controls: [Command] = []
    private(set) var size: CGSize = .zero
    var focus: String?
    var hover: String?
    var pressed: String?
    var changed: () -> Void = {}
    var animated: Bool {
        state.paused == 0 && items.contains { $0.type == .shader && [0, 1, 4].contains($0.option) }
    }
    var pages: [Command] { controls.filter { $0.action == .open } }
    var current: Command { pages.first { $0.value == state.page }! }

    init() {
        resize(CGSize(width: 1200, height: 836))
        let first = pages[0]
        send(first)
        if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { send(.pause) }
    }

    func resize(_ next: CGSize) {
        guard next != size else { return }
        size = next
        rebuild()
    }

    func send(_ control: Command) { send(control.action, control.value) }

    func send(_ action: Action, _ value: Int32 = 0) {
        if action == .open {
            focus = nil
            hover = nil
        }
        gallery_event(&state, action.rawValue, value)
        rebuild()
        changed()
    }

    private func rebuild() {
        var commands = [Command](repeating: Command(), count: 512)
        let capacity = Int32(commands.count)
        let count = gallery_scene(&state, Float(size.width), Float(size.height), &commands, capacity)
        precondition(count <= capacity)
        items = Array(commands.prefix(Int(count)))
        controls = items.filter { $0.type == .target }
        if let focus, !controls.contains(where: { $0.id == focus }) { self.focus = nil }
        if let hover, !controls.contains(where: { $0.id == hover }) { self.hover = nil }
    }

    func hit(_ point: CGPoint) -> Command? { controls.last { $0.bounds.contains(point) } }

    func drag(_ control: Command, to x: CGFloat) {
        let rect = control.bounds.insetBy(dx: 7, dy: 0)
        send(.amount, Int32((100 * (x - rect.minX) / rect.width).rounded()))
    }

    func moveFocus(backwards: Bool) {
        let i = controls.firstIndex { $0.id == focus } ?? (backwards ? 0 : -1)
        focus = controls[(i + (backwards ? -1 : 1) + controls.count) % controls.count].id
        changed()
    }
}
