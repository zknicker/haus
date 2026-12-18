package feature_25_drive
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Folders","Grid","List"}
icons := [?]cstring{"folder","square.grid.2x2","list.bullet"}
trail := [?]cstring{"Drive","Haus","Product"}
files := [?]cstring{"Brief.md","Cove.png","Notes.txt"}
details := [?]cstring{"Markdown · 4 KB","PNG · 160 KB","Text · 2 KB"}
documents := [?]cstring{"Launch brief\n\nPrepare the first invitation for Friday.","","Review the sidebar before the beta."}

story :: proc() -> catalog.Example {
    return {"Drive","folder","Expand folders, navigate breadcrumbs and preview local files.",.Workspace,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"View")
    catalog.hint(c,p,s.variant==0 ? "← →" : "↩",s.variant==0 ? "Folder" : "Open file")
    catalog.hint(c,p,"Esc","Close preview",1)
    b := ui.center(r.preview,min(f32(468),r.preview.w-46),286)
    ui.trail(c,{b.x,b.y,250,34},trail[:],A.Order,s.order)
    if s.order > 0 {
        folder := i32(len(trail))-s.order
        ui.list_row(c,{b.x,b.y+54,b.w,42},trail[folder],"folder",A.Order,s.order-1,false)
        return
    }
    if s.variant==0 {
        tree(c,b,s)
    } else {
        collection(c,b,s)
    }
    if s.panel!=0 { preview_file(c,r,s.panel-1) }
}

collection :: proc(c:^ui.Canvas, b:ui.Box, s:catalog.State) {
    for name,i in files {
        is_image := i==1
        icon:cstring = is_image ? "photo" : "doc.text"
        if s.variant==1 {
            radius :: ui.RADIUS*3
            inset :: ui.SPACE*4
            area := ui.columns({b.x,b.y+56,b.w,168},i,3)
            ui.fill(c,area,.Secondary,radius)
            preview := ui.box(area.x+inset,area.y+inset,area.w-2*inset,112-inset)
            if is_image { ui.photo(c,preview,"cove-avatar-experiment",max(ui.RADIUS,radius-inset)) }
            else { ui.symbol(c,preview,icon,.Muted,32) }
            ui.label(c,{area.x+4,area.y+126,area.w-8,28},name,.Detail,.Text,.Center)
            ui.target(c,area,name,A.Panel,i32(i)+1,radius=radius)
        } else {
            row := ui.box(b.x,b.y+52+f32(i)*54,b.w,49)
            ui.item(c,row,name,details[i],icon,.Neutral,52)
            ui.target(c,row,name,A.Panel,i32(i)+1)
        }
        ui.menu_item(c,"Quick Look",A.Panel,i32(i)+1)
        ui.menu_item(c,"Copy name",A.Copy)
    }
}

preview_file :: proc(c:^ui.Canvas, r:catalog.Regions, index:i32) {
    d := catalog.dialog(c,r,files[index],408,336)
    ui.label(c,{d.x,d.y,d.w-50,30},files[index],.Subtitle)
    ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close file","xmark",A.Panel)
    if index==1 { ui.photo(c,ui.center(d,224,224,20),"cove-avatar-experiment",0) }
    else {
        ui.readable(c,{d.x,d.y+65,d.w,150},documents[index],A.Copy,0)
        ui.menu_item(c,"Copy contents",A.Copy)
    }
}
