package feature_46_date
import "kit:ui"
import "gallery:catalog"

issue_date :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    b := ui.center(r.preview,min(f32(438),r.preview.w-32),120,-115)
    ui.label(c,{b.x,b.y,b.w,24},"HAUS-214",.Caption,.Muted)
    ui.label(c,{b.x,b.y+27,b.w,34},"Keep the Inbox route stable",.Heading)

    m := s.due_calendar
    trigger := ui.box(b.x,b.y+74,94,28)
    ui.symbol(c,{trigger.x+5,trigger.y,15,trigger.h},"calendar",.Muted,15)
    text := ui.box(trigger.x+27,trigger.y,trigger.w-29,trigger.h)
    if m.selected != 0 {
        ui.value(c,text,"due-date",m.selected,.Detail,m.selected < m.today ? .Danger_Text : .Text)
    } else {
        ui.label(c,text,"Due date",.Detail,.Muted)
    }
    ui.target(c,trigger,"Due date",A.Due_Date,role=.Popup,radius=ui.BUTTON_RADIUS)
    if m.selected != 0 {
        ui.icon_button(c,{trigger.x+trigger.w+2,trigger.y,28,28},"Clear due date","xmark",A.Calendar_Clear,ink=.Muted)
    }
    if m.month == 0 { return }

    // The DatePicker popover is centered under its trigger and shares the preview's clipping bounds.
    anchor := ui.box(trigger.x+(trigger.w-ui.CALENDAR_SIZE)/2,trigger.y,ui.CALENDAR_SIZE,trigger.h)
    popup := ui.popover(c,r.preview,anchor,"Due date calendar",ui.CALENDAR_SIZE,ui.calendar_height(m),radius=ui.RADIUS*2.5)
    ui.calendar_grid(c,popup,m,A.Calendar_Month,A.Calendar_Day)
}
