import HausModels
import SwiftUI

struct AgentRuntimeConfigurationView: View {
    @Environment(\.dismiss) private var dismiss
    let configuration: SettingsAgentRuntimeConfiguration
    let onSave: (AgentRuntimeConfiguration) async throws -> Void
    @State private var runtimeID: String
    @State private var modelID: String
    @State private var reasoningEffort: AgentReasoningEffort
    @State private var isSaving = false
    @State private var errorMessage: String?

    init(
        configuration: SettingsAgentRuntimeConfiguration,
        onSave: @escaping (AgentRuntimeConfiguration) async throws -> Void
    ) {
        self.configuration = configuration
        self.onSave = onSave
        _runtimeID = State(initialValue: configuration.desired.runtimeID)
        _modelID = State(initialValue: configuration.desired.modelID)
        _reasoningEffort = State(initialValue: configuration.desired.reasoningEffort)
    }

    var body: some View {
        List {
            Section {
                pickerCell("Runtime", value: runtimeLabel, options: runtimeOptions, selection: Binding(get: { runtimeID }, set: selectRuntime))
                pickerCell("Model", value: modelLabel, options: modelOptions, selection: Binding(get: { modelID }, set: selectModel))
                if reasoningOptions.isEmpty {
                    CellRow("Reasoning effort", fact: reasoningEffort.displayName)
                } else {
                    pickerCell(
                        "Reasoning effort",
                        value: reasoningEffort.displayName,
                        options: reasoningOptions.map { ($0, $0.displayName) },
                        selection: $reasoningEffort
                    )
                }
            } footer: {
                VStack(alignment: .leading, spacing: 6) {
                    Text(configurationDescription)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                    if !isDraftAvailable {
                        Text(unavailableMessage)
                            .foregroundStyle(HausPlatformColor.caution)
                    }
                    if let errorMessage {
                        Text(errorMessage)
                            .foregroundStyle(HausPlatformColor.critical)
                    }
                }
                .hausFont(.metadata)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(HausPlatformColor.canvas)
        .navigationTitle("Model")
        .hausInlineNavigationTitle()
        .toolbar {
            ToolbarItem(placement: .automatic) {
                Button {
                    Task { await save() }
                } label: {
                    if isSaving {
                        ProgressView()
                    } else {
                        Text("Save")
                    }
                }
                .disabled(!isDraftAvailable || !hasChanges || isSaving)
                .accessibilityLabel("Save model")
            }
        }
    }

    private func pickerCell<Value: Hashable>(
        _ label: String,
        value: String,
        options: [(Value, String)],
        selection: Binding<Value>
    ) -> some View {
        CellRow(label) {
            Menu {
                Picker(label, selection: selection) {
                    ForEach(options, id: \.0) { option in
                        Text(option.1).tag(option.0)
                    }
                }
                .pickerStyle(.inline)
            } label: {
                CellTriggerLabel(value, indicator: .menu)
            }
            .menuStyle(.button)
            .buttonStyle(.cellTrigger)
            .menuIndicator(.hidden)
        }
    }

    private var runtimeLabel: String {
        runtimeOptions.first { $0.0 == runtimeID }?.1 ?? runtimeID
    }

    private var modelLabel: String {
        modelOptions.first { $0.0 == modelID }?.1 ?? modelID
    }

    private var hasChanges: Bool {
        draft != configuration.desired
    }

    private var selectedRuntime: SettingsRuntime? {
        configuration.runtimes.first { $0.id == runtimeID }
    }

    private var selectedModel: SettingsRuntimeModel? {
        selectedRuntime?.models.first { $0.id == modelID }
    }

    private var runtimeOptions: [(String, String)] {
        var options = configuration.runtimes.map { ($0.id, $0.label) }
        if !options.contains(where: { $0.0 == runtimeID }) {
            options.insert((runtimeID, "\(settingsRuntimeDisplayName(runtimeID)) · Not installed"), at: 0)
        }
        return options
    }

    private var modelOptions: [(String, String)] {
        var options = selectedRuntime?.models.map { ($0.id, $0.label) } ?? []
        if !options.contains(where: { $0.0 == modelID }) {
            options.insert((modelID, "\(modelID) · Not installed"), at: 0)
        }
        return options
    }

    private var reasoningOptions: [AgentReasoningEffort] {
        selectedModel?.supportedReasoningEfforts ?? []
    }

    private var draft: AgentRuntimeConfiguration {
        AgentRuntimeConfiguration(
            modelID: modelID,
            reasoningEffort: reasoningEffort,
            runtimeID: runtimeID
        )
    }

    private var isDraftAvailable: Bool {
        configuration.canEdit && configuration.isAvailable(draft)
    }

    private var configurationDescription: String {
        if reasoningChangeResetsSession(runtimeID: runtimeID) {
            return "Changes apply on the next turn. Runtime or model changes start a fresh session; Grok Build also starts a fresh session when reasoning effort changes."
        }
        return "Changes apply on the next turn. Runtime or model changes start a fresh session; reasoning effort changes preserve conversation context."
    }

    private var unavailableMessage: String {
        if configuration.runtimes.isEmpty {
            return "The assigned device inventory is unavailable. Reconnect the device before saving."
        }
        return "This selection is not reported by the assigned device. Choose an installed runtime, model, and supported reasoning effort."
    }

    private func selectRuntime(_ nextRuntimeID: String) {
        runtimeID = nextRuntimeID
        guard let runtime = configuration.runtimes.first(where: { $0.id == nextRuntimeID }) else { return }
        modelID = runtime.models.first?.id ?? ""
        selectSupportedReasoningEffort()
    }

    private func selectModel(_ nextModelID: String) {
        modelID = nextModelID
        selectSupportedReasoningEffort()
    }

    private func selectSupportedReasoningEffort() {
        guard let model = selectedModel else { return }
        if !model.supportedReasoningEfforts.contains(reasoningEffort) {
            reasoningEffort = model.defaultEffort
        }
    }

    private func save() async {
        guard isDraftAvailable, !isSaving else { return }
        isSaving = true
        errorMessage = nil
        do {
            try await onSave(draft)
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
        isSaving = false
    }
}
