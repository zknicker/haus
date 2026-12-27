import Foundation
import HausAppModel
import HausModels
import HausUI

/// Channel writes, each followed by the Chat list it changed, and who a
/// channel's screens list.
extension HausStore {
    /// The channel to open: the new one, or the one that already has this name.
    func createChannel(name: String, members: [ChannelMember]) async throws -> String {
        let chat = try await channels.create(name: name, members: ChannelMemberIDs(members))
        try await reloadChannels()
        return chat.id
    }

    func renameChannel(chatID: String, to name: String) async throws {
        try await channels.rename(chatID: chatID, to: name)
        try await reloadChannels()
    }

    func addToChannel(_ member: ChannelMember, chatID: String) async throws {
        try await channels.add(ChannelMemberIDs([member]), to: chatID)
        try await reloadChannels()
    }

    func removeFromChannel(_ member: ChannelMember, chatID: String) async throws {
        try await channels.remove(member, from: chatID)
        try await reloadChannels()
    }

    func restoreChannel(chatID: String) async throws {
        try await channels.setArchived(false, chatID: chatID)
        try await reloadChannels()
    }

    func reloadChannels() async throws {
        guard let serverID = activeServer?.id else { throw HausStoreError.serverUnavailable }
        try await reloadChats(serverID: serverID)
    }

    var channelViewer: ChannelMember? {
        (members?.viewerUserID).map(ChannelMember.user)
    }

    /// Everyone but the reader, Captains first.
    var channelCandidates: [ChannelPerson] {
        channelCaptains + channelPeople.filter { $0.member != channelViewer }
    }

    /// Nil for a Chat that isn't a channel.
    func channelMembership(chatID: String) -> ChannelMembership? {
        guard let chat = chatsByID[chatID], chat.kind == .channel else { return nil }
        let inside = Set(chat.participantAgentIDs.map(ChannelMember.agent) + chat.participantUserIDs.map(ChannelMember.user))
        return ChannelMembership(
            members: (channelPeople + channelCaptains).filter { inside.contains($0.member) },
            outsiders: (channelCaptains + channelPeople).filter { !inside.contains($0.member) },
            viewer: channelViewer,
            add: { [self] in try await addToChannel($0, chatID: chatID) },
            remove: { [self] in try await removeFromChannel($0, chatID: chatID) }
        )
    }

    private var channelCaptains: [ChannelPerson] {
        agents.map { agent in
            ChannelPerson(member: .agent(agent.id), name: agent.displayName, avatarURL: resolvedAvatarURL(agent.avatarURL))
        }
    }

    private var channelPeople: [ChannelPerson] {
        (members?.members ?? []).map { member in
            ChannelPerson(
                member: .user(member.userID),
                name: personName(member.userID),
                avatarURL: resolvedAvatarURL(member.avatarURL)
            )
        }
    }
}
