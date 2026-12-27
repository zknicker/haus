import Foundation
import HausModels
import SwiftUI

/// Someone who is in a channel, or could be.
public struct ChannelPerson: Identifiable, Hashable, Sendable {
    public let member: ChannelMember
    public let name: String
    public let avatarURL: URL?

    public var id: ChannelMember { member }

    public init(member: ChannelMember, name: String, avatarURL: URL?) {
        self.member = member
        self.name = name
        self.avatarURL = avatarURL
    }

    var isCaptain: Bool {
        if case .agent = member { true } else { false }
    }
}

struct ChannelPersonMark: View {
    let person: ChannelPerson
    let side: CGFloat

    var body: some View {
        switch person.member {
        case .agent(let agentID):
            CaptainFaceMark(
                captain: CaptainIdentity(id: agentID, name: person.name, avatarURL: person.avatarURL),
                side: side
            )
        case .user:
            AvatarView(name: person.name, url: person.avatarURL, size: side)
        }
    }
}

struct ChannelPersonLabel: View {
    let person: ChannelPerson

    @ScaledMetric(relativeTo: .body) private var side: CGFloat = 28

    var body: some View {
        HStack(spacing: 12) {
            ChannelPersonMark(person: person, side: side)
            Text(person.name)
                .foregroundStyle(.primary)
                .lineLimit(1)
        }
    }
}

enum ChannelPreviewFixtures {
    static let zach = ChannelPerson(member: .user("user-zach"), name: "Zach Knickerbocker", avatarURL: nil)
    static let mia = ChannelPerson(member: .user("user-mia"), name: "Mia Chen", avatarURL: nil)
    static let blippy = ChannelPerson(member: .agent("agent-blippy"), name: "Blippy", avatarURL: nil)
    static let tiny = ChannelPerson(member: .agent("agent-tiny"), name: "Tiny", avatarURL: nil)
}
