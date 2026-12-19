import Foundation

/// The fence label Electron's code block shows, from `code-language.ts`.
enum CodeLanguage {
    static func label(_ fence: String) -> String {
        let name = fence.trimmingCharacters(in: .whitespaces).lowercased()
        return labels[name] ?? (name.isEmpty ? "Text" : name)
    }

    private static let labels: [String: String] = {
        let groups: [String: [String]] = [
            "Text": ["text", "txt", "plaintext", "plain text"],
            "C": ["c", "h"], "C++": ["cpp", "cc", "hpp"], "CSS": ["css"], "Diff": ["diff", "patch"],
            "Go": ["go"], "GraphQL": ["graphql", "gql"], "HTML": ["html", "htm"],
            "INI": ["ini", "cfg", "conf"], "Java": ["java"],
            "JavaScript": ["javascript", "js", "cjs", "mjs"], "JSON": ["json", "jsonc", "jsonl"],
            "Kotlin": ["kotlin", "kt", "kts"], "Lua": ["lua"], "Markdown": ["markdown", "md", "mdx"],
            "PHP": ["php"], "Python": ["python", "py"], "Ruby": ["ruby", "rb"], "Rust": ["rust", "rs"],
            "SCSS": ["scss"], "Shell": ["shell", "shellscript", "bash", "sh", "zsh"], "SQL": ["sql"],
            "Swift": ["swift"], "TOML": ["toml"], "TSX": ["tsx", "jsx"],
            "TypeScript": ["typescript", "ts", "cts", "mts"], "XML": ["xml", "svg"], "YAML": ["yaml", "yml"],
        ]
        var map: [String: String] = [:]
        for (label, names) in groups { for name in names { map[name] = label } }
        return map
    }()
}
