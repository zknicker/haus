import AppKit
import HausModels

/// A Captain's name above its messages is a link that mentions that Captain in the composer,
/// like the turn header name in the Electron transcript. Return on the name and VoiceOver's
/// press activate it through the same text view link path as a click.
extension Transcript {
    static func authorMentionURL(agentID: String) -> URL? {
        guard let host = agentID.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(.init(charactersIn: "-_.~")))
        else { return nil }
        return URL(string: "agent://\(host)?mention")
    }

    static func mentionedAuthor(_ url: URL) -> String? {
        guard url.scheme == "agent", url.query == "mention", let host = url.host, !host.isEmpty else { return nil }
        return host.removingPercentEncoding
    }
}
