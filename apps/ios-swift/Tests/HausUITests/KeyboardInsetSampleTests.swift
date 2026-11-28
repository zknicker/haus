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
        let top = KeyboardInsetSample.keyboardTop(guide: 635, previousGuide: 635, announced: 405, hidden: 635)
        #expect(top == 405)
    }

    @Test func aGuideThatMissedTheFallYieldsToTheAnnouncedHiddenKeyboard() {
        let top = KeyboardInsetSample.keyboardTop(guide: 405, previousGuide: 405, announced: 669, hidden: 635)
        #expect(top == 669)
    }

    @Test func theGuideLeadsWhileAFingerDragsTheKeyboard() {
        #expect(KeyboardInsetSample.keyboardTop(guide: 520, previousGuide: 480, announced: 405, hidden: 635) == 520)
        #expect(KeyboardInsetSample.keyboardTop(guide: 635, previousGuide: 610, announced: 405, hidden: 635) == 635)
    }

    @Test func withNoAnnouncementTheGuideStands() {
        #expect(KeyboardInsetSample.keyboardTop(guide: 539, previousGuide: nil, announced: nil, hidden: 840) == 539)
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
