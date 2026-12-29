import SwiftUI
import UIKit
import XCTest
@testable import HausUI

/// In landscape the camera stands in the side safe area, which a transcript
/// runs under and its rows do not.
@MainActor
final class TranscriptSideInsetTests: XCTestCase {
    func testTaskChatRowsStayClearOfTheCamera() throws {
        let messages = (0..<4).map { index in
            MessagePresentation(
                id: "m\(index)",
                author: MessageAuthorPresentation(id: "author", name: "Tiny", avatarURL: nil),
                content: "Message \(index)",
                createdAt: Date(timeIntervalSince1970: 1_700_000_000 + Double(index))
            )
        }
        let host = UIHostingController(rootView: TaskChatView(
            header: nil,
            startedBy: nil,
            onOpenOrigin: {},
            messages: { messages },
            isLoaded: true,
            draft: .constant(""),
            composerInteraction: ComposerInteraction(),
            onSend: { _, _ in true }
        ))
        host.additionalSafeAreaInsets = UIEdgeInsets(top: 0, left: 62, bottom: 0, right: 62)
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 852, height: 393))
        window.rootViewController = host
        window.makeKeyAndVisible()
        defer { window.isHidden = true }
        host.view.layoutIfNeeded()
        RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.2))
        host.view.layoutIfNeeded()

        let table = try XCTUnwrap(table(in: host.view))
        XCTAssertEqual(table.convert(table.bounds, to: window).width, 852)
        XCTAssertFalse(table.visibleCells.isEmpty)
        for cell in table.visibleCells {
            XCTAssertEqual(cell.safeAreaInsets.left, 62)
            XCTAssertEqual(cell.safeAreaInsets.right, 62)
            let row = cell.contentView.convert(cell.transcriptRowRect, to: window)
            XCTAssertEqual(row.minX, 62 + TranscriptMargins.side)
            XCTAssertEqual(row.maxX, 852 - 62 - TranscriptMargins.side)
        }
    }

    private func table(in view: UIView) -> UITableView? {
        if let table = view as? UITableView { return table }
        return view.subviews.lazy.compactMap { self.table(in: $0) }.first
    }
}
