package feature_54_usage
import "kit:ui"
import "gallery:catalog"

series := [?]cstring{"Blippy","Tiny","Other"}
chart_colors := [3]ui.Ink{.Chart_1,.Chart_2,.Chart_5}

usage_chart :: proc(c:^ui.Canvas,b:ui.Box,points:[]Day,ticks:[5]i32,s:catalog.State) {
    ui.card(c,b)
    d := ui.inset(b,14)
    ui.label(c,{d.x,d.y,d.w-174,24},"Daily processed tokens",.Label)
    legend(c,{d.x+d.w-174,d.y,174,24})
    p := ui.box(d.x+43,d.y+36,d.w-44,d.h-61)
    scale := p.h/f32(ticks[len(ticks)-1])
    for tick in ticks {
        y := p.y+p.h-f32(tick)*scale
        ui.fill(c,{p.x,y,p.w,1},.Line)
        ui.numeric(c,{d.x,y-8,34,16},tick,"tokens",.Caption,.Muted,.Right)
    }

    inspected := int(s.preview)-1
    active_bar_top: f32
    for day,i in points {
        slot := ui.columns(p,i,len(points),0)
        if i == inspected { ui.fill(c,slot,.Raised) }
        bar_top := stack(c,slot,day.tokens,scale)
        if len(points)==7 || i % (len(points)/5) == 0 {
            ui.label(c,{slot.x+slot.w/2-24,p.y+p.h+6,48,18},
                day.date,.Caption,i == inspected ? .Text : .Muted,.Center)
        }
        ui.target(c,slot,day.summary,A.Peek,i32(i+1),.Grid_Cell,radius=0)
        if i == inspected {
            // The overlay is emitted after the plot so adjacent bars and their axes cannot cover it.
            active_bar_top = bar_top
        }
    }
    if inspected >= 0 && inspected < len(points) {
        slot := ui.columns(p,inspected,len(points),0)
        day_tooltip(c,p,slot,active_bar_top,points[inspected])
    }
}

legend :: proc(c:^ui.Canvas,b:ui.Box) {
    for name,i in series {
        cell := ui.columns(b,i,len(series),2)
        ui.fill(c,{cell.x,cell.y+8,8,8},chart_colors[i],4,.Round)
        ui.label(c,{cell.x+12,cell.y,cell.w-12,cell.h},name,.Caption,.Muted)
    }
}

stack :: proc(c:^ui.Canvas,slot:ui.Box,tokens:[3]i32,scale:f32) -> f32 {
    top := slot.y+slot.h
    width := slot.w*0.62
    x := slot.x+(slot.w-width)/2
    last := len(tokens)-1
    for last >= 0 && tokens[last] == 0 { last -= 1 }
    for amount,i in tokens {
        if amount == 0 { continue }
        height := f32(amount)*scale
        top -= height
        radius := i == last ? min(f32(4),width/2,height/2) : 0
        ui.fill(c,{x,top,width,height},chart_colors[i],radius,.Round)
        if radius > 0 { ui.fill(c,{x,top+height-radius,width,radius},chart_colors[i]) }
    }
    return top
}

day_tooltip :: proc(c:^ui.Canvas,p,slot:ui.Box,top:f32,day:Day) {
    rows: [3]ui.Chart_Row
    count := 0
    for i := len(series)-1; i >= 0; i -= 1 {
        if day.tokens[i] == 0 { continue }
        rows[count] = {series[i],chart_colors[i],day.tokens[i]}
        count += 1
    }
    w: f32 = 144
    h := 36+f32(count)*19
    x := slot.x+slot.w+9
    if x+w > p.x+p.w { x = slot.x-w-9 }
    y := clamp(top-20,p.y+4,p.y+p.h-h-4)
    ui.chart_tooltip(c,{x,y,w,h},day.date,rows[:count])
}
