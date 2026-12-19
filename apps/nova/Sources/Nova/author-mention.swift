import AppKit
import HausModels
import NovaClient

extension Surface {
    /// Mentions a transcript author in this chat's composer at the caret, keeping the draft. With no
    /// writable composer here, the name opens the Captain's profile instead.
    func mentionAuthor(agentID: String) {
        let serverID = client.server?.id
        guard let agent = client.sidebar.agents.first(where: { $0.id == agentID && $0.serverID == serverID }) else { return }
        guard editingChat != nil, editingChat == client.chatID, !editorScroll.isHidden,
            client.selected?.isReadOnly != true, commands.isHidden, viewer.isHidden, !actions.modal,
            let encoded = agentID.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(.init(charactersIn: "-_.~")))
        else { return showCaptainProfile(agentID: agentID) }
        actions.close()
        window?.makeFirstResponder(editor)
        mentions.insert(ComposerMentionIdentity(id: "agent://" + encoded, name: agent.displayName), in: self)
    }
}
