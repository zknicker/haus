import HausAppModel
import HausModels
import HausUI
import SwiftUI

/// The Activity tab's root, reading through the store: the Captains working
/// now from the live activity, and the Server's settled turns from its own
/// `ActivityLogModel`, read afresh for each Server.
struct ActivityTabScreen: View {
    let store: HausStore
    let onOpen: (HomeRowTarget) -> Void

    @State private var log: ActivityLogModel?

    var body: some View {
        ActivityTabView(
            log: presentation,
            onOpen: onOpen,
            onRefresh: { await log?.refresh() },
            onLoadOlder: { await log?.loadOlder() }
        )
        .task(id: store.scope.serverID) {
            let model = log ?? ActivityLogModel(client: store.client, scope: store.scope)
            if log == nil { log = model } else { model.reset() }
            await model.refresh()
        }
    }

    private var presentation: ActivityLogPresentation {
        ActivityLogPresentation(
            workingNow: store.activityWorkingNow,
            days: log?.turns.map { turns in
                // A day whose turns all dropped out lists nothing, so it goes.
                ActivityLogDays.days(turns).compactMap { day in
                    let turns = day.turns.compactMap(store.activityTurn)
                    return turns.isEmpty ? nil : ActivityDayPresentation(start: day.start, turns: turns)
                }
            },
            hasOlder: log?.hasOlder ?? false,
            isLoadingOlder: log?.isLoadingOlder ?? false,
            failed: log?.failed ?? false
        )
    }
}

extension HausStore {
    /// The Captains in a turn now, each with the step it is on.
    var activityWorkingNow: [ActivityNowPresentation] {
        agents
            .filter { availability(for: $0) == .working }
            .map { agent in
                ActivityNowPresentation(
                    captain: captainIdentity(agent),
                    step: currentActivityPresentation(agentID: agent.id)?.title ?? "Working…"
                )
            }
    }

    /// A settled turn as the log lists it, opening the Chat that woke it, or
    /// else the Captain's DM. A turn of a Captain no longer on the Server
    /// drops out.
    func activityTurn(_ turn: AgentTurn) -> ActivityTurnPresentation? {
        guard let agent = agentsByID[turn.agentID] else { return nil }
        let chatID = ActivityTurnPresentation.triggerChatID(turn)
        let chat = chatID.flatMap { chatsByID[$0] }
        let reachable = chatID.flatMap { id in chat != nil || taskID(forChatID: id) != nil ? id : nil }
        return ActivityTurnPresentation(
            turn: turn,
            captain: captainIdentity(agent),
            place: chat.map(originPlace),
            target: reachable.map(HomeRowTarget.chat) ?? .captain(agent.id)
        )
    }
}
