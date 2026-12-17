import AppKit
import HausKit
import NovaClient

@MainActor final class EngagementStrip: NSView {
    static let height = KitMetrics.spacing * 8
    private static let inset: CGFloat = 44
    private static let faceSize: CGFloat = 16
    private var faces: [EngagementFace] = []
    private let dots = (0..<3).map { _ in CALayer() }
    let launches = EngagementLaunches(frame: .zero)
    var renderOffscreenForComparison = false
    var didPresent: (() -> Void)?
    private var shown: [ChatTypist] = []
    private var animating = false
    private(set) var visibleAgentIDs: [String] = []

    init() {
        super.init(frame: .zero)
        wantsLayer = true
        dots.forEach { layer?.addSublayer($0) }
        isHidden = true
        setAccessibilityRole(.staticText)
        let center = NSWorkspace.shared.notificationCenter
        center.addObserver(self, selector: #selector(updateMotion),
                           name: NSWorkspace.accessibilityDisplayOptionsDidChangeNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(updateMotion),
                                               name: NSWindow.didChangeOcclusionStateNotification, object: nil)
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
    override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); updateMotion() }

    func place(under transcript: CGRect, enabled: Bool) -> CGRect {
        let height = enabled ? min(Self.height, transcript.height) : 0
        let content = CGRect(x: transcript.minX, y: transcript.minY,
                             width: transcript.width, height: transcript.height - height)
        frame = CGRect(x: content.minX, y: content.maxY, width: content.width, height: height)
        launches.frame = CGRect(x: frame.minX + Self.inset - 28, y: frame.minY - 74, width: 145, height: 105)
        return content
    }

    func show(in surface: Surface, media: TranscriptMedia, reset: Bool) {
        if launches.superview == nil {
            launches.isHidden = true
            surface.addSubview(launches, positioned: .above, relativeTo: self)
            launches.canPresent = { [weak self, weak surface] in
                guard let self, let surface else { return false }
                return frame.height > 0 && surface.commands.isHidden && surface.viewer.isHidden && !surface.actions.modal
                    && (renderOffscreenForComparison || window?.occlusionState.contains(.visible) == true)
            }
        }
        if reset { launches.clear() }
        let typists = frame.height > 0 ? surface.client.chatTypists : []
        let palette = Palette(surface.scene)
        let selection = Array(typists.prefix(3))
        let originCount = selection.isEmpty ? shown.count : selection.count
        if selection != shown || reset {
            faces.forEach { $0.removeFromSuperview() }
            let client = surface.client
            faces = selection.enumerated().map { index, typist in
                let side = Self.faceSize
                let face = EngagementFace(typist.name, frame: .init(
                    x: Self.inset + CGFloat(index) * (side + 2), y: 5, width: side, height: side))
                addSubview(face)
                if let path = typist.avatar { media.load(path, into: face) { try await client.avatar(path) } }
                return face
            }
            shown = selection
            visibleAgentIDs = selection.map(\.id)
        }
        faces.forEach { $0.setInk(foreground: palette[.muted], background: palette[.raised]) }
        let label = ChatTypist.label(for: typists.map(\.name))
        let announcement = label != accessibilityLabel() ? label : nil
        setAccessibilityLabel(label)
        setAccessibilityElement(label != nil)
        isHidden = label == nil
        if let announcement, NSApp.isActive, window?.isKeyWindow == true,
            surface.commands.isHidden, surface.viewer.isHidden
        {
            NSAccessibility.post(element: self, notification: .announcementRequested,
                                 userInfo: [.announcement: announcement, .priority: NSAccessibilityPriorityLevel.medium.rawValue])
        }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        let start = Self.inset + CGFloat(selection.count) * (Self.faceSize + 2) + 5
        for (index, dot) in dots.enumerated() {
            dot.frame = CGRect(x: start + CGFloat(index) * 6, y: 11, width: 3.5, height: 3.5)
            dot.cornerRadius = 1.75
            dot.backgroundColor = palette[.muted].cgColor
            dot.opacity = 0.55
        }
        CATransaction.commit()
        updateMotion()
        let origin = CGPoint(x: 28 + CGFloat(originCount) * (Self.faceSize + 2) + 12.75, y: 86.75)
        launches.play(surface.client.takeEngagementFaces(), from: origin)
        didPresent?()
    }

    @objc private func updateMotion() {
        let allowed = !isHidden && window?.occlusionState.contains(.visible) == true
            && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        guard allowed != animating else { return }
        animating = allowed
        let now = CACurrentMediaTime()
        for (index, dot) in dots.enumerated() {
            dot.removeAllAnimations()
            if allowed { dot.add(Self.pulse(start: dot.convertTime(now, from: nil) + Double(index) * 0.2), forKey: "typing") }
        }
    }

    private static func pulse(start: Double) -> CAAnimation {
        let lift = CAKeyframeAnimation(keyPath: "transform.translation.y")
        lift.values = [0, -2, 0, 0]
        let ink = CAKeyframeAnimation(keyPath: "opacity")
        ink.values = [0.55, 1, 0.55, 0.55]
        for animation in [lift, ink] {
            animation.keyTimes = [0, 0.25, 0.5, 1]
            animation.timingFunctions = (0..<3).map { _ in CAMediaTimingFunction(name: .easeInEaseOut) }
            animation.duration = 1.2
        }
        let pulse = CAAnimationGroup()
        pulse.animations = [lift, ink]
        pulse.beginTime = start
        pulse.duration = 1.2
        pulse.repeatCount = .infinity
        return pulse
    }
}

private final class EngagementFace: NSImageView {
    private let initials: String
    private var foreground = NSColor.secondaryLabelColor
    private var background = NSColor.controlBackgroundColor

    init(_ name: String, frame: CGRect) {
        initials = name.split(whereSeparator: \.isWhitespace).prefix(2).compactMap(\.first).map(String.init).joined().uppercased()
        super.init(frame: frame)
        imageScaling = .scaleProportionallyUpOrDown
        setAccessibilityElement(false)
    }

    required init?(coder: NSCoder) { nil }

    func setInk(foreground: NSColor, background: NSColor) {
        guard self.foreground != foreground || self.background != background else { return }
        self.foreground = foreground
        self.background = background
        needsDisplay = true
    }

    override func draw(_ dirtyRect: NSRect) {
        let shape = KitCorners.path(bounds, radius: KitMetrics.identityRadius(for: bounds.width))
        shape.addClip()
        background.setFill()
        shape.fill()
        if image != nil { super.draw(dirtyRect); return }
        let label = initials as NSString
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 8, weight: .semibold), .foregroundColor: foreground,
        ]
        let size = label.size(withAttributes: attributes)
        label.draw(at: CGPoint(x: bounds.midX - size.width / 2, y: bounds.midY - size.height / 2),
                   withAttributes: attributes)
    }
}
