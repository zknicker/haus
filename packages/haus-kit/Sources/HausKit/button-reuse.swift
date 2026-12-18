import AppKit

extension Array where Element: NSButton {
    @MainActor public func indexedForReuse() -> [String: Element] {
        var result: [String: Element] = [:]
        for button in self {
            guard let id = button.identifier?.rawValue, result[id] == nil else {
                assertionFailure("Duplicate or missing button identity")
                button.removeFromSuperview()
                continue
            }
            result[id] = button
        }
        return result
    }
}
