import Foundation
import HausModels
import HausTransport
import HausUI

/// The Captain profile sheet's reads and writes (desktop
/// `captain-profile-form.tsx`). Every write re-reads or replaces the record it
/// changed, so the sheet shows the Server's answer.
extension HausStore {
    /// Nil until the Agent directory and member list have landed.
    func captainProfile(agentID: String) -> CaptainProfilePresentation? {
        guard let agent = agentsByID[agentID],
              let settings = settingsData?.agents.first(where: { $0.id == agentID })
        else { return nil }
        let held = projects.projects ?? []
        return CaptainProfilePresentation(
            agent: settings,
            canEdit: canManageServer,
            chosenColor: agent.color?.lowercased(),
            automaticColor: resolveAgentColor(color: nil, avatarColor: agent.avatarColor, id: agent.id),
            resolvedColor: agent.resolvedColor,
            home: held.first { $0.homeAgentIDs.contains(agentID) }.map(Self.choice),
            projects: held.filter { $0.archivedAt == nil }.map(Self.choice),
            machineID: agent.computerID,
            machines: (computers ?? []).map { computer in
                CaptainMachineChoice(
                    id: computer.id,
                    name: computerLabel(computer),
                    isOnline: computer.health == .healthy || computer.health == .degraded
                )
            },
            created: createdLine(agent),
            wakePause: agentWakePause(agentID: agentID)
        )
    }

    func captainProfileActions(agentID: String) -> CaptainProfileActions {
        CaptainProfileActions(
            saveIdentity: { [self] name, description, change in
                _ = try await saveAgentProfile(agentID: agentID, handleChange: change, displayName: name, description: description)
            },
            loadVoice: { [self] in
                try await client.call(AgentProcedures.conversationStyle, try target(agentID))
            },
            saveVoice: { [self] style, emoji in
                let target = try target(agentID)
                return try await client.call(
                    AgentProcedures.updateConversationStyle,
                    UpdateAgentConversationStyleInput(
                        agentID: agentID,
                        serverID: target.serverID,
                        conversationStyle: style,
                        signatureEmoji: emoji
                    )
                )
            },
            setColor: { [self] color in
                let target = try target(agentID)
                let updated = try await client.call(
                    AgentProcedures.setColor,
                    SetAgentColorInput(agentID: agentID, color: color, serverID: target.serverID)
                )
                agents = agents.map { $0.id == updated.id ? updated : $0 }
            },
            setHome: { [self] projectID in
                let target = try target(agentID)
                _ = try await client.call(
                    AgentProcedures.setHome,
                    AgentSetHomeInput(agentID: agentID, projectID: projectID, serverID: target.serverID)
                )
                await projects.load()
            },
            loadMachine: { [self] in
                try await client.call(AgentProcedures.machine, try target(agentID))
            },
            setMachine: { [self] computerID, fromLastSynced in
                let target = try target(agentID)
                let machine = try await client.call(
                    AgentProcedures.setMachine,
                    AgentSetMachineInput(
                        agentID: agentID,
                        computerID: computerID,
                        fromLastSynced: fromLastSynced,
                        serverID: target.serverID
                    )
                )
                try await reloadAgents(serverID: target.serverID)
                return machine
            },
            saveRuntime: { [self] configuration in
                _ = try await saveAgentRuntime(agentID: agentID, configuration: configuration)
            },
            saveAvatar: { [self] payload in
                _ = try await saveAgentAvatar(agentID: agentID, payload: payload)
            },
            generateAvatar: { [self] concept in
                try await generateAgentAvatar(agentID: agentID, concept: concept)
            },
            restart: { [self] in
                _ = try await client.call(AgentProcedures.restart, try target(agentID))
            },
            reset: { [self] kind in
                let target = try target(agentID)
                _ = try await client.call(
                    AgentProcedures.reset,
                    AgentResetInput(agentID: agentID, kind: kind, serverID: target.serverID)
                )
            },
            delete: { [self] in
                let target = try target(agentID)
                guard let name = agentsByID[agentID]?.displayName else { throw HausStoreError.profileUnavailable }
                _ = try await client.call(
                    AgentProcedures.delete,
                    DeleteAgentInput(agentID: agentID, confirmation: name, serverID: target.serverID)
                )
                try await reloadAgents(serverID: target.serverID)
            }
        )
    }

    /// The Projects, Machines and model catalog the cells choose from.
    func loadCaptainProfileChoices() async {
        guard let serverID = activeServer?.id else { return }
        async let projectsRead: Void = projects.load()
        async let settingsRead: Void = loadComputers(serverID: serverID)
        _ = await (projectsRead, settingsRead)
    }

    private func target(_ agentID: String) throws -> AgentTarget {
        guard let serverID = activeServer?.id else { throw HausStoreError.serverUnavailable }
        return AgentTarget(agentID: agentID, serverID: serverID)
    }

    /// `Dec 7, 2026 by Zach`, or the date alone when the creator is unknown.
    private func createdLine(_ agent: AgentSummary) -> String {
        let date = agent.createdAt.formatted(date: .abbreviated, time: .omitted)
        let creator = members?.members.first { $0.userID == agent.createdByUserID }?.displayName
        return creator.map { "\(date) by \($0)" } ?? date
    }

    private static func choice(_ project: Project) -> CaptainProfileChoice {
        CaptainProfileChoice(id: project.id, name: project.name)
    }
}
