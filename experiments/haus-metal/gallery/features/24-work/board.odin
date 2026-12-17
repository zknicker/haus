package feature_24_work
import "kit:ui"
import "gallery:catalog"

lane_names := [4]cstring{"Backlog","Todo","In progress","Done"}
lane_labels := [4]cstring{"Backlog issues","Todo issues","In progress issues","Done issues"}
lane_drops := [4]cstring{"Drop in Backlog","Drop in Todo","Drop in In progress","Drop in Done"}
lane_icons := [4]cstring{"circle.dotted","circle","circle.lefthalf.filled","checkmark.circle.fill"}
lane_tones := [4]ui.Tone{.Neutral,.Neutral,.Warning,.Success}
lane_inks := [4]ui.Ink{.Muted,.Muted,.Warning,.Success}

draw_board :: proc(c:^ui.Canvas, b:ui.Box, board:catalog.Board) {
    for _,index in lane_names {
        lane := L(index)
        col := ui.columns(b,index,len(lane_names),8)
        draw_lane(c,col,board,lane)
    }
}

draw_lane :: proc(c:^ui.Canvas, col:ui.Box, board:catalog.Board, lane:L) {
    radius := f32(ui.RADIUS)*2.5
    count := lane_count(board,lane)
    ui.fill(c,col,.Overlay,radius)
    if lane == board.destination { ui.stroke(c,col,.Accent,radius) }
    lane_heading(c,col,lane,count)
    ui.push(c,{box=col,kind=.Readout,option=i32(A.Board_Lane),text=lane_labels[lane],value=count,role=.Status})

    if count == 0 {
        ui.label(c,{col.x+6,col.y+81,col.w-12,22},"No issues",.Detail,.Muted,.Center)
    }
    y := col.y+40
    for issue,i in issues {
        if board.lanes[i] != lane { continue }
        row := ui.Box{col.x+5,y,col.w-10,83}
        lifted := board.lifted == i32(i)
        r := f32(ui.RADIUS)*1.5
        ui.fill(c,row,lifted ? .Raised : .Surface,r)
        ui.label(c,{row.x+6,row.y+8,row.w-35,18},issue.code,.Caption,.Muted)
        ui.label(c,{row.x+4,row.y+29,row.w-8,22},issue.title,.Label,lifted ? .Muted : .Text)
        if board.lifted < 0 {
            ui.target(c,row,issue.name,A.Board_Card,i32(i),.Row,radius=r)
        }
        trail := ui.Box{row.x+row.w-29,row.y+54,25,24}
        ui.photo(c,{row.x+row.w-27,row.y+7,20,20},issue.photo,ui.identity_radius(20))
        if board.lifted < 0 || lifted {
            ui.icon_button(c,trail,issue.move,"line.3.horizontal",A.Board_Handle,i32(i),.Muted,selected=lifted)
        }
        y += row.h+6
    }

    if catalog.board_can_drop(board,lane) {
        if lane == board.destination {
            indicator := ui.Box{col.x+6,y,col.w-12,41}
            ui.stroke(c,indicator,.Accent,f32(ui.RADIUS)*1.5)
        }
        ui.target(c,col,lane_drops[lane],A.Board_Lane,i32(lane),selected=lane==board.destination,radius=radius)
    }
}

lane_heading :: proc(c:^ui.Canvas, b:ui.Box, lane:L, count:i32) {
    ui.symbol(c,{b.x+5,b.y+5,16,24},lane_icons[lane],lane_inks[lane],13)
    ui.label(c,{b.x+23,b.y+5,b.w-42,24},lane_names[lane],.Label)
    ui.value(c,{b.x+b.w-17,b.y+5,11,24},"count",count,.Caption,.Muted)
}

lane_count :: proc(board:catalog.Board, lane:L) -> i32 {
    count:i32 = 0
    for status in board.lanes {
        if status == lane { count += 1 }
    }
    return count
}
