package feature_75_spacing
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Spacing","Radii","Heights"}
icons := [?]cstring{"arrow.left.and.right","rectangle","arrow.up.and.down"}
steps := [?]cstring{"1×","2×","3×","4×"}
controls := [?]cstring{"Small button","Button","Avatar","Composer"}
heights := [?]f32{ui.BUTTON_SM,ui.BUTTON_MD,ui.AVATAR,ui.PROMPT_ROW}

story :: proc() -> catalog.Example {
    return {"Spacing & shape","square.on.square.dashed","Inspect Haus spacing, corner radii and control heights at their actual size.",.Foundations,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Scale","Show measurements")
    ui.label(c,{p.x,p.y,p.w,23},"Desktop theme",.Label)
    ui.label(c,{p.x,p.y+26,p.w,25},s.variant==0 ? "Spacing units" : s.variant==1 ? "Corner radii" : "Control heights",.Detail,.Muted)
    b := ui.center(r.preview,min(f32(408),r.preview.w-44),320)
    for i in 0..<4 {
        row := ui.box(b.x,b.y+f32(i)*82,b.w,67)
        n := f32(i+1)
        metric := s.variant==0 ? n*ui.SPACE : s.variant==1 ? n*ui.RADIUS : heights[i]
        ui.label(c,{row.x,row.y,115,67},s.variant==2 ? controls[i] : steps[i],.Label)
        a := ui.box(row.x+130,row.y+8,135,51)
        if s.variant==0 {
            ui.fill(c,{a.x,a.y,50,51},.Raised,ui.BUTTON_RADIUS)
            ui.fill(c,{a.x+50+metric,a.y,50,51},.Raised,ui.BUTTON_RADIUS)
            if s.toggle!=0 { ui.fill(c,{a.x+50,a.y+24,metric,2},.Accent) }
        } else if s.variant==1 { ui.fill(c,a,.Soft,metric); ui.stroke(c,a,.Accent_Text,metric) }
        else {
            switch i {
            case 2: ui.fill(c,ui.center(a,metric,metric),.Raised,ui.identity_radius(metric))
            case 3: ui.fill(c,ui.center(a,135,metric),.Raised,metric/2,.Round)
            case: ui.fill(c,ui.center(a,135,metric),.Raised,ui.BUTTON_RADIUS)
            }
        }
        if s.toggle!=0 { ui.value(c,{row.x+row.w-97,row.y,97,67},"points",i32(metric*1000),.Mono,.Muted) }
    }
}
