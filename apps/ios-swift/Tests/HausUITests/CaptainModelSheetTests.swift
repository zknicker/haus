import Foundation
import HausModels
@testable import HausUI
import Testing

/// The Captain DM model chip's sheet, built from model connections and the runners' catalog.
struct CaptainModelSheetTests {
    private func connections() throws -> [ModelConnection] {
        let json = """
        [
          {"authKind":"setup-token","capacity":null,"enabled":true,"id":"claude-work","isDefault":false,"label":"Work","position":0,"provider":"claude","status":"ready","statusDetail":null,"updatedAt":"2027-01-15T08:00:00.000Z","webSearch":false},
          {"authKind":"oauth","capacity":null,"enabled":true,"id":"claude-max","isDefault":true,"label":"Zach’s Max","position":1,"provider":"claude","status":"ready","statusDetail":null,"updatedAt":"2027-01-15T08:00:00.000Z","webSearch":false},
          {"authKind":"api-key","capacity":null,"enabled":true,"id":"openai","isDefault":false,"label":"API key","position":2,"provider":"chatgpt","status":"ready","statusDetail":null,"updatedAt":"2027-01-15T08:00:00.000Z","webSearch":false},
          {"authKind":"api-key","capacity":null,"enabled":false,"id":"google","isDefault":false,"label":"Off","position":3,"provider":"gemini","status":"ready","statusDetail":null,"updatedAt":"2027-01-15T08:00:00.000Z","webSearch":false}
        ]
        """
        return try HausJSON.decoder().decode([ModelConnection].self, from: Data(json.utf8))
    }

    private let runtimes = [
        ComputerRuntimeSummary(id: "claude-code", label: "Claude Code", models: [
            ComputerModelSummary(id: "claude-opus-5-5", label: "Opus 5.5"),
            ComputerModelSummary(id: "claude-sonnet-5-5", label: "Sonnet 5.5"),
        ]),
        ComputerRuntimeSummary(id: "codex", label: "Codex", models: [
            ComputerModelSummary(id: "gpt-6.2-sol", label: "GPT-6.2 Sol"),
            ComputerModelSummary(id: "grok-5", label: "Grok 5"),
            ComputerModelSummary(id: "gemini-3", label: "Gemini 3"),
        ]),
    ]

    @Test func eachProviderGroupsItsModelsUnderItsDefaultConnection() throws {
        let sheet = CaptainModelSheet.presentation(
            captainName: "Blippy",
            current: AgentRuntimeConfiguration(modelID: "claude-opus-5-5", reasoningEffort: .high, runtimeID: "claude-code"),
            connections: try connections(),
            runtimes: runtimes,
            canConfigure: true
        )

        #expect(sheet.groups.map(\.title) == ["Claude · Zach’s Max", "ChatGPT · API key"])
        #expect(sheet.groups[0].options.map(\.model.id) == ["claude-opus-5-5", "claude-sonnet-5-5"])
        #expect(sheet.chipTitle == "Opus 5.5")
        #expect(sheet.isConfigurable)
    }

    @Test func aCaptainLeftOnGrokShowsItsModelWithNoProvider() throws {
        let sheet = CaptainModelSheet.presentation(
            captainName: "Blippy",
            current: AgentRuntimeConfiguration(modelID: "grok-5", reasoningEffort: .high, runtimeID: "codex"),
            connections: try connections(),
            runtimes: runtimes,
            canConfigure: true
        )

        #expect(sheet.chipTitle == "grok-5")
        #expect(sheet.chipProvider == nil)
        #expect(sheet.groups.flatMap(\.options).map(\.model.id) == ["claude-opus-5-5", "claude-sonnet-5-5", "gpt-6.2-sol"])
    }

    @Test func aMemberSeesTheModelReadOnly() throws {
        let sheet = CaptainModelSheet.presentation(
            captainName: "Blippy", current: nil, connections: try connections(), runtimes: runtimes, canConfigure: false
        )

        #expect(sheet.access == .viewerCannotConfigure)
    }

    @Test func aModelIdNamesItsProvider() {
        #expect(ModelProvider.forModel("z-ai/glm-5.3") == nil)
        #expect(ModelProvider.forModel("claude-opus-5-5") == .claude)
        #expect(ModelProvider.forModel("grok-5") == nil)
        #expect(ModelProvider.forModel("gemini-3") == .gemini)
        #expect(ModelProvider.forModel("gpt-6.2-sol") == .chatgpt)
    }
}
