import Foundation

/// Two letters that tell a Task apart in the rail, where every Task would
/// otherwise draw the same status ring: the first letters of the title's
/// first two words, skipping the small words most titles share.
public enum TaskMonogram {
    public static func letters(_ title: String) -> String {
        let words = title
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { !$0.isEmpty }
        let significant = words.filter { !smallWords.contains($0.lowercased()) }
        let picked = significant.isEmpty ? words : significant
        guard let first = picked.first else { return "?" }
        guard picked.count > 1 else { return String(first.prefix(2)).uppercased() }
        return (String(first.prefix(1)) + String(picked[1].prefix(1))).uppercased()
    }

    private static let smallWords: Set<String> = [
        "a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "of", "on", "or", "the", "to", "with",
    ]
}
