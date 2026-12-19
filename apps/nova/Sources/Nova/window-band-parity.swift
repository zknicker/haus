import AppKit
import HausKit

extension Parity {
    static func checkBand(_ surface: Surface, output: URL) async throws {
        guard let window = surface.window else { throw Failure(reason: "Missing window") }
        window.setContentSize(CGSize(width: 1440, height: 960))
        try await wait("Load sidebar identities and unread Tasks") {
            surface.scene.rowPhotos.count >= 6 && surface.scene.accountPhoto != nil
                && surface.scene.rows.contains { row in
                    if case .task = row { return surface.client.sidebar.unreadCount(row) > 0 }
                    return false
                }
        }
        let toggle = try target("Hide sidebar", in: surface)
        let plus = try target("New tab", in: surface)
        let tab = try target("Tab Home", in: surface)
        let account = try target("Account", in: surface)
        guard account.accessibilityRole() == .popUpButton,
            surface.accountMenu().item(withTitle: "Appearance…") != nil,
            let tabFrame = surface.scene.items.first(where: { $0.type == .controlFrame && $0.action == .selectTab })
        else { throw Failure(reason: "Missing account menu or tab bounds") }
        let frames = [toggle.frame, tabFrame.bounds, plus.frame, try target("Search", in: surface).frame,
            try target("New", in: surface).frame, try target("#all", in: surface).frame]
        let boxes = frames.map { [$0.minX, $0.minY, $0.width, $0.height] }
        try JSONEncoder().encode(boxes).write(to: output.appendingPathComponent("nova-band.json"))
        try capture(surface, to: output.appendingPathComponent("nova-sidebar.png"))
        let project = try target("#ui-gallery", in: surface)
        let more = try target("More options for #ui-gallery", in: surface)
        guard more.accessibilityRole() == .popUpButton,
            let menu = surface.sidebarMenu(more), menu.item(withTitle: "Open in new tab") != nil,
            menu.items.map(\.title) == surface.sidebarMenu(project)?.items.map(\.title),
            window.makeFirstResponder(project)
        else { throw Failure(reason: "Row actions did not match the context menu") }
        surface.scene.hover = project.identifier?.rawValue
        try capture(surface, to: output.appendingPathComponent("nova-row.png"))
        surface.scene.hover = nil
        window.makeFirstResponder(nil)
        let splitter = surface.sidebarDivider
        let before = toggle.frame
        let x = splitter.frame.midX - 0.5
        splitter.setAccessibilityValue(x + 48)
        guard toggle.frame.minX == before.minX + 48, tab.frame.minX == tabFrame.bounds.minX + 48 else {
            throw Failure(reason: "The tab and sidebar toggle did not follow the divider")
        }
        splitter.setAccessibilityValue(x)
        guard toggle.frame == before else { throw Failure(reason: "Could not restore sidebar width") }
        let upperLeft = surface.convert(CGPoint(x: plus.frame.midX, y: plus.frame.midY), to: nil)
        guard surface.superview?.hitTest(upperLeft) === plus else {
            throw Failure(reason: "The macOS title bar intercepts New tab")
        }
        try hit(plus, in: surface)
        let field = surface.scene.newTabPage.field
        guard surface.client.destination == .newTab, field.currentEditor() != nil else {
            throw Failure(reason: "The plus did not open a focused address field")
        }
        try capture(surface, to: output.appendingPathComponent("nova-new-tab.png"))
        try press("Close New tab", in: surface)
        guard surface.client.destination == .home else { throw Failure(reason: "Close missed the new tab") }
    }
}
