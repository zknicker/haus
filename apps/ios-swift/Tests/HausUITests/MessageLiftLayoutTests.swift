import CoreGraphics
import SwiftUI
import Testing
@testable import HausUI

/// Where a lifted message, its reaction bar, and its menu land on screen.
struct MessageLiftLayoutTests {
    private let screen = CGRect(x: 12, y: 70, width: 378, height: 700)
    private let bar = CGSize(width: 300, height: 50)
    private let menu = CGSize(width: 250, height: 160)

    @Test func aMessageWithRoomStaysWherePressedWithBarAboveAndMenuBelow() {
        let shape = CGRect(x: 54, y: 300, width: 240, height: 80)
        let layout = MessageLiftLayout.place(shape: shape, edge: .leading, bar: bar, menu: menu, in: screen)

        #expect(layout.shape == shape)
        #expect(layout.bar.maxY == shape.minY - MessageLiftLayout.gap)
        #expect(layout.menu.minY == shape.maxY + MessageLiftLayout.gap)
        #expect(layout.bar.minX == shape.minX)
        #expect(layout.menu.minX == shape.minX)
    }

    @Test func aMessageNearTheTopMovesDownToFitItsBar() {
        let shape = CGRect(x: 54, y: 80, width: 240, height: 80)
        let layout = MessageLiftLayout.place(shape: shape, edge: .leading, bar: bar, menu: menu, in: screen)

        #expect(layout.bar.minY == screen.minY)
    }

    @Test func aMessageNearTheBottomMovesUpToFitItsMenu() {
        let shape = CGRect(x: 54, y: 700, width: 240, height: 60)
        let layout = MessageLiftLayout.place(shape: shape, edge: .leading, bar: bar, menu: menu, in: screen)

        #expect(layout.menu.maxY == screen.maxY)
        #expect(layout.shape.height == 60)
    }

    @Test func aMessageTallerThanTheRoomIsCutBetweenBarAndMenu() {
        let shape = CGRect(x: 54, y: 0, width: 240, height: 2_000)
        let layout = MessageLiftLayout.place(shape: shape, edge: .leading, bar: bar, menu: menu, in: screen)

        #expect(layout.bar.minY == screen.minY)
        #expect(layout.menu.maxY == screen.maxY)
        #expect(layout.shape.height == screen.height - bar.height - menu.height - MessageLiftLayout.gap * 2)
    }

    @Test func anOwnMessageHangsBarAndMenuOffItsTrailingEdgeInsideTheScreen() {
        let shape = CGRect(x: 250, y: 300, width: 140, height: 44)
        let layout = MessageLiftLayout.place(shape: shape, edge: .trailing, bar: bar, menu: menu, in: screen)

        #expect(layout.menu.maxX == shape.maxX)
        #expect(layout.bar.maxX == shape.maxX)

        let wide = CGSize(width: 400, height: 50)
        let clamped = MessageLiftLayout.place(shape: shape, edge: .trailing, bar: wide, menu: menu, in: screen)
        #expect(clamped.bar.minX == screen.minX)
    }
}
