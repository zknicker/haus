import SwiftUI

/// A one-line palette row: a 28pt lead column, then the title.
struct SearchPaletteLine<Lead: View>: View {
    let title: String
    var detail: String?
    @ViewBuilder let lead: () -> Lead

    @ScaledMetric(relativeTo: .body) private var minHeight: CGFloat = 44
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        if isDense {
            DenseListRow(title: title, lead: lead, trailing: {
                if let detail {
                    Text(detail)
                        .hausFont(.denseMetadata)
                        .foregroundStyle(HausPlatformColor.faintInk)
                        .lineLimit(1)
                }
            })
            .accessibilityElement(children: .combine)
        } else {
            regular
        }
    }

    private var regular: some View {
        HStack(spacing: 0) {
            lead()
                .frame(width: 28, alignment: .leading)
            Text(title)
                .hausFont(.workRowTitle)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
            if let detail {
                Text(detail)
                    .hausFont(.workRowMeta)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .lineLimit(1)
                    .padding(.leading, 8)
            }
            Spacer(minLength: 0)
        }
        .frame(minHeight: minHeight)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

struct SearchCaptainRow: View {
    let captain: SearchCaptain

    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        SearchPaletteLine(title: captain.name) {
            SearchCaptainMark(captain: captain, side: isDense ? denseMark : 20)
        }
    }
}

struct SearchCaptainMark: View {
    let captain: SearchCaptain
    let side: CGFloat

    var body: some View {
        CaptainFaceMark(
            captain: CaptainIdentity(id: captain.id, name: captain.name, avatarURL: captain.avatarURL),
            side: side,
            isWorking: captain.isWorking
        )
    }
}

struct SearchChannelRow: View {
    let channel: ChatPresentation

    var body: some View {
        SearchPaletteLine(title: channel.title) {
            ChannelIconBox(size: ListLead.markSide)
        }
        .accessibilityValue(channel.unreadCount > 0 ? "Unread" : "")
    }
}

struct SearchProjectRow: View {
    let project: SearchProject

    var body: some View {
        SearchPaletteLine(title: project.name) {
            ProjectIconBox(appearance: project.appearance, size: ListLead.markSide)
        }
    }
}

struct SearchPersonRow: View {
    let person: SearchPerson

    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        SearchPaletteLine(title: person.name, detail: person.handle.map { "@\($0)" }) {
            AvatarView(name: person.name, url: person.avatarURL, size: isDense ? denseMark : 20)
        }
    }
}

struct SearchActionRow: View {
    let action: SearchPaletteAction

    var body: some View {
        SearchPaletteLine(title: action.title) {
            Image(systemName: action.systemImage)
                .resizable()
                .scaledToFit()
                .fontWeight(.regular)
                .frame(width: 17, height: 17)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .accessibilityHidden(true)
        }
    }
}

/// A Task as Recent lists it: the activity disc, the title, then the Captain's
/// mark with `Working · now`.
struct SearchTaskRow: View {
    let task: SearchTask
    let now: Date

    var body: some View {
        WorkListRow(title: task.title) {
            TaskActivityDisc(state: task.disc, size: 16, surface: HausPlatformColor.canvas)
        } meta: {
            if let captain = task.captain {
                SearchCaptainMark(captain: captain, side: 16)
            } else if let person = task.person {
                AvatarView(name: person.name, url: person.avatarURL, size: 16)
            }
            WorkMetaLine(pieces: [task.disc.label, HausCompactRelativeTime.label(for: task.updatedAt, now: now)])
        }
        .accessibilityValue(task.disc.label)
    }
}

/// The palette's glass field and the close circle beside it.
struct SearchPaletteField: View {
    @Binding var query: String
    var isFocused: FocusState<Bool>.Binding
    let onClose: () -> Void

    @ScaledMetric(relativeTo: .body) private var height: CGFloat = 44
    @ScaledMetric(relativeTo: .subheadline) private var denseHeight = HausDensity.searchField
    @Environment(\.isDenseList) private var isDense

    var body: some View {
        HStack(spacing: isDense ? HausDensity.leadGap : 12) {
            if isDense {
                field
                    .padding(.horizontal, 10)
                    .frame(height: denseHeight)
                    .background(HausPlatformColor.recessedSurface, in: .haus(HausDensity.radiusSmall))
                if showsClose {
                    Button("Cancel", action: onClose)
                        .hausFont(.denseRowLabel)
                        .foregroundStyle(HausPlatformColor.accentInk)
                        .frame(minHeight: HausDensity.hitTarget)
                        .transition(.opacity)
                }
            } else {
                field
                    .padding(.horizontal, 16)
                    .frame(height: height)
                    .glassEffect(.regular.interactive(), in: .capsule)
                if showsClose {
                    GlassChromeButton(.icon(.close), label: "Close", action: onClose)
                        .transition(.scale.combined(with: .opacity))
                }
            }
        }
        .padding(.horizontal, isDense ? HausDensity.listInset : 20)
        .animation(.snappy, value: showsClose)
    }

    private var field: some View {
        HStack(spacing: isDense ? 6 : 8) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: isDense ? 13 : 15, weight: .semibold))
                .foregroundStyle(HausPlatformColor.mutedInk)
                .accessibilityHidden(true)
            TextField("Search Haus", text: $query)
                .hausFont(isDense ? .denseSearchField : .workRowTitle)
                .focused(isFocused)
                .submitLabel(.search)
#if os(iOS)
                .textInputAutocapitalization(.never)
#endif
                .autocorrectionDisabled()
        }
    }

    /// The close circle shows only while the field is in use; at rest the
    /// field runs to the margin.
    private var showsClose: Bool {
        isFocused.wrappedValue || !query.isEmpty
    }
}
