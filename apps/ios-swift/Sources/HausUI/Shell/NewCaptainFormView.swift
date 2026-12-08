import HausModels
import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// What the New Captain form hands the App for `agent.create`.
public struct NewCaptainDraft: Equatable, Sendable {
    public let name: String
    public let handle: String
    public let projectID: String
    public let deviceID: String
    public let runtimeID: String
    public let modelID: String
    public let avatar: AvatarImagePayload?
}

/// A new Captain, laid out as its profile will be: the mark and the name in
/// place over the handle, then flat cells for its home Project, Machine,
/// runtime and model. `agent.create` refuses a Captain without a home Project
/// and a Device.
public struct NewCaptainFormView: View {
    private let projects: [AskAnythingChoice]
    private let devices: [AskAnythingChoice]
    private let runtimes: [SettingsRuntime]
    private let create: (NewCaptainDraft) async throws -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var handle = ""
    @State private var projectID: String?
    @State private var deviceID: String?
    @State private var runtimeID: String?
    @State private var modelID: String?
    @State private var photo: AvatarImagePayload?
    @State private var isCreating = false
    @State private var error: String?

    public init(
        projects: [AskAnythingChoice],
        devices: [AskAnythingChoice],
        runtimes: [SettingsRuntime],
        create: @escaping (NewCaptainDraft) async throws -> Void
    ) {
        self.projects = projects
        self.devices = devices
        self.runtimes = runtimes
        self.create = create
    }

    public var body: some View {
        NavigationStack {
            List {
                header
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                Section {
                    choiceCell("Project", choices: projects, selection: $projectID)
                    choiceCell("Machine", choices: devices, selection: $deviceID)
                    choiceCell("Runtime", choices: runtimes.map { AskAnythingChoice(id: $0.id, name: $0.label) }, selection: $runtimeID)
                    choiceCell("Model", choices: models.map { AskAnythingChoice(id: $0.id, name: $0.label) }, selection: $modelID)
                }
                if let error {
                    Text(error)
                        .hausFont(.metadata)
                        .foregroundStyle(HausPlatformColor.critical)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .background(HausPlatformColor.canvas)
            .navigationTitle("New Captain")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        Task { await submit() }
                    } label: {
                        if isCreating { ProgressView() } else { Text("Create Captain") }
                    }
                    .disabled(draft == nil || isCreating)
                }
            }
            .onAppear(perform: chooseDefaults)
            .onChange(of: projects) { chooseDefaults() }
            .onChange(of: devices) { chooseDefaults() }
            .onChange(of: runtimes) { chooseDefaults() }
            .onChange(of: runtimeID) { modelID = models.first?.id }
        }
        .presentationDetents([.large])
    }

    private var header: some View {
        VStack(spacing: 10) {
            CaptainMark(name: name.isEmpty ? "Captain" : name, side: Self.side) {
                NewCaptainPhoto(name: name.isEmpty ? "Captain" : name, photo: photo, size: Self.side * 2.squareRoot())
            }
            .overlay(alignment: .bottomTrailing) {
                let photo = $photo
                AvatarPhotoPicker(label: "Choose photo") { payload in
                    await MainActor.run { photo.wrappedValue = payload }
                }
                .offset(x: 6, y: 6)
            }
            VStack(spacing: 2) {
                TextField("Name", text: $name)
                    .hausFont(.profileName)
                    .foregroundStyle(HausPlatformColor.ink)
                    .multilineTextAlignment(.center)
                    .textFieldStyle(.plain)
                    .hausWordsAutocapitalization()
                    .onChange(of: name) { previous, current in
                        if handle.isEmpty || handle == Self.handle(from: previous) { handle = Self.handle(from: current) }
                    }
                    .accessibilityLabel("Name")
                HStack(spacing: 0) {
                    Text("@")
                    TextField("handle", text: $handle)
                        .textFieldStyle(.plain)
                        .fixedSize()
                        #if os(iOS)
                        .textInputAutocapitalization(.never)
                        #endif
                        .autocorrectionDisabled()
                        .accessibilityLabel("Handle")
                }
                .hausFont(.chrome)
                .foregroundStyle(HausPlatformColor.mutedInk)
                if !handle.isEmpty, !ParticipantHandle.isValid(handle) {
                    Text("Use 2 to 31 lowercase letters, numbers, or dashes.")
                        .hausFont(.metadata)
                        .foregroundStyle(HausPlatformColor.critical)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
    }

    private func choiceCell(_ label: String, choices: [AskAnythingChoice], selection: Binding<String?>) -> some View {
        CellRow(label) {
            Menu {
                Picker(label, selection: selection) {
                    ForEach(choices) { choice in
                        Text(choice.name).tag(Optional(choice.id))
                    }
                }
                .pickerStyle(.inline)
            } label: {
                CellTriggerLabel(choices.first { $0.id == selection.wrappedValue }?.name ?? "None", indicator: .menu)
            }
            .menuStyle(.button)
            .buttonStyle(.cellTrigger)
            .menuIndicator(.hidden)
            .disabled(choices.isEmpty)
        }
    }

    private var models: [SettingsRuntimeModel] {
        runtimes.first { $0.id == runtimeID }?.models ?? []
    }

    private var draft: NewCaptainDraft? {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, ParticipantHandle.isValid(handle),
              let projectID, let deviceID, let runtimeID, let modelID
        else { return nil }
        return NewCaptainDraft(
            name: trimmed,
            handle: handle.lowercased(),
            projectID: projectID,
            deviceID: deviceID,
            runtimeID: runtimeID,
            modelID: modelID,
            avatar: photo
        )
    }

    private func chooseDefaults() {
        projectID = projectID ?? projects.first?.id
        deviceID = deviceID ?? devices.first?.id
        runtimeID = runtimeID ?? runtimes.first?.id
        modelID = modelID ?? models.first?.id
    }

    private func submit() async {
        guard let draft else { return }
        isCreating = true
        defer { isCreating = false }
        do {
            try await create(draft)
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private static let side: CGFloat = 84

    nonisolated static func handle(from name: String) -> String {
        let lowered = name.lowercased().map { $0.isLetter || $0.isNumber ? $0 : "-" }
        let collapsed = String(lowered).split(separator: "-").joined(separator: "-")
        return String(collapsed.prefix(31))
    }
}

/// The picked photo before the Captain exists, else its initials.
private struct NewCaptainPhoto: View {
    let name: String
    let photo: AvatarImagePayload?
    let size: CGFloat

    var body: some View {
        #if canImport(UIKit)
        if let photo, let image = UIImage(data: photo.data) {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
                .frame(width: size, height: size)
        } else {
            AvatarView(name: name, url: nil, size: size)
        }
        #else
        AvatarView(name: name, url: nil, size: size)
        #endif
    }
}

#Preview("New Captain") {
    NewCaptainFormView(
        projects: [AskAnythingChoice(id: "p", name: "product")],
        devices: [AskAnythingChoice(id: "d", name: "MacBook Pro")],
        runtimes: [],
        create: { _ in }
    )
}
