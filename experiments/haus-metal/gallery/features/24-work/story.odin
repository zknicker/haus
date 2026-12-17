package feature_24_work
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
L :: catalog.Board_Lane
names := [?]cstring{"Board","List","Issue"}
icons := [?]cstring{"rectangle.3.group","list.bullet","checklist"}

Issue :: struct {
    code, title, name, move, photo, detail: cstring,
}

issues := [?]Issue{
    {"HAU-128","Fix the sidebar","HAU-128 Fix the sidebar","Move HAU-128","tiny",
        "Keep unread badges aligned across Projects."},
    {"HAU-131","Check focus","HAU-131 Check focus","Move HAU-131","blippy",
        "Keep keyboard focus visible after navigating."},
    {"HAU-134","Review icons","HAU-134 Review icons","Move HAU-134","owner",
        "Review Task and Project icons at large sizes."},
}

story :: proc() -> catalog.Example {
    return {"Work board","rectangle.3.group","Drag an Issue to change its status or open it to see the details.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"View")
    if s.variant == 0 {
        catalog.hint(c,p,"↵","Lift or drop")
        catalog.hint(c,p,"Tab","Choose a status",1)
        catalog.hint(c,p,"Esc","Cancel",2)
        if s.board.lifted >= 0 {
            ui.button(c,A.Board_Cancel,{p.x,p.y+109,p.w,32},"Cancel move",.Ghost)
        }
    }

    b := ui.inset(r.preview,12)
    if s.variant == 2 {
        issue_details(c,ui.inset(b,12),s,0)
        return
    }

    ui.label(c,{b.x,b.y,160,32},"Work",.Subtitle)
    ui.picker(c,{b.x+b.w-143,b.y,143,32},"Issue view","All issues",A.Menu,i32(A.Choose),icons[s.variant])
    for i in 0..<2 { ui.menu_item(c,names[i],A.Choose,i32(i),s.variant==i32(i)) }
    content := ui.Box{b.x,b.y+46,b.w,b.h-46}
    if s.variant == 0 { draw_board(c,content,s.board) }
    else { draw_list(c,content,s.board) }
    if s.panel != 0 {
        ui.modal(c,catalog.window(r),"Issue details")
        width := min(f32(370),b.w-40)
        drawer := ui.Box{b.x+b.w-width,b.y,width,b.h}
        ui.card(c,drawer,0,.Overlay)
        d := ui.inset(drawer,17)
        ui.icon_button(c,{d.x+d.w-28,d.y,28,28},"Close issue","xmark",A.Panel)
        issue_details(c,d,s,s.selection)
    }
}

draw_list :: proc(c:^ui.Canvas, b:ui.Box, board:catalog.Board) {
    y := b.y
    order := [?]L{.In_Progress,.Todo,.Backlog}
    for lane in order {
        count := lane_count(board,lane)
        if count == 0 { continue }
        lane_heading(c,{b.x,y,b.w,34},lane,count)
        y += 34
        for issue,i in issues {
            if board.lanes[i] != lane { continue }
            row := ui.Box{b.x,y,b.w,38}
            ui.label(c,{row.x+13,y,74,38},issue.code,.Caption,.Muted)
            ui.label(c,{row.x+91,y,row.w-135,38},issue.title,.Detail)
            ui.photo(c,{row.x+row.w-31,y+9,20,20},issue.photo,ui.identity_radius(20))
            ui.target(c,row,issue.name,A.Board_Card,i32(i),.Row)
            ui.separator(c,row,row.h)
            y += row.h
        }
    }
    if y == b.y { ui.label(c,{b.x,b.y,b.w,38},"No issues",.Detail,.Muted,.Center) }
}

issue_details :: proc(c:^ui.Canvas, b:ui.Box, s:catalog.State, index:i32) {
    issue := issues[index]
    lane := s.board.lanes[index]
    ui.label(c,{b.x,b.y,b.w-32,30},issue.code,.Caption,.Muted)
    ui.label(c,{b.x,b.y+37,b.w,34},issue.title,.Heading)
    ui.chip(c,{b.x,b.y+87,124,30},lane_names[lane],lane_tones[lane],lane_icons[lane])
    ui.photo(c,{b.x+138,b.y+90,24,24},issue.photo,ui.identity_radius(24))
    ui.label(c,{b.x,b.y+144,b.w,25},"Description",.Label)
    ui.label(c,{b.x,b.y+175,b.w,25},issue.detail,.Detail,.Muted)
}
