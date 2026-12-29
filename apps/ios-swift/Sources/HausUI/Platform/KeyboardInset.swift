import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// One reading of how far the keyboard reaches up from the bottom of the screen. A moving keyboard
/// is read every frame, so the layout that follows it takes each reading as it comes, with no
/// animation.
struct KeyboardInsetSample: Equatable {
    /// Distance from the screen's bottom edge to the keyboard's top edge — the home-indicator
    /// inset when no keyboard is up, never less.
    let inset: CGFloat

    /// The inset a keyboard whose top edge sits at `keyboardTop` implies, both measured in the same
    /// space as `screenBottom`. A keyboard below the screen — hidden — reads as the safe area, and
    /// so does any keyboard frame while nothing is editing: after a cancelled back swipe out of a
    /// Task, UIKit keeps reporting a keyboard that is not on screen.
    static func inset(
        screenBottom: CGFloat,
        keyboardTop: CGFloat,
        bottomSafeArea: CGFloat,
        isEditing: Bool
    ) -> CGFloat {
        guard isEditing else { return bottomSafeArea }
        return max(bottomSafeArea, (screenBottom - keyboardTop).rounded(.toNearestOrAwayFromZero))
    }

    /// The bottom edge a view shares with the screen. While a fold swaps displays a screen is laid
    /// out a sliver wide and runs far past the window; read as screen, that overflow would lengthen
    /// the inset, and the inset the overflow, without end.
    static func screenBottom(viewBottom: CGFloat, windowBottom: CGFloat) -> CGFloat {
        min(viewBottom, windowBottom)
    }

    /// The part of the window's bottom safe area a view reaches into. A
    /// screen that ends at the fold above another pane reaches none of it,
    /// and a keyboard below that edge reaches nothing either.
    static func bottomSafeArea(windowInset: CGFloat, windowBottom: CGFloat, viewBottom: CGFloat) -> CGFloat {
        max(windowInset - (windowBottom - viewBottom), 0)
    }
}

#if canImport(UIKit)

extension View {
    /// Reports the keyboard's reach from the screen bottom, frame by frame while it moves. Attach to a view that spans the screen; the reader ignores safe areas itself.
    func onKeyboardInsetChange(_ action: @escaping (KeyboardInsetSample) -> Void) -> some View {
        background {
            KeyboardInsetReader(onChange: action)
                .ignoresSafeArea()
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }
}

/// Reads the keyboard from UIKit's keyboard layout guide rather than from SwiftUI's keyboard safe
/// area. The guide is what follows a finger through an interactive dismissal, it is correct
/// whenever the view is in a window — a safe area read through a `GeometryReader` went stale
/// across a navigation pop and left the composer under a returning keyboard — and it is
/// independent of the shell's layout, so the sidebar never resizes for a keyboard.
private struct KeyboardInsetReader: UIViewRepresentable {
    let onChange: (KeyboardInsetSample) -> Void

    func makeUIView(context: Context) -> KeyboardInsetView {
        let view = KeyboardInsetView()
        view.onChange = onChange
        return view
    }

    func updateUIView(_ view: KeyboardInsetView, context: Context) {
        view.onChange = onChange
    }
}

private final class KeyboardInsetView: UIView {
    var onChange: ((KeyboardInsetSample) -> Void)?
    private let probe = KeyboardGuideProbe()
    private var reported: KeyboardInsetSample?
    private var guideTracking = KeyboardGuideTracking()
    private var link: TranscriptSettleLink?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        backgroundColor = .clear
        probe.onMove = { [weak self] in self?.setNeedsLayout() }
        KeyboardAnnouncement.shared.listen()
        // Selector-based, so the registration ends with the view.
        for name in KeyboardAnnouncement.names {
            NotificationCenter.default.addObserver(self, selector: #selector(keyboardFrameAnnounced(_:)), name: name, object: nil)
        }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    /// An announcement made while this screen is off the window is picked up when it returns
    /// (`didMoveToWindow`).
    @objc private func keyboardFrameAnnounced(_ note: Notification) {
        guideTracking.announce()
        guard let window, let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let screen = (note.object as? UIScreen) ?? window.screen
        KeyboardAnnouncement.shared.frame = KeyboardAnnouncedFrame(frame: end, screenBounds: screen.bounds)
        setNeedsLayout()
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard let window else {
            stopFollowing()
            probe.removeFromSuperview()
            return
        }
        probe.mount(under: window, for: self)
        setNeedsLayout()
    }

    /// UIKit moves the guide with the keyboard's own animation, so the guide's presentation is where
    /// the keyboard is now. The announced duration and curve are not: a keyboard let go of after a
    /// drag travels for a fraction of them.
    private func followTravel() {
        guard link == nil else { return }
        link = TranscriptSettleLink { [weak self] drawn in
            guard let self else { return false }
            self.probe.lookAhead(to: drawn)
            guard let travel = self.probe.travel(in: self) else {
                self.stopFollowing()
                self.setNeedsLayout()
                return false
            }
            self.report(keyboardTop: travel.now, isLeaving: travel.end >= self.screenBottom - 0.5)
            return true
        }
    }

    private func stopFollowing() {
        link?.invalidate()
        link = nil
        probe.lookAhead(to: nil)
    }

    /// The outermost view's guide follows a finger through an interactive dismissal. This view's
    /// own does not on the Duo's inner display: every guide inside a split reads as no keyboard.
    /// A guide can still read so under a screen mounted while the keyboard is up. The announced
    /// frame settles both (`KeyboardGuideTracking`). A frame announced on another screen, before a
    /// rotation or a fold, settles nothing.
    override func layoutSubviews() {
        super.layoutSubviews()
        guard let window, let guide = probe.keyboardTop(in: self) else { return }
        guard probe.travel(in: self) == nil else { return followTravel() }
        let screen = window.screen
        let announced = KeyboardAnnouncement.shared.frame?.frame(onScreen: screen.bounds)
        report(keyboardTop: guideTracking.keyboardTop(
            guide: guide,
            announced: announced.map { screen.coordinateSpace.convert($0, to: self).minY },
            hidden: screenBottom,
            isDragging: window.hasFingerOnKeyboardDismissingScroll
        ))
    }

    private var screenBottom: CGFloat {
        guard let window else { return bounds.maxY }
        return KeyboardInsetSample.screenBottom(viewBottom: bounds.maxY, windowBottom: convert(window.bounds, from: window).maxY)
    }

    /// A keyboard on its way out is followed though nothing is editing any more.
    private func report(keyboardTop: CGFloat, isLeaving: Bool = false) {
        guard let window else { return }
        let sample = KeyboardInsetSample(inset: KeyboardInsetSample.inset(
            screenBottom: screenBottom,
            keyboardTop: keyboardTop,
            bottomSafeArea: KeyboardInsetSample.bottomSafeArea(of: window, below: convert(CGPoint(x: 0, y: screenBottom), to: window).y),
            isEditing: isLeaving || KeyboardResponderProbe.current() != nil
        ))
        guard sample != reported else { return }
        reported = sample
        onChange?(sample)
    }
}

/// Stands on the keyboard guide of the outermost view under the window, and says when it moves. The
/// guide runs to the screen's bottom edge, as the keyboard does, rather than resting at the home
/// indicator.
private final class KeyboardGuideProbe: UIView {
    var onMove: (() -> Void)?

    func mount(under window: UIWindow, for reader: UIView) {
        var root = reader
        while let parent = root.superview, parent !== window { root = parent }
        isUserInteractionEnabled = false
        translatesAutoresizingMaskIntoConstraints = false
        root.keyboardLayoutGuide.usesBottomSafeArea = false
        root.addSubview(self)
        NSLayoutConstraint.activate([
            leadingAnchor.constraint(equalTo: root.leadingAnchor),
            widthAnchor.constraint(equalToConstant: 1),
            topAnchor.constraint(equalTo: root.keyboardLayoutGuide.topAnchor),
            bottomAnchor.constraint(equalTo: root.bottomAnchor),
        ])
    }

    func keyboardTop(in reader: UIView) -> CGFloat? {
        superview.map { reader.convert($0.keyboardLayoutGuide.layoutFrame, from: $0).minY }
    }

    /// What is laid out now is drawn on the next refresh, a whole frame behind a keyboard that the
    /// render server moves; so the travel is read at the time that frame is drawn.
    func lookAhead(to drawn: CFTimeInterval?) {
        layer.timeOffset = drawn.map { max($0 - CACurrentMediaTime(), 0) } ?? 0
    }

    /// Where an animated keyboard is now and where it will stand, or nil while it stands still.
    func travel(in reader: UIView) -> (now: CGFloat, end: CGFloat)? {
        guard layer.animationKeys()?.isEmpty == false, let superview, let now = layer.presentation()?.frame else { return nil }
        return (reader.convert(now, from: superview).minY, reader.convert(frame, from: superview).minY)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        // A travel laid out now begins now, whatever the last one was read at.
        lookAhead(to: nil)
        onMove?()
    }
}

extension KeyboardInsetSample {
    @MainActor
    static func bottomSafeArea(of window: UIWindow, below viewBottom: CGFloat) -> CGFloat {
        bottomSafeArea(windowInset: window.safeAreaInsets.bottom, windowBottom: window.bounds.maxY, viewBottom: viewBottom)
    }
}

/// The keyboard frame the last keyboard notification announced, kept for every reader so one
/// mounted under a keyboard already up still knows where it is.
@MainActor
private final class KeyboardAnnouncement {
    static let shared = KeyboardAnnouncement()
    /// Where the keyboard is going, then where it came to stand. A keyboard on its way up when a
    /// hardware one takes over never arrives, and only the second says so.
    static let names = [
        UIResponder.keyboardWillChangeFrameNotification,
        UIResponder.keyboardDidChangeFrameNotification,
    ]
    var frame: KeyboardAnnouncedFrame?
    private var observers: [NSObjectProtocol] = []

    func listen() {
        guard observers.isEmpty else { return }
        observers = Self.names.map { name in
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { note in
                guard let end = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect,
                      let screen = note.object as? UIScreen
                else { return }
                MainActor.assumeIsolated {
                    KeyboardAnnouncement.shared.frame = KeyboardAnnouncedFrame(frame: end, screenBounds: screen.bounds)
                }
            }
        }
    }
}

#else

extension View {
    func onKeyboardInsetChange(_ action: @escaping (KeyboardInsetSample) -> Void) -> some View { self }
}

#endif
