import Foundation
import HausModels
import HausTransport

/// Writes to the Server's channels. `ChatsModel` holds the channels themselves,
/// so the composition root re-reads the Chat list after each write.
@MainActor
public final class ChannelsModel {
    let client: TRPCClient
    let scope: ServerScope

    public init(client: TRPCClient, scope: ServerScope) {
        self.client = client
        self.scope = scope
    }

    /// The channel to open: the new one, or the one that already has this name.
    public func create(name: String, members: ChannelMemberIDs) async throws -> ChatSummary {
        let ticket = try scope.requireTicket()
        guard let input = ChannelCreateInput(name: name, serverID: ticket.serverID, members: members) else {
            throw ChannelEditError.invalidName
        }
        return try await client.write(ChannelProcedures.create, input).chat
    }

    public func rename(chatID: String, to name: String) async throws {
        let ticket = try scope.requireTicket()
        guard let input = ChannelRenameInput(chatID: chatID, name: name, serverID: ticket.serverID) else {
            throw ChannelEditError.invalidName
        }
        _ = try await client.write(ChannelProcedures.rename, input)
    }

    public func add(_ members: ChannelMemberIDs, to chatID: String) async throws {
        let ticket = try scope.requireTicket()
        let input = ChannelAddMembersInput(chatID: chatID, serverID: ticket.serverID, members: members)
        _ = try await client.write(ChannelProcedures.addMembers, input)
    }

    public func remove(_ member: ChannelMember, from chatID: String) async throws {
        let ticket = try scope.requireTicket()
        let input = ChannelRemoveMemberInput(chatID: chatID, member: member, serverID: ticket.serverID)
        _ = try await client.write(ChannelProcedures.removeMember, input)
    }

    public func setArchived(_ archived: Bool, chatID: String) async throws {
        let ticket = try scope.requireTicket()
        let procedure = archived ? ChannelProcedures.archive : ChannelProcedures.restore
        _ = try await client.write(procedure, ChatScopeInput(chatID: chatID, serverID: ticket.serverID))
    }
}

public enum ChannelEditError: LocalizedError, Equatable {
    case invalidName

    public var errorDescription: String? {
        "Channel names are single handles: letters, numbers, dashes, or underscores — no spaces, up to 32 characters."
    }
}
