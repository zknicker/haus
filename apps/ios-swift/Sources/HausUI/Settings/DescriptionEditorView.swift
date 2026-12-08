import SwiftUI

/// One prose field on its own screen: a person's or Captain's description,
/// or a Captain's conversation style. With a limit it counts characters and
/// refuses to confirm past it.
struct DescriptionEditorView: View {
    let title: String
    let value: String
    let limit: Int?
    let placeholder: String
    let footer: String?
    let confirmTitle: String
    let onSave: (String) async throws -> Void
    @FocusState private var isFocused: Bool
    @State private var draft: String
    @State private var isSaving = false
    @State private var errorMessage: String?

    init(
        title: String,
        value: String,
        limit: Int? = nil,
        placeholder: String = "Add a description…",
        footer: String? = nil,
        confirmTitle: String = "Save",
        onSave: @escaping (String) async throws -> Void
    ) {
        self.title = title
        self.value = value
        self.limit = limit
        self.placeholder = placeholder
        self.footer = footer
        self.confirmTitle = confirmTitle
        self.onSave = onSave
        _draft = State(initialValue: value)
    }

    private var hasChanges: Bool {
        draft != value
    }

    private var count: Int {
        draft.trimmingCharacters(in: .whitespacesAndNewlines).count
    }

    private var isOverLimit: Bool {
        limit.map { count > $0 } ?? false
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ZStack(alignment: .topLeading) {
                TextEditor(text: $draft)
                    .hausFont(.reading)
                    .foregroundStyle(HausPlatformColor.ink)
                    .scrollContentBackground(.hidden)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .focused($isFocused)
                    .accessibilityLabel(title)

                if draft.isEmpty {
                    Text(placeholder)
                        .hausFont(.reading)
                        .foregroundStyle(HausPlatformColor.faintInk)
                        .padding(.horizontal, 17)
                        .padding(.top, 18)
                        .allowsHitTesting(false)
                }
            }
            .background(HausPlatformColor.fill, in: .haus(HausRadius.large))

            HStack(alignment: .firstTextBaseline, spacing: 12) {
                if let footer {
                    Text(footer)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                }
                Spacer(minLength: 0)
                if let limit {
                    Text("\(count)/\(limit)")
                        .monospacedDigit()
                        .foregroundStyle(isOverLimit ? HausPlatformColor.critical : HausPlatformColor.faintInk)
                }
            }
            .hausFont(.metadata)
            .padding(.horizontal, 4)

            if let errorMessage {
                Text(errorMessage)
                    .hausFont(.metadata)
                    .foregroundStyle(HausPlatformColor.critical)
                    .padding(.horizontal, 4)
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 10)
        .padding(.bottom, 16)
        .background(HausPlatformColor.canvas)
        .navigationTitle(title)
        .hausInlineNavigationTitle()
        .toolbar {
            ToolbarItem(placement: .automatic) {
                Button {
                    Task { await saveDraft() }
                } label: {
                    if isSaving {
                        ProgressView()
                    } else {
                        Text(confirmTitle)
                    }
                }
                .disabled(!hasChanges || isOverLimit || isSaving)
                .accessibilityLabel("\(confirmTitle) \(title)")
            }
        }
        .task {
            try? await Task.sleep(nanoseconds: 250_000_000)
            guard !Task.isCancelled else { return }
            isFocused = true
        }
        .onDisappear {
            isFocused = false
        }
    }

    private func saveDraft() async {
        guard hasChanges, !isOverLimit, !isSaving else { return }

        isSaving = true
        errorMessage = nil
        do {
            try await onSave(draft)
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }
}

#Preview("Description editor") {
    NavigationStack {
        DescriptionEditorView(title: "Description", value: "", limit: 280) { _ in }
    }
}
