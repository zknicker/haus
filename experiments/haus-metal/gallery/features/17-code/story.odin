package feature_17_code
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Snippet","Diff","Changes"}
icons := [?]cstring{"chevron.left.forwardslash.chevron.right","plus.forwardslash.minus","doc.on.doc"}
snippet :: "package ui\n\n" +
    "radius :: proc(height: f32) -> f32 {\n    return height / 2\n}\n\n" +
    "inset :: proc(b: Box, padding: f32) -> Box {\n" +
    "    return {\n        b.x + padding,\n        b.y + padding,\n" +
    "        b.w - 2 * padding,\n        b.h - 2 * padding,\n    }\n}\n\n" +
    "control_height :: 28"

story :: proc() -> catalog.Example {
    return {"Code & changes","chevron.left.forwardslash.chevron.right","Select and copy a snippet, review a diff or expand a changed file.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"View","Show file name")
    catalog.hint(c,p,"⌘C","Copy selection")
    b := ui.center(r.preview,min(r.preview.w-56,f32(460)),236)
    ui.fill(c,b,.Secondary,ui.RADIUS*1.5)
    d := ui.inset(b,16)
    if s.toggle != 0 { ui.label(c,{d.x,d.y,d.w-56,30},"ui/controls.odin",.Label) }
    if s.variant == 2 {
        ui.disclosure(c,{d.x,d.y+45,d.w,35},"1 file changed   +1   −1",A.Trigger,0,s.trigger != 0)
        if s.trigger == 0 { return }
    }
    y := d.y+(s.variant==2 ? 92 : 50)
    if s.variant != 0 {
        ui.fill(c,{d.x,y,d.w,22},.Danger_Wash,4)
        ui.fill(c,{d.x,y+22,d.w,23},.Success_Wash,4)
    }
    body:cstring = s.variant==0 ? snippet : "−  fill(c, box, .Accent, 9)\n+  fill(c, box, .Accent, BUTTON_RADIUS)"
    ui.readable(c,{d.x+6,y+3,d.w-12,d.y+d.h-y-4},body,A.Copy,i32(catalog.Copy.Snippet))
    ui.menu_item(c,"Copy code",A.Copy,i32(catalog.Copy.Snippet))
    ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Copy code",s.copied == 1 ? "checkmark" : "doc.on.doc",A.Copy,i32(catalog.Copy.Snippet))
}
