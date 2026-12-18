package feature_14_attachments
import "kit:ui"
import "gallery:catalog"

media := [?]cstring{"Cove.png","Timeline.png","Launch brief.pdf","Agenda.pdf","Checklist.md","Decisions.md"}
media_icons := [?]cstring{"photo","photo","doc.text","doc","checklist","doc.plaintext"}
media_details := [?]cstring{"","","PDF · 1.2 MB","PDF · 96 KB","Markdown · 2 KB","Markdown · 7 KB"}

media_strip :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    gap :: ui.SPACE*2
    radius :: ui.RADIUS*1.5
    shown := r.preview.w >= ui.MEDIA_WIDTH*3+2*gap+24 ? 3 : 2
    stage := ui.center(r.preview,f32(shown)*(ui.MEDIA_WIDTH+gap)-gap,192)
    ui.label(c,{stage.x,stage.y,stage.w,24},"Files from Blippy",.Label)
    viewport := ui.box(stage.x,stage.y+38,stage.w,ui.MEDIA_HEIGHT)
    count := s.toggle != 0 ? len(media) : 2
    last := max(0,count-shown)
    first := clamp(int(s.order),0,last)
    for index in first..<min(count,first+shown) {
        tile := ui.columns(viewport,index-first,shown,gap)
        if index < 2 {
            ui.photo(c,tile,"cove-avatar-experiment",radius)
            ui.stroke(c,tile,.Outline,radius)
        } else {
            ui.card(c,tile,radius,.Raised)
            ui.symbol(c,{tile.x+12,tile.y+12,36,36},media_icons[index],.Muted,30)
            ui.label(c,{tile.x+12,tile.y+78,tile.w-24,22},media[index],.Detail)
            ui.label(c,{tile.x+12,tile.y+100,tile.w-24,20},media_details[index],.Caption,.Muted)
        }
        ui.target(c,tile,media[index],A.Panel,i32(index)+1,.Button,radius=radius)
    }
    ui.scroll_shadow(c,viewport,"Message attachments",first,last,32,.Workspace)
    if s.panel != 0 {
        index := s.panel-1
        d := catalog.dialog(c,r,media[index],440,330)
        ui.label(c,{d.x,d.y,d.w-46,32},media[index],.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close preview","xmark",A.Panel)
        if index < 2 { ui.photo(c,ui.center(d,200,200,20),"cove-avatar-experiment",ui.RADIUS*0.75) }
        else { ui.empty(c,d,media_icons[index],media[index],"Message attachment") }
    }
}
