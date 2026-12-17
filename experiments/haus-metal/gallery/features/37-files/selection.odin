package feature_37_files
import "kit:ui"
import "gallery:catalog"

folders := [?]cstring{"Product","Planning"}
summary := [?]cstring{"","1 selected","2 selected","3 selected"}
headings := [?]cstring{"","Move “Brief.md”","Move “Cove.png”","Move 2 items",
    "Move “Release notes.pdf”","Move 2 items","Move 2 items","Move 3 items"}

// The fixture has two folders. Membership in Planning is independent of the current checkboxes.
selection :: proc(c:^ui.Canvas,r:catalog.Regions,d:ui.Box,s:catalog.State) {
    ui.trail(c,{d.x,d.y,206,32},folders[:],A.Trigger,1-s.trigger)
    ui.separator(c,d,37)
    y := d.y+44
    if s.trigger==0 {
        ui.list_row(c,{d.x,y,d.w,36},"Planning","folder",A.Trigger,1,false,tone=.Accent)
        y += 38
    } else if s.selection==0 {
        ui.label(c,{d.x,y,d.w,36},"No files inside.",.Detail,.Muted)
    }
    count := 0
    for name,i in files {
        bit := i32(1)<<uint(i)
        if (s.selection & bit != 0) != (s.trigger==1) { continue }
        selected := catalog.flag(s,bit)
        ui.choice(c,{d.x+10,y,d.w-10,35},name,A.Flag,bit,selected)
        if selected {
            count += 1
            ui.menu_item(c,"Move to…",A.Panel,1+s.trigger)
        }
        y += 38
    }
    if count==0 { return }
    ui.separator(c,d,204)
    ui.label(c,{d.x,d.y+214,136,32},summary[count],.Detail,.Muted)
    ui.button(c,A.Panel,{d.x+d.w-144,d.y+214,98,32},"Move to…",.Ghost,value=1+s.trigger)
    ui.icon_button(c,{d.x+d.w-32,d.y+214,32,32},"Clear selection","xmark",A.Flag,s.flags)
    if s.panel!=0 { move_dialog(c,r,s) }
}

move_dialog :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    title := headings[s.flags]
    d := catalog.dialog(c,r,title,398,252)
    ui.label(c,{d.x,d.y,d.w-40,32},title,.Subtitle)
    ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close","xmark",A.Panel)
    ui.trail(c,{d.x,d.y+46,206,32},folders[:],A.Panel,2-s.panel)
    if s.panel==1 {
        ui.list_row(c,{d.x,d.y+86,d.w,38},"Planning","folder",A.Panel,2,false,tone=.Accent)
    } else {
        ui.label(c,{d.x,d.y+86,d.w,38},"No folders inside.",.Detail,.Muted)
    }
    ui.button(c,A.Panel,{d.x+d.w-216,d.y+d.h-34,90,34},"Cancel",.Secondary)
    ui.button(c,A.Select,{d.x+d.w-116,d.y+d.h-34,116,34},"Move here",
        disabled=s.panel==1+s.trigger,value=s.selection~s.flags)
}
