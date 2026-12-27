import HausModels
import SwiftUI

/// A new channel's name and first members. Whoever starts it is in it.
public struct NewChannelFormView: View {
    @Environment(\.dismiss) private var dismiss

    private let others: [ChannelPerson]
    private let create: @MainActor (_ name: String, _ members: [ChannelMember]) async throws -> Void

    @State private var name = ""
    @State private var chosen: Set<ChannelMember> = []
    @State private var isSubmitting = false
    @State private var submitError: String?

    /// - Parameter others: everyone but the reader, Captains first.
    public init(
        others: [ChannelPerson],
        create: @escaping @MainActor (_ name: String, _ members: [ChannelMember]) async throws -> Void
    ) {
        self.others = others
        self.create = create
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section {
                    HandleNameField(
                        title: "Channel name",
                        name: $name,
                        issue: ChannelNameIssue.of(name),
                        onSubmit: submit
                    )
                }
                if !others.isEmpty {
                    Section("Members") {
                        ForEach(others) { person in
                            choiceRow(person)
                        }
                    }
                }
            }
            .navigationTitle("New channel")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(action: submit) {
                        if isSubmitting { ProgressView() } else { Text("Create") }
                    }
                    .disabled(!canSubmit)
                }
            }
            .alert("Couldn’t create channel", isPresented: hasSubmitError) {
                Button("OK") { submitError = nil }
            } message: {
                Text(submitError ?? "")
            }
        }
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
        .presentationBackground(HausPlatformColor.groupedBackground)
    }

    private func choiceRow(_ person: ChannelPerson) -> some View {
        let isChosen = chosen.contains(person.member)
        return Button {
            if isChosen { chosen.remove(person.member) } else { chosen.insert(person.member) }
        } label: {
            HStack {
                ChannelPersonLabel(person: person)
                Spacer(minLength: 8)
                Image(systemName: "checkmark")
                    .fontWeight(.semibold)
                    .foregroundStyle(HausPlatformColor.accentInk)
                    .opacity(isChosen ? 1 : 0)
                    .accessibilityHidden(true)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isChosen ? .isSelected : [])
    }

    private var canSubmit: Bool {
        HandleName.isValid(name) && !isSubmitting
    }

    private var hasSubmitError: Binding<Bool> {
        Binding(get: { submitError != nil }, set: { if !$0 { submitError = nil } })
    }

    private func submit() {
        guard canSubmit else { return }
        isSubmitting = true
        Task {
            defer { isSubmitting = false }
            do {
                try await create(name, others.map(\.member).filter(chosen.contains))
                dismiss()
            } catch {
                submitError = error.localizedDescription
            }
        }
    }
}

#Preview("New channel") {
    NewChannelFormView(
        others: [ChannelPreviewFixtures.blippy, ChannelPreviewFixtures.tiny, ChannelPreviewFixtures.mia],
        create: { _, _ in }
    )
}
