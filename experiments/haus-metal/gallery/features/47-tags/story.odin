package feature_47_tags
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Tags","Filters","Segments"}
icons := [?]cstring{"tag","line.3.horizontal.decrease","rectangle.split.3x1"}
tags := [?]cstring{"Design","Bug","Docs","Small"}
options := [?]cstring{"Open","In progress","Done"}
marks := [?]cstring{"circle","clock","checkmark.circle"}
subtitles := [?]cstring{"Review the icon set","Rework the sidebar","Ship the new menu"}

story :: proc() -> catalog.Example {
    return {"Tags & filters","tag","Add and remove filters independently, then clear the group.",.Controls,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Selection")
    catalog.hint(c,p,"Space","Toggle")
    b := ui.center(r.preview,398,s.variant == 1 ? 276 : 142)
    if s.variant == 2 {
        ui.segments(c,A.Select,{b.x,b.y,b.w,34},options[:],s.selection)
        ui.item(c,{b.x,b.y+66,b.w,62},options[s.selection],subtitles[s.selection],marks[s.selection],.Accent)
    } else {
        choices := s.variant == 0 ? tags[:] : options[:]
        for name,i in choices {
            bit := i32(1) << uint(i)
            on := catalog.flag(s,bit)
            a := ui.columns({b.x,b.y,b.w,34},i,len(choices),10)
            ui.chip(c,a,name,on ? .Accent : .Neutral,on ? "checkmark" : "plus")
            ui.target(c,a,name,A.Flag,bit,.Check,on)
        }
        if s.variant == 1 {
            y := b.y+54
            for title,i in subtitles {
                if s.flags != 0 && !catalog.flag(s,1 << uint(i)) { continue }
                ui.item(c,{b.x,y,b.w,50},title,options[i],marks[i],.Accent)
                y += 56
            }
        } else if s.flags == 0 {
            ui.label(c,{b.x,b.y+72,b.w,24},"No tags selected",.Detail,.Muted)
        }
        if s.flags != 0 {
            ui.button(c,A.Flag,{b.x,b.y+(s.variant == 1 ? 230 : 66),114,ui.BUTTON_MD},"Clear all",.Outline,value=s.flags)
        }
    }
}
