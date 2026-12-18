package home
import "kit:ui"

Picker :: enum i32 { Project, Machine, Model, Effort, Repo, Branch }
View :: struct {
    enabled, sending, notice, models_available, branch, projects_available, machines_available: i32,
    widths: [Picker]f32,
}

draw :: proc(c:^ui.Canvas, area:ui.Box, s:View, $Action:typeid) {
    width := min(f32(600), area.w-48)
    b := ui.center(area,width,94,-24)
    active := s.sending == 0
    left := b.x+14-ui.INLINE_EDGE
    project := ui.box(left,b.y-ui.INLINE_HEIGHT-8,min(width-10,ui.inline_width(s.widths[.Project])),ui.INLINE_HEIGHT)
    project_enabled := active && s.projects_available != 0
    ui.inline_picker(c,project,"Choose","number",Action.Pick,i32(Picker.Project),enabled=project_enabled)
    ui.prompt(c,b,"Start a Task",Action.Prompt,Action.Start,0,!active ? .Sending : s.enabled != 0 ? .Ready : .Empty)

    icons := [Picker]cstring{.Project="number",.Machine="laptopcomputer",.Model="cpu",.Effort="gauge.medium",
        .Repo="chevron.left.forwardslash.chevron.right",.Branch="arrow.triangle.branch"}
    x, y := left, b.y+b.h+7
    choices := [?]Picker{.Machine,.Model,.Repo,.Branch}
    for kind in choices {
        if kind==.Branch && s.branch==0 { continue }
        w := min(f32(190),ui.inline_width(s.widths[kind]),b.x+b.w-left)
        if x+w > b.x+b.w { x,y = left,y+ui.INLINE_HEIGHT+ui.INLINE_GAP }
        enabled := active && (kind != .Model || s.models_available != 0) &&
            (kind != .Machine || s.machines_available != 0) && (kind != .Branch || s.branch == 2)
        ui.inline_picker(c,{x,y,w,ui.INLINE_HEIGHT},"Choose",icons[kind],Action.Pick,i32(kind),
            enabled=enabled,model=kind==.Model)
        x += w+ui.INLINE_GAP
    }
    if s.notice != 0 {
        ui.value(c,{b.x+16,y+32,b.w-32,28},"notice",0,.Caption,s.notice == 1 ? .Muted : .Danger)
    }
}
