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
        #expect(tracking.keyboardTop(guide: 480, announced: 405, hidden: 635, isDragging: true) == 480)
        #expect(tracking.keyboardTop(guide: 520, announced: 405, hidden: 635, isDragging: true) == 520)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635, isDragging: true) == 635)
    }

    /// A finger holding the keyboard at the screen bottom lays the screen out again and again
    /// before it lifts; every pass stays at the bottom until the release announces the fall.
    @Test func aKeyboardDraggedToTheBottomStaysThereUntilTheRelease() {
        var tracking = KeyboardGuideTracking()
        for guide: CGFloat in [405, 480, 610, 635, 635, 635] {
            #expect(tracking.keyboardTop(guide: guide, announced: 405, hidden: 635, isDragging: true) == guide)
        }
        tracking.announce()
        #expect(tracking.keyboardTop(guide: 635, announced: 669, hidden: 635) == 669)
    }

    @Test func aDragTheFingerTakesBackUpEndsAtTheAnnouncedKeyboard() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 560, announced: 405, hidden: 635, isDragging: true) == 560)
        #expect(tracking.keyboardTop(guide: 405, announced: 405, hidden: 635, isDragging: true) == 405)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635) == 405)
    }

    /// UIKit moves the guide to where the keyboard will stand, then announces the travel there.
    /// Taking the guide's word early put the composer in place while the keyboard was still below.
    @Test func aGuideThatRisesAheadOfItsAnnouncementWaitsForIt() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 644, announced: nil, hidden: 644) == 644)
        #expect(tracking.keyboardTop(guide: 374, announced: nil, hidden: 644) == 644)
        #expect(tracking.keyboardTop(guide: 374, announced: 374, hidden: 644) == 374)
    }

    @Test func aGuideThatChangesHeightAheadOfItsAnnouncementWaitsForIt() {
        for guide: CGFloat in [340, 420] {
            var tracking = KeyboardGuideTracking()
            #expect(tracking.keyboardTop(guide: 374, announced: 374, hidden: 644) == 374)
            #expect(tracking.keyboardTop(guide: guide, announced: 374, hidden: 644) == 374)
            tracking.announce()
            #expect(tracking.keyboardTop(guide: guide, announced: guide, hidden: 644) == guide)
        }
    }

    /// A drag's release leaves the guide where the finger let go until the keyboard is announced.
    @Test func aReleasedKeyboardStaysWhereTheFingerLeftIt() {
        var tracking = KeyboardGuideTracking()
        #expect(tracking.keyboardTop(guide: 480, announced: 405, hidden: 635, isDragging: true) == 480)
        #expect(tracking.keyboardTop(guide: 480, announced: 405, hidden: 635) == 480)
        #expect(tracking.keyboardTop(guide: 405, announced: 405, hidden: 635) == 480)
        #expect(tracking.keyboardTop(guide: 635, announced: 405, hidden: 635) == 480)
        tracking.announce()
        #expect(tracking.keyboardTop(guide: 405, announced: 405, hidden: 635) == 405)
    }

    @Test func aScreenMountedUnderAnUnannouncedKeyboardTakesTheGuide() {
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

    /// Unfolding with a long draft and the keyboard up, the inset an overflowing screen reads made
    /// it overflow further, and the app never came back.
    @Test func aScreenLaidOutPastTheWindowReadsOnlyTheKeyboard() {
        func inset(viewBottom: CGFloat) -> CGFloat {
            KeyboardInsetSample.inset(
                screenBottom: KeyboardInsetSample.screenBottom(viewBottom: viewBottom, windowBottom: 951),
                keyboardTop: 580,
                bottomSafeArea: 34,
                isEditing: true
            )
        }
        #expect(inset(viewBottom: 951) == 371)
        #expect(inset(viewBottom: 951 + 1230) == 371)
        #expect(inset(viewBottom: 700) == 120)
    }
}
