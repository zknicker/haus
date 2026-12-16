import HausModels
import SwiftUI

struct CaptainColorCell: View {
    let profile: CaptainProfilePresentation
    @Binding var draft: String??

    private var choice: String? { draft ?? profile.chosenColor }
    private var hex: String { choice ?? profile.automaticColor }
    private var label: String {
        guard let choice else { return "Automatic" }
        return agentColorPresets.first { $0.hex == choice }?.label ?? choice.uppercased()
    }

    var body: some View {
        CellRow("Color") {
            HStack(spacing: 12) {
                Menu {
                    Picker("Color", selection: Binding(get: { choice }, set: { draft = .some($0) })) {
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
                        if let choice, !agentColorPresets.contains(where: { $0.hex == choice }) {
                            Text(choice.uppercased()).tag(String?.some(choice))
                        }
                    }
                    .pickerStyle(.inline)
                } label: {
                    CellTriggerLabel(label, indicator: .menu)
                }
                .menuStyle(.button)
                .buttonStyle(.cellTrigger)
                .menuIndicator(.hidden)

                ColorPicker("Custom color", selection: Binding(
                    get: { AgentTint(hex: hex).color },
                    set: { draft = .some(Self.hex($0)) }
                ), supportsOpacity: false)
                .labelsHidden()
            }
        }
    }

    static func hex(_ color: Color) -> String {
        let value = color.resolve(in: EnvironmentValues())
        let channels = [value.red, value.green, value.blue].map { Int((min(1, max(0, $0)) * 255).rounded()) }
        return String(format: "#%02x%02x%02x", channels[0], channels[1], channels[2])
    }
}
