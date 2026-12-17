package ui

KPI :: struct {
    title, icon: cstring,
    amount: i32,
    format: cstring,
}

Chart_Row :: struct {
    title: cstring,
    color: Ink,
    tokens: i32,
}

kpi_group :: proc(c:^Canvas, b:Box, metrics:[]KPI) {
    card(c,b,RADIUS*2)
    for metric,i in metrics {
        cell := columns(b,i,len(metrics),0)
        if i > 0 { fill(c,{cell.x,cell.y+14,1,cell.h-28},.Line) }
        body := inset(cell,SPACE*3)
        header := box(body.x,body.y,body.w,22)
        if c.measure(metric.title,13*c.text_scale)+22 <= header.w {
            symbol(c,{header.x,header.y,15,header.h},metric.icon,.Muted,14)
            header.x += 22
            header.w -= 22
        }
        label(c,header,metric.title,.Detail,.Muted)
        numeric(c,{body.x,body.y+27,body.w,29},metric.amount,metric.format,.Title)
    }
}

chart_tooltip :: proc(c:^Canvas,b:Box,date:cstring, rows:[]Chart_Row) {
    card(c,b,RADIUS,.Overlay)
    d := inset(b,SPACE*3)
    label(c,{d.x,d.y,d.w,15},date,.Caption,.Muted)
    y := d.y+18
    for row in rows {
        fill(c,{d.x,y+2,SPACE,11},row.color,SPACE/2)
        label(c,{d.x+12,y,d.w-64,15},row.title,.Caption,.Muted)
        numeric(c,{d.x+d.w-56,y,56,15},row.tokens,"tokens",.Badge,align=.Right)
        y += 19
    }
}

numeric :: proc(c:^Canvas,b:Box,amount:i32,format:cstring,style:Style,ink:Ink=.Text,align:Align=.Left) {
    push(c,{box=b,kind=.Value,ink=ink,option=i32(style),value=amount,text=format,selected=i32(align)})
}

