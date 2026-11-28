import Testing
@testable import HausUI

struct TaskMonogramTests {
    @Test func takesTheFirstLettersOfTheFirstTwoWordsThatCarryMeaning() {
        #expect(TaskMonogram.letters("Sign off on the core flow polish list") == "SO")
        #expect(TaskMonogram.letters("Audit the member directory") == "AM")
        #expect(TaskMonogram.letters("Check the Duo rail spacing") == "CD")
    }

    @Test func aOneWordTitleTakesItsFirstTwoLetters() {
        #expect(TaskMonogram.letters("refactor") == "RE")
        #expect(TaskMonogram.letters("x") == "X")
    }

    @Test func punctuationAndSmallWordsAloneStillName() {
        #expect(TaskMonogram.letters("Walk check: say hi") == "WC")
        #expect(TaskMonogram.letters("of the") == "OT")
        #expect(TaskMonogram.letters("—") == "?")
    }
}
