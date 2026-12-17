package catalog

// A gallery fixture with three rows. Preview the order until drop or cancel.
Order :: struct {
    rows, before: [3]i32,
    lifted: i32,
}

start_order :: proc() -> Order { return {rows={0,1,2},lifted=-1} }

move :: proc(order:^Order, over:i32) {
    if order.lifted < 0 || over == order.lifted { return }
    source, dest := -1,-1
    for id,i in order.rows {
        if id == order.lifted { source = i }
        if id == over { dest = i }
    }
    if source < 0 || dest < 0 { return }
    step := source < dest ? 1 : -1
    for i := source; i != dest; i += step { order.rows[i] = order.rows[i+step] }
    order.rows[dest] = order.lifted
}
