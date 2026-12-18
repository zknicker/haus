import AppKit

#if SWIFT_PACKAGE
    import Display
#endif

/// The display list holds the visible geometry. A mid-flight edit starts at those
/// positions, so the native text view, buttons and Metal shell change direction together.
@MainActor public final class ComposerMotion {
    private struct Frame {
        var rect: SIMD4<Float>
        var radius: Float

        init(_ command: Command) {
            rect = [command.box.x, command.box.y, command.box.w, command.box.h]
            radius = command.radius
        }
    }

    // The samples of --composer-layout-ease from Haus's default-theme.css.
    private static let spring: [Float] = [
        0, 0.107, 0.304, 0.496, 0.65, 0.764, 0.845, 0.899, 0.936, 0.959, 0.974,
        0.984, 0.99, 0.994, 0.996, 0.997, 0.998, 0.999, 0.999, 1, 1,
    ]
    public static let duration: Float = 0.3
    private var elapsed: Float = 0
    private var start: [Frame] = []
    private var current: [Frame] = []
    private var end: [Frame] = []
    private var startCurve: Float = 1
    private var endCurve: Float = 1
    public private(set) var curve: Float = 1
    private(set) var group = 0..<0
    private(set) var replyGroup = 0..<0
    private(set) var fileGroup = 0..<0
    private(set) var fileProgress: Float = 0
    private var fileButton = RectF()
    private var replyButton = RectF()
    private var startReply: Float = 0
    private var endReply: Float = 0
    private(set) var replyHeight: Float = 0
    private(set) var reply: Float = 0
    public var active: Bool { !start.isEmpty }
    public var shellOffset: CGFloat { active ? CGFloat(current[0].rect.y - end[0].rect.y) : 0 }
    public var topOffset: CGFloat { shellOffset + CGFloat((endReply - reply) * replyHeight) }

    public func forEachTarget(in items: [Command], _ visit: (Command) -> Void) {
        for range in [group, replyGroup, fileGroup] {
            for item in items[range] where item.type == .target || item.type == .disabled { visit(item) }
        }
    }

    public func prepare(_ items: inout [Command], animate: Bool) {
        fileGroup = 0..<0
        guard let i = items.lastIndex(where: { $0.type == .composer }),
            !items[i...].contains(where: { $0.type == .modal }) else {
            group = 0..<0
            replyGroup = 0..<0
            endReply = 0
            reply = 0
            start = []
            current = []
            end = []
            return
        }
        group = i..<(i + Int(items[i].value))
        replyGroup = 0..<0
        if let at = items[i...].firstIndex(where: { $0.type == .composerReply }) {
            replyGroup = at..<(at + Int(items[at].value))
            replyHeight = items[at].box.h
            replyButton = items[replyGroup.upperBound-1].box
        }
        if let at = items[i...].firstIndex(where: { $0.type == .composerFiles }) {
            fileGroup = at..<(at + Int(items[at].value))
            fileButton = items[fileGroup.upperBound - 1].box
        }
        let nextReply: Float = replyGroup.isEmpty ? 0 : 1
        let layout = items[group].map(Frame.init)
        let shell = layout[0].rect
        let sameWidth = current.first.map { $0.rect.x == shell.x && $0.rect.z == shell.z } == true
        if !animate || !sameWidth || current.count != layout.count {
            start = []
        } else if end[0].rect != shell || end[0].radius != layout[0].radius || endReply != nextReply {
            start = current
            startCurve = curve
            startReply = reply
            elapsed = 0
        }
        end = layout
        endReply = nextReply
        endCurve = Float(items[i].curve)
        if active { advance(0, in: &items) }
        else { current = end; curve = endCurve; reply = endReply }
    }

    public func advance(_ seconds: Float, in items: inout [Command]) {
        guard active else { return }
        elapsed += max(0, seconds)
        let stepped = min(1, elapsed / Self.duration) * Float(Self.spring.count - 1)
        let i = min(Int(stepped), Self.spring.count - 2)
        let progress = Self.spring[i] + (Self.spring[i + 1] - Self.spring[i]) * (stepped - Float(i))
        curve = startCurve + (endCurve - startCurve) * progress
        for (index, offset) in group.enumerated() {
            let from = start[index]
            let to = end[index]
            let rect = progress == 1 ? to.rect : interpolate(from.rect, to.rect, progress)
            current[index].rect = rect
            current[index].radius = from.radius + (to.radius - from.radius) * progress
            items[offset].box = RectF(x: rect.x, y: rect.y, w: rect.z, h: rect.w)
            items[offset].radius = current[index].radius
        }
        let t = min(1, elapsed / (endReply == 1 ? 0.18 : 0.12))
        reply = endReply + (startReply - endReply) * pow(1 - t, 4)
        if let target = replyGroup.last {
            var button = replyButton
            button.y += Float(topOffset)
            button.h = min(button.h, max(0, current[0].rect.y - button.y))
            items[target].box = button
        }
        if let marker = fileGroup.first, let target = fileGroup.last,
           let editor = items[group].first(where: { $0.type == .target && $0.semanticRole == .editor }) {
            let row = items[marker].bounds
            let visible = visibleFiles(row, above: editor.bounds)
            fileProgress = Float(visible.height / row.height)
            var button = fileButton
            button.y += Float(shellOffset)
            button.h = min(button.h, max(0, Float(visible.maxY) - button.y))
            items[target].box = button
        }
        if progress == 1 { start = [] }
    }

    /// Only reveal the part of the file strip that actually fits above the moving editor.
    public func visibleFiles(_ row: CGRect, above editor: CGRect) -> CGRect {
        var visible = row.offsetBy(dx: 0, dy: shellOffset)
        visible.size.height = min(row.height, max(0, editor.minY - visible.minY - 3 * KitMetrics.spacing))
        return visible
    }
}
