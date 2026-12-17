package catalog

Board_Lane :: enum i32 { None = -1, Backlog, Todo, In_Progress, Done }

Board :: struct {
    lanes: [3]Board_Lane,
    lifted: i32,
    destination: Board_Lane,
}

start_board :: proc() -> Board {
    return {lanes={.Backlog,.In_Progress,.Done}, lifted=-1, destination=.None}
}

board_lift :: proc(board:^Board, issue:i32) {
    if board.lifted >= 0 || issue < 0 || issue >= len(board.lanes) { return }
    board.lifted = issue
}

board_preview :: proc(board:^Board, lane:Board_Lane) {
    if board.lifted < 0 { return }
    board.destination = board_can_drop(board^,lane) ? lane : .None
}

board_drop :: proc(board:^Board, lane:Board_Lane) {
    if board_can_drop(board^,lane) { board.lanes[board.lifted] = lane }
    board_cancel(board)
}

board_cancel :: proc(board:^Board) {
    board.lifted = -1
    board.destination = .None
}

board_can_drop :: proc(board:Board, lane:Board_Lane) -> bool {
    return board.lifted >= 0 && lane >= .Backlog && lane <= .Done && lane != board.lanes[board.lifted]
}
