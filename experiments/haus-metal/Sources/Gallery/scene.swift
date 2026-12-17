import AppKit

@MainActor final class Scene: DisplayScene {
    var light: Int32 { state.light }
    var textScale: CGFloat { CGFloat(13 + state.type_size) / 13 }

    private(set) var state = GalleryState()
    private(set) var items: [Command] = []
    private(set) var controls: [Command] = []
    private(set) var size = CGSize(width: 1200, height: 836)
    private(set) var menus: [String: [Command]] = [:]
    private(set) var draft = ""
    private var sent: [(context: String, text: String)] = []
    var submitted: String { sent.last?.text ?? "" }
    var sentContext: String { sent.last?.context ?? "" }
    var history: String {
        sent.map { ($0.context.isEmpty ? "You" : $0.context) + "\n" + $0.text }.joined(separator: "\n\n")
    }
    private(set) var attachment = "Brief.pdf"
    private(set) var query = ""
    private(set) var date = Date()
    private(set) var first = 0
    private(set) var generation = 0
    private var transientNotice: Timer?
    private var rows: [Int32] = []
    let pages: [Command]
    var focus: String?
    var keyboardNavigation = false
    var focusRing: String? { keyboardNavigation ? focus : nil }
    var pointer: CGPoint?
    var hover: String?
    var pressed: String?
    var changed: () -> Void = {}
    var reduceMotion: Bool { state.reduce_motion != 0 }
    var motionEnabled: Bool { state.paused == 0 && !reduceMotion }
    var animated: Bool {
        motionEnabled && items.contains { $0.type == .shader && [0, 1, 4, 5, 6, 8, 9].contains($0.option) }
    }
    var current: Command { pages.first { $0.value == state.page }! }
    var focused: Command? { controls.first { $0.id == focus } }
    var modal: Bool { items.contains { $0.type == .modal } }
    var visiblePages: [Command] { controls.filter { $0.action == .open } }
    var accessibleItems: ArraySlice<Command> {
        guard let i = items.lastIndex(where: { $0.type == .modal }) else { return items[...] }
        return items[i...]
    }

    init() {
        var index = [Command](repeating: Command(), count: 256)
        let count = gallery_index(&index, 256)
        precondition(count > 0 && count <= index.count)
        pages = Array(index.prefix(Int(count)))
        rows = pages.map(\.value)
        state.reduce_motion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 1 : 0
        send(pages[0])
    }

    func setReduceMotion(_ reduce: Bool) {
        if reduce != reduceMotion {
            state.reduce_motion = reduce ? 1 : 0
            rebuild()
        }
        changed()
    }

    func resize(_ next: CGSize) {
        guard next != size else { return }
        size = next
        rebuild()
    }

    func filter(_ value: String) {
        query = value
        rows = pages.filter { value.isEmpty || $0.title.localizedCaseInsensitiveContains(value) }.map(\.value)
        first = 0
        rebuild()
        changed()
    }

    func scroll(_ delta: Int) {
        let limit = max(0, rows.count - visiblePages.count)
        if delta > 0 && first + visiblePages.count == rows.count { return }
        first = min(limit, max(0, first + delta))
        rebuild()
        changed()
    }

    func reveal(_ page: Command) {
        guard let index = rows.firstIndex(of: page.value),
            !visiblePages.contains(where: { $0.value == page.value })
        else { return }
        first = min(max(0, rows.count - visiblePages.count), max(0, index - 5))
        rebuild()
        if !visiblePages.contains(where: { $0.value == page.value }) {
            first = max(0, index - 5)
            rebuild()
        }
        changed()
    }

    func adjacentPage(_ page: Command, step: Int) -> Command? {
        guard let i = rows.firstIndex(of: page.value) else { return nil }
        let next = rows[(i + step + rows.count) % rows.count]
        return pages.first { $0.value == next }
    }

    func edit(_ value: String, lines: Int = 1) {
        draft = value
        if items.contains(where: { $0.type == .candidate }) { state.selection = 0 }
        state.typed = Int32(clamping: value.trimmingCharacters(in: .whitespacesAndNewlines).count)
        if items.contains(where: { $0.type == .target && $0.action == .color }) {
            state.typed = state.readHex(value) ? 7 : 0
            state.copied = 0
        }
        state.lines = Int32(min(4, lines))
        state.matches = 0
        for item in items
        where item.type == .candidate && (value.isEmpty || item.title.localizedCaseInsensitiveContains(value)) {
            state.matches |= 1 << item.value
        }
        rebuild()
        changed()
    }

    func fitReceipt(_ height: Int32) -> Bool {
        guard height > 0, height != state.receipt_height else { return false }
        state.receipt_height = height
        rebuild()
        return true
    }

    func pickDate(_ value: Date) {
        date = value
        rebuild()
        changed()
    }

    func updateDueCalendar(_ value: GalleryCalendar) {
        state.due_calendar = value
        rebuild()
        changed()
    }

    func attach(_ file: String) {
        attachment = file
        send(.attach, 1)
    }

    func setMenuAnchor(_ point: CGPoint, in control: Command) {
        let rect = controlFrame(control).bounds
        state.anchor_x = Float(point.x - rect.minX)
        state.anchor_y = Float(point.y - rect.minY)
    }

    func send(_ control: Command) { send(control.action, control.value) }

    func showNotice(_ notice: Int32, timeout: TimeInterval? = 4, onExpire: (@MainActor @Sendable () -> Void)? = nil) {
        transientNotice?.invalidate()
        transientNotice = nil
        send(.notice, notice)
        guard let timeout else { return }
        let timer = Timer(timeInterval: timeout, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, self.state.notice == notice else { return }
                if let onExpire { onExpire() } else { self.send(.notice, 0) }
            }
        }
        transientNotice = timer
        RunLoop.main.add(timer, forMode: .common)
    }

    func send(_ action: Action, _ value: Int32 = 0) {
        switch action {
        case .open, .reset, .variant, .choose:
            if action == .open {
                focus = nil
                if !rows.contains(value) {
                    query = ""
                    rows = pages.map(\.value)
                }
            }
            generation += 1
            transientNotice?.invalidate()
            transientNotice = nil
            pointer = nil
            hover = nil
            draft = ""
            sent.removeAll()
            attachment = "Brief.pdf"
            date = Date()
        case .submit:
            let body = draft.trimmingCharacters(in: .whitespacesAndNewlines)
            let reply = state.reply != 0 ? "Reply to Blippy" : nil
            let file = state.attached != 0 ? attachment : nil
            let context = [reply, body.isEmpty ? nil : file].compactMap { $0 }.joined(separator: " · ")
            sent.append((context, body.isEmpty ? file ?? "" : body))
            state.has_context = sentContext.isEmpty ? 0 : 1
            draft = ""
            state.typed = 0
            state.lines = 0
        case .panel
        where value == 0 && controls.contains(where: { $0.action == .edit && $0.value == Input.hex.rawValue }):
            draft = state.colorHex
            state.typed = 7
        case .panel where value == 0 && modal && controls.contains(where: { $0.action == .edit }):
            draft = ""
            state.typed = 0
            state.lines = 0
        case .trigger where controls.contains(where: { $0.action == .edit && $0.value == Input.answer.rawValue }):
            draft = ""
            state.typed = 0
            state.lines = 0
        case .tint:
            edit(GalleryState.hexColor(value))
            return
        case .clear:
            edit("")
            return
        default: break
        }
        gallery_event(&state, action.rawValue, value)
        if draft.isEmpty { state.matches = -1 }
        rebuild()
        if action == .open { reveal(current) }
        if [.open, .reset, .variant, .choose].contains(action) {
            if let color = controls.first(where: { $0.action == .color }) {
                edit(hex(color.value))
                return
            }
            if let seed = items.first(where: { $0.type == .initialText }) {
                edit(seed.title)
                return
            }
        }
        changed()
    }

    private func rebuild() {
        var commands = [Command](repeating: Command(), count: 768)
        let capacity = Int32(commands.count)
        let count = gallery_scene(
            &state, Float(size.width), Float(size.height), rows, Int32(rows.count),
            Int32(first), &commands, capacity
        ) { title, points in
            KitMetrics.labelWidth(String(cString: title!), points: CGFloat(points))
        }
        precondition(count >= 0 && count <= capacity)
        items = Array(commands.prefix(Int(count)))
        menus.removeAll(keepingCapacity: true)
        controls.removeAll(keepingCapacity: true)
        for item in accessibleItems {
            if item.type == .target { controls.append(item) }
            if item.type == .menuItem, let owner = controls.last { menus[owner.id, default: []].append(item) }
        }
        if let focus, !controls.contains(where: { $0.id == focus }) { self.focus = nil }
        if let hover, !controls.contains(where: { $0.id == hover }) { self.hover = nil }
    }

    func adjust(_ control: Command, by step: Int32, vertical: Bool = false) {
        if control.action == .saturation || control.action == .hue {
            state.nudge(control.action, by: step, vertical: vertical)
            edit(state.colorHex)
            return
        }
        let delta: Int32 = control.semanticRole == .splitter ? 16 : 5
        send(control.action, control.value + step * delta)
    }

    func drag(_ control: Command, to point: CGPoint) {
        if control.action == .saturation || control.action == .hue {
            state.pick(control, at: point)
            edit(state.colorHex)
            return
        }
        let x = point.x
        if control.action == .split {
            send(.split, Int32(x.rounded()))
            return
        }
        let rect = control.bounds.insetBy(dx: 7, dy: 0)
        send(.amount, Int32((100 * (x - rect.minX) / rect.width).rounded()))
    }
}
