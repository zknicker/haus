import Foundation
import HausModels
import HausTransport
@testable import HausAppModel

/// Real values for the model tests. The client points at a closed local port
/// and is never asked to send: a test drives a model's begin and land steps
/// directly, or holds real requests with `HeldReads`.
@MainActor
enum AppModelFixtures {
    static let client = TRPCClient(
        config: AppConfig(serverOrigin: URL(string: "http://127.0.0.1:9")!, productVersion: "0.0.0"),
        sessionTokenProvider: StaticSessionTokenProvider(token: nil),
        decoder: HausJSON.decoder()
    )

    static func server(_ id: String, name: String = "Haus") -> ServerSummary {
        decode(#"{"displayName":"\#(name)","id":"\#(id)","role":"owner","slug":"\#(id)"}"#)
    }

    static func task(
        _ id: String,
        title: String = "Rotate tokens",
        archived: Bool = false,
        serverID: String = "srv_a",
        version: Int = 1
    ) -> TaskRecord {
        let archivedAt = archived ? #""2026-11-04T00:00:00.000Z""# : "null"
        return decode("{\(taskFields(id, title: title, archivedAt: archivedAt, serverID: serverID, version: version))}")
    }

    private static func taskFields(
        _ id: String, title: String = "Rotate tokens", archivedAt: String = "null", serverID: String = "srv_a", version: Int = 1
    ) -> String {
        """
        "activity":"idle","agentId":"agt_task_\(id)","archivedAt":\(archivedAt),"captainId":null,
        "chatId":"chat_\(id)","computerId":"cmp_1","createdAt":"2026-11-03T00:00:00.000Z",
        "createdBy":{"kind":"user","userId":"user_1"},"description":"","followed":false,"id":"\(id)","model":"gpt-5",
        "origin":null,"projectId":"project_product","serverId":"\(serverID)",
        "shortId":"k3mq7xta","title":"\(title)","titleCustom":false,
        "updatedAt":"2026-11-03T00:00:00Z","version":\(version)
        """
    }

    static func project(_ id: String, name: String = "product") -> Project {
        decode(
            """
            {"archivedAt":null,"color":null,"defaultMachine":null,"description":null,"homeAgentIds":[],
             "icon":null,"id":"\(id)","key":"PROD","keyEditable":true,"name":"\(name)","serverId":"srv_a",
             "taskKeyId":"key_\(id)"}
            """
        )
    }

    static func detail(_ id: String, title: String = "Rotate tokens") -> TaskDetail {
        TaskDetail(task: task(id, title: title))
    }

    /// `task.get`'s answer for a Task with these pull requests.
    static func detailJSON(_ id: String, pulls: [Int]) -> String {
        let readings = pulls.map { number in
            """
            {"number":\(number),"repository":"haus/haus","state":"open","checks":"none","review":"none","title":null,
             "url":"https://github.com/haus/haus/pull/\(number)","additions":0,"deletions":0,"changedFiles":0,
             "observedAt":"2026-11-03T00:00:00.000Z","settledAt":null,"headSha":null,"source":"github"}
            """
        }
        return """
        {\(taskFields(id)),"activeRunId":null,"descriptionContent":"","descriptionTaskLinks":[],"mentions":[],
         "reminders":[],"pullRequests":[\(readings.joined(separator: ","))],"unreadCount":0}
        """
    }

    static func snapshot(userID: String, serverID: String, servers: [ServerSummary]) -> LaunchSnapshot {
        LaunchSnapshot(
            appProtocolVersion: HausAppProtocol.version,
            userID: userID,
            serverID: serverID,
            servers: servers,
            chats: HausPreviewFixtures.chats,
            agents: HausPreviewFixtures.agents,
            members: HausPreviewFixtures.memberDirectory,
            activeTasks: nil,
            pagesByChatID: [:]
        )
    }

    static func temporaryDirectory() -> URL {
        FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
    }

    static func defaults() -> UserDefaults {
        UserDefaults(suiteName: "haus.tests.\(UUID().uuidString)")!
    }

    private static func decode<Value: Decodable>(_ json: String) -> Value {
        do {
            return try HausJSON.decoder().decode(Value.self, from: Data(json.utf8))
        } catch {
            preconditionFailure("Invalid fixture: \(error)")
        }
    }
}

/// A staged-attachment holder for the draft store, which is generic over it.
final class StagedFiles {
    var names: [String] = []
    var discarded = false
}
