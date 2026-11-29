@testable import HausUI
import CoreGraphics
import Testing

struct KeyboardInsetSampleTests {
    private let screenBottom: CGFloat = 874
    private let homeIndicator: CGFloat = 34

    @Test func aRaisedKeyboardReachesFromTheScreenBottomToItsTopEdge() {
        let inset = KeyboardInsetSample.inset(
            screenBottom: screenBottom,
            keyboardTop: 539,
            bottomSafeArea: homeIndicator,
            isEditing: true
        )
        #expect(inset == 335)
    }

    @Test func aHiddenKeyboardReadsAsTheHomeIndicatorInset() {
        let belowScreen = KeyboardInsetSample.inset(
            screenBottom: screenBottom,
            keyboardTop: 874,
            bottomSafeArea: homeIndicator,
            isEditing: true
        )
        #expect(belowScreen == homeIndicator)
    }

    /// was not on screen; with nothing editing, no keyboard frame may lift the composer.
    @Test func aKeyboardFrameWithNothingEditingIsIgnored() {
        let inset = KeyboardInsetSample.inset(
            screenBottom: screenBottom,
            keyboardTop: 641,
            bottomSafeArea: homeIndicator,
            isEditing: false
        )
        #expect(inset == homeIndicator)
    }

    @Test func subpointGuideFramesRoundToWholePoints() {
        let inset = KeyboardInsetSample.inset(
            screenBottom: screenBottom,
            keyboardTop: 539.4,
            bottomSafeArea: homeIndicator,
            isEditing: true
        )
        #expect(inset == 335)
    }

    @Test func aGuideThatStoppedTrackingYieldsToTheAnnouncedKeyboard() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 405, announced: 405, hidden: 635) == 405)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635) == 405)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635) == 405)
    }

    @Test func aGuideThatMissedTheFallYieldsToTheAnnouncedHiddenKeyboard() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 405, announced: 669, hidden: 635) == 669)
    }

    @Test func theGuideLeadsWhileAFingerDragsTheKeyboard() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 480, announced: 405, hidden: 635) == 480)
        #expect(tracking.keyboardTop(guide: 520, announced: 405, hidden: 635) == 520)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635) == 635)
    }

    /// A finger holding the keyboard at the screen bottom lays the screen out again and again
    /// before it lifts; every pass stays at the bottom until the release announces the fall.
    @Test func aKeyboardDraggedToTheBottomStaysThereUntilTheRelease() {
        var tracking = KeyboardGuideTracking()
        for guide: CGFloat in [405, 480, 610, 635, 635, 635] {
            #expect(tracking.keyboardTop(guide: guide, announced: 405, hidden: 635) == guide)
        }
        tracking.announce()
        #expect(tracking.keyboardTop(guide: 635, announced: 669, hidden: 635) == 669)
        #expect(!tracking.followsDrag)
    }

    @Test func aDragTheFingerTakesBackUpEndsAtTheAnnouncedKeyboard() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 560, announced: 405, hidden: 635) == 560)
        #expect(tracking.keyboardTop(guide: 405, announced: 405, hidden: 635) == 405)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635) == 405)
    }

    @Test func withNoAnnouncementTheGuideStands() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 539, announced: nil, hidden: 840) == 539)
    }

    /// A keyboard dismissed on the Duo's outer display announced a frame at that screen's bottom,
    /// which sits above the inner display's bottom. Unfolded, that frame describes nothing.
    @Test func aFrameAnnouncedBeforeAFoldOrRotationSettlesNothing() {
        let outer = CGRect(x: 0, y: 0, width: 393, height: 678)
        let inner = CGRect(x: 0, y: 0, width: 702, height: 951)
        let dismissed = KeyboardAnnouncedFrame(
            frame: CGRect(x: 0, y: 678, width: 393, height: 291),
            screenBounds: outer
        )
        #expect(dismissed.frame(onScreen: outer) == dismissed.frame)
        #expect(dismissed.frame(onScreen: inner) == nil)
        var tracking = KeyboardGuideTracking()
        let announced = dismissed.frame(onScreen: inner)?.minY
        #expect(tracking.keyboardTop(guide: 917, announced: announced, hidden: 917) == 917)
    }

    @Test func changesInsideAnAnimationBlockOrAnnouncedWindowAreAnimated() {
        #expect(KeyboardInsetSample.isAnimated(inheritedAnimationDuration: 0.38, now: 10, announcedAnimationEnd: 0))
        #expect(KeyboardInsetSample.isAnimated(inheritedAnimationDuration: 0, now: 10, announcedAnimationEnd: 10.3))
    }

    /// Interactive dismissal posts no notification while the finger moves: those frames must lay
    /// out with no animation, or the composer trails the keyboard.
    @Test func framesAFingerDrivesAreTrackedWithoutAnimation() {
        #expect(!KeyboardInsetSample.isAnimated(inheritedAnimationDuration: 0, now: 10, announcedAnimationEnd: 9.9))
        #expect(KeyboardInsetSample(inset: 200, isAnimated: false).animation == nil)
        #expect(KeyboardInsetSample(inset: 335, isAnimated: true).animation != nil)
    }
}
