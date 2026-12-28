import Foundation
@testable import HausUI
import SwiftUI
import Testing

struct RichMessageCodeFillTests {
    @Test func aRebuiltCodeSpanIsTheSameTextUntilItsFillChanges() {
        func body(on fill: HausTone) -> NSAttributedString {
            RichMessageAttributedText.make(
                segments: [.text("haus agents logs", style: .code)],
                font: .systemFont(ofSize: 17),
                metrics: RichReferenceMetricsFixture.sanFrancisco(pointSize: 17),
                codeFill: fill
            )
        }

        #expect(body(on: TranscriptTint.codeFill) == body(on: TranscriptTint.codeFill))
        #expect(body(on: TranscriptTint.codeFill) != body(on: TranscriptTint.selfCodeFill(nil)))
    }
}
