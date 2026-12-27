import HausModels
import SwiftUI

/// Who is in a channel, who could be, and the writes that change it.
public struct ChannelMembership {
    /// People first, then Captains.
    let members: [ChannelPerson]
    /// Captains first, then people.
    let outsiders: [ChannelPerson]
    let viewer: ChannelMember?
    let add: @MainActor (ChannelMember) async throws -> Void
    let remove: @MainActor (ChannelMember) async throws -> Void

    public init(
        members: [ChannelPerson],
        outsiders: [ChannelPerson],
        viewer: ChannelMember?,
        add: @escaping @MainActor (ChannelMember) async throws -> Void,
        remove: @escaping @MainActor (ChannelMember) async throws -> Void
    ) {
        self.members = members
        self.outsiders = outsiders
        self.viewer = viewer
        self.add = add
        self.remove = remove
    }
}

/// A channel's members in its details, each with a remove button but the
/// reader's own row, and the menu that adds one.
struct ChannelMembersSection: View {
    let membership: ChannelMembership

    @State private var failure: String?

    var body: some View {
        Section {
            ForEach(membership.members) { person in
                HStack {
                    ChannelPersonLabel(person: person)
                    Spacer(minLength: 8)
                    if person.member != membership.viewer {
                        removeButton(person)
                    }
                }
            }
        } header: {
            header
        } footer: {
            if let failure {
                Text(failure).foregroundStyle(HausPlatformColor.critical)
            }
        }
    }

    private var header: some View {
        HStack(spacing: 6) {
            Text("Members")
            Text(membership.members.count, format: .number)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .monospacedDigit()
            Spacer(minLength: 8)
            if !membership.outsiders.isEmpty {
                Menu {
                    outsiderGroup("Captains", membership.outsiders.filter(\.isCaptain))
                    outsiderGroup("People", membership.outsiders.filter { !$0.isCaptain })
                } label: {
                    Image(systemName: "plus")
                        .font(.body.weight(.medium))
                        .foregroundStyle(HausPlatformColor.ink)
                        .frame(width: HausDensity.hitTarget, height: HausDensity.headerButton, alignment: .trailing)
                        .contentShape(.rect)
                }
                .accessibilityLabel("Add member")
            }
        }
    }

    @ViewBuilder
    private func outsiderGroup(_ title: String, _ people: [ChannelPerson]) -> some View {
        if !people.isEmpty {
            Section(title) {
                ForEach(people) { person in
                    Button(person.name) { write { try await membership.add(person.member) } }
                }
            }
        }
    }

    private func removeButton(_ person: ChannelPerson) -> some View {
        Button {
            write { try await membership.remove(person.member) }
        } label: {
            Image(systemName: "person.badge.minus")
                .foregroundStyle(HausPlatformColor.mutedInk)
                .frame(minWidth: HausDensity.hitTarget, minHeight: HausDensity.headerButton, alignment: .trailing)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Remove \(person.name)")
    }

    private func write(_ change: @escaping @MainActor () async throws -> Void) {
        Task {
            do {
                try await change()
                failure = nil
            } catch {
                failure = error.localizedDescription
            }
        }
    }
}

#Preview("Channel members") {
    List {
        ChannelMembersSection(membership: ChannelMembership(
            members: [ChannelPreviewFixtures.zach, ChannelPreviewFixtures.blippy],
            outsiders: [ChannelPreviewFixtures.tiny, ChannelPreviewFixtures.mia],
            viewer: ChannelPreviewFixtures.zach.member,
            add: { _ in },
            remove: { _ in }
        ))
    }
}
