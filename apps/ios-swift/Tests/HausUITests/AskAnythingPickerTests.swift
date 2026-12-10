import SwiftUI
import Testing
@testable import HausUI

@Suite("Ask anything pickers")
struct AskAnythingPickerTests {
    @Test("A combined chip names each pick with a middle dot between")
    func combinedLabel() {
        let picker = AskAnythingPicker(id: "Model", sections: [
            section("Model", ["gpt-5.6-sol"], picked: "gpt-5.6-sol"),
            section("Effort", ["low", "medium"], picked: "medium"),
        ])
        #expect(picker.label == "gpt-5.6-sol · medium")
        #expect(picker.selected?.id == "gpt-5.6-sol")
    }

    @Test("A section with nothing picked drops out of the label")
    func unpickedSectionDropsOut() {
        let picker = AskAnythingPicker(id: "Repository", sections: [
            section("Repository", ["no-repo", "zknicker/haus"], picked: "zknicker/haus"),
            section("Base branch", [], picked: nil, empty: "Default branch"),
        ])
        #expect(picker.label == "zknicker/haus")
        #expect(!picker.isEmpty)
    }

    @Test("Nothing picked reads the first section's empty text")
    func emptyLabel() {
        let picker = AskAnythingPicker(id: "Device", choices: [], selection: .constant(nil), empty: "No Device attached")
        #expect(picker.label == "No Device attached")
        #expect(picker.isEmpty)
    }

    private func section(_ title: String, _ ids: [String], picked: String?, empty: String = "None") -> AskAnythingPickerSection {
        AskAnythingPickerSection(
            title: title,
            choices: ids.map { AskAnythingChoice(id: $0, name: $0) },
            selection: .constant(picked),
            empty: empty
        )
    }
}
