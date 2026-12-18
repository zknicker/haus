import AppKit

/// AppKit owns wheel, gesture, momentum and elastic scrolling. Only an explicit
/// jump or a change to the followed end of the document drives the display link.
public final class KitMessageScrollView: NSScrollView {
    public var onViewportChange: (() -> Void)?
    public private(set) var isDriving = false
    private var link: CADisplayLink?
    private var flight: (top: CGFloat, start: CFTimeInterval)?
    public var isFollowing: Bool { flight != nil }
    private var end: CGFloat { max(0, (documentView?.bounds.height ?? 0) - contentView.bounds.height) }
    // Same edge tolerance as the Haus message scroller and saved chat positions.
    public var followsEnd: Bool { isFollowing || end - contentView.bounds.minY <= 8 }

    public init() {
        super.init(frame: .zero)
        drawsBackground = false
        borderType = .noBorder
        hasVerticalScroller = true
        scrollerStyle = .overlay
        autohidesScrollers = true
        contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(self, selector: #selector(moved),
            name: NSView.boundsDidChangeNotification, object: contentView)
    }

    required init?(coder: NSCoder) { nil }

    public override func scrollWheel(with event: NSEvent) {
        if event.scrollingDeltaY != 0 || event.phase == .began { cancelFollow() }
        super.scrollWheel(with: event)
    }

    public override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window == nil { stopFlight() }
    }

    @objc private func moved() {
        if !isDriving { stopFlight() }
        onViewportChange?()
    }

    public func cancelFollow() {
        guard isFollowing else { return }
        stopFlight()
        onViewportChange?()
    }

    private func stopFlight() {
        link?.invalidate()
        link = nil
        flight = nil
    }

    public func restoreTop(_ y: CGFloat) {
        stopFlight()
        move(to: y)
    }

    public func followEnd(animated: Bool) {
        guard animated, window?.isVisible == true, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion,
              end - contentView.bounds.minY > 1 else { return restoreTop(end) }
        beginFollow(at: CACurrentMediaTime())
        let display = displayLink(target: self, selector: #selector(step))
        link = display
        let rate = Float(window?.screen?.maximumFramesPerSecond ?? 60)
        display.preferredFrameRateRange = CAFrameRateRange(minimum: min(30, rate), maximum: rate, preferred: rate)
        display.add(to: .main, forMode: .common)
    }

    func beginFollow(at time: CFTimeInterval) {
        stopFlight()
        flight = (contentView.bounds.minY, time)
    }

    @objc private func step(_ display: CADisplayLink) {
        guard display === link else { return }
        advanceFollow(to: display.targetTimestamp)
    }

    func advanceFollow(to time: CFTimeInterval) {
        guard let flight else { return }
        let remaining = max(0, 1 - (time - flight.start) / 0.18)
        if remaining == 0 { return restoreTop(end) }
        move(to: end - (end - flight.top) * remaining * remaining * remaining)
    }

    private func move(to y: CGFloat) {
        let top = min(end, max(0, y))
        guard contentView.bounds.minY != top else { return }
        isDriving = true
        defer { isDriving = false }
        contentView.scroll(to: CGPoint(x: 0, y: top))
        reflectScrolledClipView(contentView)
    }
}
