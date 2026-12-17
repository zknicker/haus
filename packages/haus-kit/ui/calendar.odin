package ui

// Gregorian dates are projected by the client using its local calendar and time zone.
Calendar_View :: struct {
    month, days, previous_days, leading, first_weekday, today, selected, focused, navigation, right_to_left: i32,
}

CALENDAR_SIZE :: 260
CALENDAR_ROW :: 34
CALENDAR_GUTTER :: SPACE*3

calendar_height :: proc(month:Calendar_View) -> f32 {
    weeks := (month.leading+month.days+6)/7
    return 74+f32(weeks)*CALENDAR_ROW
}

calendar_grid :: proc(c:^Canvas,b:Box,month:Calendar_View,move_month,choose_day:$A) {
    inner := inset(b,CALENDAR_GUTTER)
    header := box(inner.x,inner.y,inner.w,24)
    rtl := month.right_to_left != 0
    title := box(header.x+(rtl ? 59 : 0),header.y,header.w-59,header.h)
    value(c,title,"calendar-month",month.month,.Label,align=rtl ? .Right : .Left)
    previous := box(header.x+(rtl ? 27 : header.w-51),header.y,24,24)
    next := box(header.x+(rtl ? 0 : header.w-24),header.y,24,24)
    icon_button(c,previous,"Previous month",rtl ? "chevron.right" : "chevron.left",
        move_month,-1,.Accent_Text,month.navigation & 1 != 0)
    icon_button(c,next,"Next month",rtl ? "chevron.left" : "chevron.right",
        move_month,1,.Accent_Text,month.navigation & 2 != 0)

    weekdays := box(inner.x,header.y+32,inner.w,18)
    for col in 0..<7 {
        cell := columns(weekdays,rtl ? 6-col : col,7,0)
        value(c,cell,"calendar-weekday",(month.first_weekday+i32(col))%7,.Caption,.Muted,.Center)
    }
    days_y := weekdays.y+weekdays.h+3
    total := ((month.leading+month.days+6)/7)*7
    for n in 0..<total {
        day := n-month.leading+1
        row := box(inner.x,days_y+f32(n/7)*CALENDAR_ROW,inner.w,CALENDAR_ROW)
        col := int(n%7)
        slot := columns(row,rtl ? 6-col : col,7,0)
        cell := center(slot,min(slot.w,31),31)
        if day < 1 || day > month.days {
            adjacent := day < 1 ? month.previous_days+day : day-month.days
            value(c,cell,"calendar-day",adjacent,.Label,.Muted,.Center)
            continue
        }
        date := month.month*100+day
        selected := date == month.selected
        today := date == month.today
        radius :: RADIUS*3
        if selected || today { fill(c,cell,selected ? .Accent : .Soft,radius) }
        ink := selected ? Ink.On_Accent : today ? Ink.Accent_Text : Ink.Text
        value(c,cell,"calendar-day",day,.Label,ink,.Center)
        target(c,cell,"Calendar day",choose_day,date,.Grid_Cell,selected,radius=radius)
    }
}
