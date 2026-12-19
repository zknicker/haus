import AppKit
import HausKit
import HausModels

/// A Project's glyph in its colored box, matching the App's `ChannelIconBox`.
///
/// Geometry comes from the Apple clients' generated hugeicons catalogs. Those load
/// once off the main actor. Until then, and for a chat that is not a Project,
/// `image` returns nil and the caller keeps its plain mark.
@MainActor final class ProjectMarks {
    static let shared = ProjectMarks()

    private var catalog: Catalog?
    private var loading = false
    private let waiting = NSHashTable<Surface>.weakObjects()
    private var images: [String: NSImage] = [:]

    func load(into surface: Surface) {
        guard catalog == nil else { return }
        waiting.add(surface)
        guard !loading else { return }
        loading = true
        Task {
            guard let loaded = await Self.read() else {
                print("Project icon catalog unavailable")
                return
            }
            catalog = loaded
            for surface in waiting.allObjects { surface.refresh() }
            waiting.removeAllObjects()
        }
    }

    func image(_ chat: ChatSummary, size: CGFloat, dark: Bool) -> NSImage? {
        guard chat.kind == .channel, let catalog else { return nil }
        let key = "\(chat.icon ?? "")|\(chat.color ?? "")|\(size)|\(dark)"
        if let cached = images[key] { return cached }
        let preset = KitGlyph.projectColors[chat.color?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() ?? ""]
        let tint = preset.map { dark ? $0.dark : $0.light }
        let custom = chat.icon.flatMap { catalog.icons[$0] }
        let ink = tint ?? (dark ? 0xE3E3E3 : 0x333336)
        let glyph = KitGlyph.project(custom, color: Self.color(ink))
        let fill = tint.map { Self.color($0).withAlphaComponent(dark ? 0.22 : size == 24 ? 0.17 : 0.20) }
            ?? Self.color(dark ? 0xFCFCFC : 0x18181B).withAlphaComponent(dark ? 0.18 : size == 24 ? 0.14 : 0.16)

        let image = NSImage(size: NSSize(width: size, height: size))
        let pixels = Int((size * 2).rounded())
        guard let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8, samplesPerPixel: 4,
            hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
        else { return nil }
        rep.size = image.size
        let bounds = CGRect(origin: .zero, size: image.size)
        let side: CGFloat = size == 24 ? 16 : 14
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        fill.setFill()
        KitCorners.path(bounds, radius: KitMetrics.identityRadius(for: size)).fill()
        glyph?.draw(in: bounds.insetBy(dx: (size - side) / 2, dy: (size - side) / 2))
        NSGraphicsContext.restoreGraphicsState()
        image.addRepresentation(rep)
        images[key] = image
        return image
    }

    private static func color(_ hex: UInt32) -> NSColor {
        NSColor(srgbRed: CGFloat(hex >> 16 & 0xFF) / 255, green: CGFloat(hex >> 8 & 0xFF) / 255,
                blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }

    private struct Catalog: Decodable, Sendable { let icons: [String: [KitGlyph.Path]] }

    @concurrent nonisolated private static func read() async -> Catalog? {
        guard let url = Bundle.main.url(forResource: "channel-icons", withExtension: "json") else { return nil }
        do { return try JSONDecoder().decode(Catalog.self, from: Data(contentsOf: url, options: .mappedIfSafe)) }
        catch { print("Channel marks:", error.localizedDescription); return nil }
    }
}

extension Scene {
    /// A Project's colored glyph, or the gray hash for one without an appearance. Nil for
    /// other chats and until the catalog loads.
    func projectMark(_ chat: ChatSummary, size: CGFloat) -> NSImage? {
        ProjectMarks.shared.image(chat, size: size, dark: light == 0)
    }
}
