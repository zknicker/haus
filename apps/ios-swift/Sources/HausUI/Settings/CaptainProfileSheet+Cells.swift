import HausModels
import SwiftUI

/// The profile's cells, in desktop's order: Description, Conversation style,
/// Signature emoji, Color, Project, Machine, Model, Created. A Member sees
/// each one as a fact.
extension CaptainProfileForm {
    @ViewBuilder
    var cells: some View {
        if profile.canEdit {
            pushCell("Description", value: description.isEmpty ? "None" : description, route: .description)
            if let voice {
                pushCell("Conversation style", value: (style ?? voice.conversationStyle ?? "").nilIfEmpty ?? "Default", route: .conversationStyle)
                pushCell("Signature emoji", value: (emoji ?? voice.signatureEmoji) ?? CaptainSignatureEmoji.fallback, route: .signatureEmoji)
            }
            colorCell
            projectCell
            machineCell
            if agent.runtimeConfiguration?.canEdit == true {
                pushCell("Model", value: profile.modelLabel, route: .model)
            } else {
                CellRow("Model", fact: profile.modelLabel)
            }
        } else {
            CellRow("Description", fact: agent.description.isEmpty ? "None" : agent.description)
            CellRow("Color", fact: profile.colorLabel)
            CellRow("Project", fact: profile.home?.name ?? "None")
            CellRow("Machine", fact: profile.machine.name)
            CellRow("Model", fact: profile.modelLabel)
        }
        CellRow("Created", fact: profile.created)
        if profile.canEdit, automations != nil {
            pushCell("Automations", value: "Reminders, triggers", route: .automations)
        }
    }

    private func pushCell(_ label: String, value: String, route: CaptainProfileRoute) -> some View {
        CellRow(label) {
            Button { path.append(route) } label: {
                CellTriggerLabel(value, indicator: .push)
            }
            .buttonStyle(.cellTrigger)
            .accessibilityLabel("\(label), \(value)")
        }
    }

    private var colorCell: some View {
        CellRow("Color") {
            Menu {
                Picker("Color", selection: colorSelection) {
                    Text("Automatic").tag(String?.none)
                    ForEach(agentColorPresets, id: \.hex) { preset in
                        Label {
                            Text(preset.label)
                        } icon: {
                            Image(systemName: "circle.fill")
                                .symbolRenderingMode(.palette)
                                .foregroundStyle(AgentTint(hex: preset.hex).color)
                        }
                        .tag(String?.some(preset.hex))
                    }
                }
                .pickerStyle(.inline)
            } label: {
                CellTriggerLabel(profile.colorLabel, indicator: .menu) {
                    Circle()
                        .fill(AgentTint(hex: profile.resolvedColor).color)
                        .frame(width: 10, height: 10)
                }
            }
            .menuStyle(.button)
            .buttonStyle(.cellTrigger)
            .menuIndicator(.hidden)
            .disabled(isApplying)
        }
    }

    private var projectCell: some View {
        CellRow("Project") {
            Menu {
                Picker("Project", selection: projectSelection) {
                    ForEach(profile.projects) { project in
                        Text(project.name).tag(Optional(project.id))
                    }
                }
                .pickerStyle(.inline)
            } label: {
                CellTriggerLabel(profile.home?.name ?? "None", indicator: .menu)
            }
            .menuStyle(.button)
            .buttonStyle(.cellTrigger)
            .menuIndicator(.hidden)
            .disabled(isApplying || profile.projects.isEmpty)
        }
    }

    @ViewBuilder
    private var machineCell: some View {
        let current = profile.machine
        CellRow("Machine") {
            Menu {
                if machine?.change != nil {
                    Button("Cancel Move") { Task { await moveMachine(to: current.id, fromLastSynced: false) } }
                } else {
                    Picker("Machine", selection: machineSelection) {
                        ForEach(profile.machines) { choice in
                            Text(choice.name)
                                .badge(choice.isOnline ? "Online" : "Offline")
                                .tag(choice.id)
                        }
                    }
                    .pickerStyle(.inline)
                }
            } label: {
                CellTriggerLabel(current.name, indicator: .menu)
            }
            .menuStyle(.button)
            .buttonStyle(.cellTrigger)
            .menuIndicator(.hidden)
            .disabled(isApplying || machine == nil)
        }
        if let change = machine?.change {
            Text(CaptainMachineCopy.pending(change, from: current.name, machines: profile.machines))
                .hausFont(.metadata)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .listRowSeparator(.hidden)
                .listRowBackground(Color.clear)
        }
    }

    private var colorSelection: Binding<String?> {
        Binding(get: { profile.chosenColor }, set: { next in apply { try await actions.setColor(next) } })
    }

    private var projectSelection: Binding<String?> {
        Binding(get: { profile.home?.id }, set: { next in
            guard let next, next != profile.home?.id else { return }
            apply { try await actions.setHome(next) }
        })
    }

    private var machineSelection: Binding<String> {
        Binding(get: { profile.machineID }, set: { next in
            guard next != profile.machineID else { return }
            machineTarget = profile.machines.first { $0.id == next }
        })
    }

    func moveMachine(to computerID: String, fromLastSynced: Bool) async {
        isApplying = true
        failure = nil
        defer { isApplying = false }
        do {
            machine = try await actions.setMachine(computerID, fromLastSynced)
        } catch {
            failure = error.localizedDescription
        }
    }

    func apply(_ write: @escaping @MainActor () async throws -> Void) {
        Task {
            isApplying = true
            failure = nil
            defer { isApplying = false }
            do {
                try await write()
            } catch {
                failure = error.localizedDescription
            }
        }
    }
}

enum CaptainSignatureEmoji {
    /// What a Captain without a signature emoji reacts with.
    static let fallback = "👀"
}

private extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}
