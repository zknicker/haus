package feature_54_usage
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
ranges := [?]int{30, 7, 90}
variants := [?]cstring{"Last 30 days", "Last 7 days", "Last 90 days"}
icons := [?]cstring{"calendar", "calendar", "calendar"}
kpi_titles := [?]cstring{"Processed", "Fresh input", "Output", "Cache hit rate"}
kpi_icons := [?]cstring{"chart.bar", "arrow.down.left", "arrow.up.right", "cylinder.split.1x2"}
axis_markers := [5]i32{0, 250_000, 500_000, 750_000, 1_000_000}

story :: proc() -> catalog.Example {
    return {"Usage & charts", "chart.bar.xaxis",
        "Switch reporting periods and inspect each Captain’s share of daily token usage.", .Content, draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,variants[:],icons[:])
    p := ui.inset(r.inspector,20)
    ui.label(c,{p.x,p.y,p.w,24},"Inspect daily usage",.Label)
    catalog.hint(c,{p.x,p.y+30,p.w,p.h},"← →","Move between days")
    catalog.hint(c,{p.x,p.y+30,p.w,p.h},"Esc","Hide day details",1)
    frame := ui.center(r.preview,min(f32(690),r.preview.w-16),386)
    ui.label(c,{frame.x,frame.y,frame.w-154,30},"Token usage",.Heading)
    segment(c,{frame.x+frame.w-134,frame.y,134,30},s.variant)
    points := ledger[len(ledger)-ranges[s.variant]:]
    totals := metrics(points)
    ui.kpi_group(c,{frame.x,frame.y+40,frame.w,76},totals[:])
    usage_chart(c,{frame.x,frame.y+128,frame.w,258},points,axis_markers,s)
}

segment :: proc(c:^ui.Canvas, b:ui.Box, active:i32) {
    names := [?]cstring{"7d","30d","90d"}
    labels := [?]cstring{"7 days","30 days","90 days"}
    values := [?]i32{1,0,2}
    padding :: ui.SPACE/2
    widths: [len(names)]f32
    total: f32 = 2*padding
    for name,i in names {
        widths[i] = c.measure(name,12*c.text_scale)+5*ui.SPACE
        total += widths[i]
    }
    track := ui.Box{b.x+b.w-total,b.y,total,b.h}
    inner := ui.inset(track,padding)
    ui.fill(c,track,.Raised,ui.BUTTON_RADIUS+padding)
    x := inner.x
    for name,i in names {
        cell := ui.Box{x,inner.y,widths[i],inner.h}
        x += widths[i]
        on := values[i] == active
        if on {
            ui.fill(c,cell,.Segment,ui.BUTTON_RADIUS)
        } else if i > 0 && values[i-1] != active {
            ui.fill(c,{cell.x,cell.y+cell.h/4,1,cell.h/2},.Outline,0.5)
        }
        ui.label(c,cell,name,.Caption,on ? .Text : .Muted,.Center)
        ui.target(c,cell,labels[i],A.Choose,values[i],.Segment,on,radius=ui.BUTTON_RADIUS)
    }
}

metrics :: proc(points:[]Day) -> [4]ui.KPI {
    processed, fresh, input, output: i32
    for day in points {
        processed += day.tokens[0]+day.tokens[1]+day.tokens[2]
        fresh += day.fresh
        input += day.input
        output += day.output
    }
    rate := input == 0 ? 0 : i32((i64(input-fresh)*1000+i64(input)/2)/i64(input))
    return {
        {kpi_titles[0],kpi_icons[0],processed,"tokens"},
        {kpi_titles[1],kpi_icons[1],fresh,"tokens"},
        {kpi_titles[2],kpi_icons[2],output,"tokens"},
        {kpi_titles[3],kpi_icons[3],rate,"token-rate"},
    }
}
