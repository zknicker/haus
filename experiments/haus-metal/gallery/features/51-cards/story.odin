package feature_51_cards
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Project","Media","Item group","Task"}
icons := [?]cstring{"number","photo","rectangle.split.3x1","checklist"}
files := [?]cstring{"Beta brief","Release notes","Issue list"}
sizes := [?]cstring{"PDF · 1.2 MB","Markdown · 4 KB","CSV · 16 KB"}
symbols := [?]cstring{"doc","doc.text","tablecells"}
actions := [?]cstring{"Beta brief actions","Release notes actions","Issue list actions"}
excerpts := [?]cstring{"Invite the first ten teams.\nGather feedback on Friday.",
    "The new sidebar keeps pinned chats at the top.", "HAU-128, Review the sidebar\nHAU-133, Check keyboard focus"}
titles := [?]cstring{"Product design","Cove.png","","Review the sidebar"}
detail := [?]cstring{"A workspace for the Haus beta.","Image · 160 KB","","HAU-128 · Updated just now"}

story :: proc() -> catalog.Example {
    return {"Cards","rectangle.stack","Explore actionable cards, file previews and compact summary rows.",.Content,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Card type","Show details")
    catalog.hint(c,p,"↩","Activate")
    catalog.hint(c,p,"⌃↩","Options",1)
    b := ui.center(r.preview,min(f32(388),r.preview.w-56),s.variant==1 ? 306 : 218)
    ui.card(c,b)
    d := ui.inset(b,20)
    if s.variant==2 {
        ui.label(c,{b.x,b.y-34,b.w,26},"Documents",.Label)
        for title,i in files {
            y := b.y+9+f32(i)*67
            a := ui.box(d.x,y,d.w,65)
            if i!=0 { ui.separator(c,a,0) }
            row := ui.box(a.x,a.y,a.w-42,a.h)
            ui.item(c,row,title,s.toggle==1 ? sizes[i] : "Document",symbols[i],.Neutral,34)
            if s.selection == i32(i) { ui.symbol(c,{row.x+row.w-29,y,29,65},"checkmark",.Text,13) }
            ui.target(c,row,title,A.Select,i32(i),.Row,s.selection==i32(i))
            file_actions(c,i)
            ui.menu_item(c,"Copy name",A.Copy)
            ui.icon_button(c,{a.x+a.w-34,y+15,34,34},actions[i],"ellipsis",A.Menu,i32(i+1),.Muted,role=.Popup)
            file_actions(c,i)
        }
        if s.panel!=0 { file_preview(c,r,s.panel-1) }
        return
    }
    y := d.y
    if s.variant==1 {
        inset :: ui.SPACE*2
        radius :: ui.RADIUS*3-inset
        image := ui.box(b.x+inset,b.y+inset,b.w-2*inset,164)
        ui.photo(c,image,"cove-avatar-experiment",radius)
        ui.target(c,image,"Cove.png",A.Panel,1,radius=radius,key=-1)
        ui.menu_item(c,"Preview",A.Panel,1)
        ui.menu_item(c,"Copy name",A.Copy)
        y += 164
    } else {
        ui.photo(c,{d.x,y,37,37},"blippy",ui.identity_radius(37))
        ui.label(c,{d.x+48,y,d.w-90,37},"Blippy",.Label)
        ui.icon_button(c,{d.x+d.w-35,y,35,35},"Card menu","ellipsis",A.Menu,2,.Muted,role=.Popup)
        ui.menu_item(c,catalog.flag(s,1) ? "Unpin" : "Pin",A.Flag,1)
        if catalog.flag(s,1) { ui.symbol(c,{d.x+d.w-74,y,31,35},"pin.fill",.Muted,13) }
        y += 59
    }
    ui.label(c,{d.x,y,d.w,27},titles[s.variant],.Subtitle)
    if s.toggle!=0 { ui.label(c,{d.x,y+29,d.w,24},detail[s.variant],.Detail,.Muted) }
    if s.variant==1 {
        ui.button(c,A.Panel,{d.x,d.y+d.h-30,106,ui.BUTTON_MD},"Preview",.Secondary,value=1)
    } else {
        ui.target(c,{d.x,y,d.w,54},titles[s.variant],A.Panel,1)
        ui.menu_item(c,"View details",A.Panel,1)
        ui.menu_item(c,catalog.flag(s,1) ? "Unpin" : "Pin",A.Flag,1)
        ui.menu_item(c,"Copy name",A.Copy)
        ui.button(c,A.Trigger,{d.x,d.y+d.h-30,130,ui.BUTTON_MD},s.trigger==1 ? "Following" : "Follow",s.trigger==1 ? .Secondary : .Primary)
        if s.variant==3 { ui.chip(c,{d.x+d.w-102,d.y+d.h-29,102,24},"In review",.Warning) }
    }
    if s.panel!=0 && s.variant==1 {
        sheet := catalog.dialog(c,r,"Cove.png",442,414)
        ui.photo(c,ui.center(sheet,316,316,16),"cove-avatar-experiment",ui.RADIUS*0.75)
        ui.icon_button(c,{sheet.x+sheet.w-32,sheet.y,32,32},"Close","xmark",A.Panel)
    } else if s.panel!=0 {
        sheet := catalog.dialog(c,r,titles[s.variant],428,194)
        ui.label(c,{sheet.x,sheet.y,sheet.w-42,32},titles[s.variant],.Subtitle)
        ui.icon_button(c,{sheet.x+sheet.w-32,sheet.y,32,32},"Close","xmark",A.Panel)
        ui.label(c,{sheet.x,sheet.y+46,sheet.w,24},detail[s.variant],.Detail,.Muted)
        ui.item(c,{sheet.x,sheet.y+90,sheet.w,52},"Blippy",s.variant==0 ? "Project lead" : "Assignee","person",.Accent)
    }
}

file_actions :: proc(c:^ui.Canvas,i:int) {
    ui.menu_item(c,"Preview",A.Panel,i32(i+1))
    ui.menu_item(c,"Select file",A.Select,i32(i))
}

file_preview :: proc(c:^ui.Canvas,r:catalog.Regions,index:i32) {
    sheet := catalog.dialog(c,r,files[index],412,230)
    ui.label(c,{sheet.x,sheet.y,sheet.w-42,32},files[index],.Subtitle)
    ui.icon_button(c,{sheet.x+sheet.w-32,sheet.y,32,32},"Close","xmark",A.Panel)
    ui.label(c,{sheet.x,sheet.y+36,sheet.w,24},sizes[index],.Detail,.Muted)
    ui.readable(c,{sheet.x,sheet.y+84,sheet.w,88},excerpts[index],A.Copy,0)
    ui.menu_item(c,"Copy contents",A.Copy)
}
