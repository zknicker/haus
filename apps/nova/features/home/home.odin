package home
import "kit:ui"

Picker :: enum i32 { Project, Machine, Model, Effort, Repo, Branch }
View :: struct {
    empty, enabled, sending, notice, effort, branch: i32,
}

draw :: proc(c:^ui.Canvas, area:ui.Box, s:View, $Action:typeid) {
    width := min(f32(600), area.w-48)
    b := ui.center(area,width,94,-24)
    active := s.sending == 0
    pick(c,Action.Pick,{b.x+10,b.y-40,min(width,176),34},.Project,active)
    ui.fill(c,b,.Surface,20)
    ui.stroke(c,b,.Line,20)
    text := ui.box(b.x+18,b.y+16,b.w-78,61)
    if s.empty != 0 {
        ui.label(c,{text.x,text.y-1,text.w,21},"Start a Task",.Body,.Muted)
    }
    ui.target(c,text,"Start a Task",Action.Prompt)
    send := ui.box(b.x+b.w-49,b.y+b.h-49,36,36)
    ui.fill(c,send,s.enabled != 0 ? .Accent : .Raised,18)
    ui.symbol(c,send,active ? "arrow.up" : "ellipsis",s.enabled != 0 ? .On_Accent : .Muted,16)
    if s.enabled != 0 { ui.target(c,send,"Send",Action.Start) }

    x, y := b.x+10, b.y+b.h+6
    effort := s.effort != 0
    compact := width < 536
    row := width-20
    room := row - (compact ? 0 : 113) - (effort ? 108 : 0)
    machine := min(f32(164),room*0.46)
    model := min(f32(190),room-machine)
    pick(c,Action.Pick,{x,y,machine,34},.Machine,active)
    pick(c,Action.Pick,{x+machine,y,model,34},.Model,active)
    x += machine+model
    if effort {
        pick(c,Action.Pick,{x,y,108,34},.Effort,active)
        x += 108
    }
    if compact || s.branch != 0 {
        x = b.x+10
        y += 36
    }
    rw := s.branch != 0 ? row/2 : min(f32(190),b.x+width-x)
    pick(c,Action.Pick,{x,y,rw,34},.Repo,active)
    if s.branch != 0 { pick(c,Action.Pick,{x+rw,y,rw,34},.Branch,active && s.branch == 2) }
    if s.notice != 0 {
        ui.value(c,{b.x+16,y+36,b.w-32,28},"notice",0,.Caption,s.notice == 1 ? .Muted : .Danger)
    }
}

pick :: proc(c:^ui.Canvas, action:$A, box:ui.Box, kind:Picker, enabled:bool) {
    icons := [?]cstring{"number","laptopcomputer","cpu","gauge.medium","chevron.left.forwardslash.chevron.right","arrow.triangle.branch"}
    ui.symbol(c,{box.x+6,box.y,18,box.h},icons[kind],.Muted,13)
    ui.value(c,{box.x+29,box.y,box.w-49,box.h},"choice",i32(kind),.Label,enabled && kind == .Project ? .Text : .Muted)
    ui.symbol(c,{box.x+box.w-18,box.y,12,box.h},"chevron.down",.Muted,9)
    if enabled { ui.target(c,box,"Choose",action,i32(kind)) }
}
