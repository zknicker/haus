import Foundation
import HausModels
import Testing

struct BrowserSiteModelsTests {
    @Test func theListReadsEachDomainAndItsDevice() throws {
        let sites = try ContractFixtures.decode([BrowserSite].self, #"""
        [{"domain":"github.com","computerId":"cmp_1"},{"domain":"mail.google.com","computerId":"cmp_2"}]
        """#)
        #expect(sites == [
            BrowserSite(domain: "github.com", computerID: "cmp_1"),
            BrowserSite(domain: "mail.google.com", computerID: "cmp_2"),
        ])
    }

    @Test func addingSendsANullPreviousDevice() throws {
        let input = SetBrowserSiteInput(serverID: "srv_1", domain: "github.com", previous: nil, computerID: "cmp_1")
        #expect(try ContractFixtures.encoded(input) == ContractFixtures.object(
            #"{"serverId":"srv_1","domain":"github.com","previous":null,"computerId":"cmp_1"}"#
        ))
    }

    @Test func removingSendsANullDevice() throws {
        let input = SetBrowserSiteInput(serverID: "srv_1", domain: "github.com", previous: "cmp_1", computerID: nil)
        #expect(try ContractFixtures.encoded(input) == ContractFixtures.object(
            #"{"serverId":"srv_1","domain":"github.com","previous":"cmp_1","computerId":null}"#
        ))
    }

    @Test func anIconAsksByServerDomainAndDevice() throws {
        let input = BrowserSiteIconInput(serverID: "srv_1", site: BrowserSite(domain: "github.com", computerID: "cmp_1"))
        #expect(try ContractFixtures.encoded(input) == ContractFixtures.object(
            #"{"serverId":"srv_1","domain":"github.com","computerId":"cmp_1"}"#
        ))
    }

    @Test func anIconReadsItsDataURL() throws {
        let icon = try ContractFixtures.decode([BrowserSiteIcon].self, #"["data:image/png;base64,aGF1cw=="]"#)
        #expect(icon.map(\.data) == [Data("haus".utf8)])
        #expect(throws: DecodingError.self) {
            try ContractFixtures.decode([BrowserSiteIcon].self, #"["https://github.com/favicon.ico"]"#)
        }
    }

    @Test(arguments: [
        ("  GitHub.com\n", "github.com"),
        ("mail.google.com", "mail.google.com"),
        ("a-b.co", "a-b.co"),
        ("xn--bcher-kva.example", "xn--bcher-kva.example"),
    ])
    func aDomainIsTrimmedAndLowercased(entry: String, domain: String) {
        #expect(BrowserSiteDomain.normalized(entry) == domain)
    }

    @Test(arguments: [
        "", "github", "https://github.com", "github.com/haus", "-a.com", "a-.com", "a..com", "github.c", "github.c0m",
        "192.168.0.1", "github.com:443",
        String(repeating: "a", count: 64) + ".com",
        String(repeating: "abcdefg.", count: 32) + "com",
    ])
    func anythingButADomainIsRefused(entry: String) {
        #expect(BrowserSiteDomain.normalized(entry) == nil)
    }
}
