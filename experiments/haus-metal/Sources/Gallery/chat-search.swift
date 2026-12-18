import AppKit

/// Return in the query field submits it and keeps focus there. Down moves to the results,
/// and Return on a result opens it.
@MainActor enum GalleryChatSearch {
    static let page = "Chat search"
    static let field = "Search messages"

    static func submit(in host: GalleryView) -> Bool {
        let scene = host.scene
        guard scene.current.title == page else { return false }
        if scene.state.typed != 0 {
            let count = scene.controls.filter { $0.semanticRole == .row && $0.action == .panel }.count
            host.announce(count == 0 ? "No results" : count == 1 ? "1 result" : "\(count) results")
        }
        return true
    }
}

extension GalleryView {
    /// Clear filters leaves the canvas when pressed, so focus returns to the query it preserved.
    func restoresChatSearch(_ item: Command) -> Bool {
        scene.current.title == GalleryChatSearch.page && item.type == .target && item.action == .order
    }
}
