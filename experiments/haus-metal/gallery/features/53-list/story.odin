package feature_53_list
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Table","Compact","Grid"}
icons := [?]cstring{"tablecells","list.bullet","square.grid.2x2"}
files := [?]cstring{"Agenda.md","Beta.pdf","Cove.png","Invite.txt","Notes.md","Plan.md"}
sizes := [?]cstring{"4 KB","1.2 MB","160 KB","1 KB","5 KB","3 KB"}

story :: proc() -> catalog.Example {
    return {"Data grid","tablecells","Sort rows, select a file and page through a small data set.",.Content,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Density")
    ui.label(c,{p.x,p.y,p.w,24},"Selected file",.Label)
    ui.label(c,{p.x,p.y+28,p.w,24},files[s.selection],.Detail,.Muted)
    b := ui.center(r.preview,min(f32(465),r.preview.w-42),319)
    ui.label(c,{b.x,b.y,150,32},"Documents",.Subtitle)
    sort := ui.box(b.x+b.w-110,b.y,110,ui.BUTTON_MD)
    ui.button(c,A.Trigger,sort,s.trigger==0 ? "Name  ↑" : "Name  ↓",.Outline,interactive=false)
    ui.target(c,sort,"Sort by name",A.Trigger)
    per := s.variant==1 ? 6 : 3
    for i in 0..<per {
        n := i+int(s.step)*per
        j := s.trigger==0 ? n : len(files)-1-n
        selected := s.selection==i32(j)
        if s.variant==2 {
            a := ui.columns({b.x,b.y+70,b.w,145},i,3,12)
            ui.fill(c,a,selected ? .Raised : .Base,ui.RADIUS*3)
            ui.symbol(c,ui.center(a,a.w,60,-20),"doc.text",.Muted,31)
            ui.label(c,ui.center(a,a.w-16,32,39),files[j],.Label,.Text,.Center)
            ui.target(c,a,files[j],A.Select,i32(j),.Row,selected,radius=ui.RADIUS*3)
        } else {
            h:f32 = s.variant==1 ? 35 : 66
            row := ui.box(b.x,b.y+50+f32(i)*h,b.w,h-3)
            ui.list_row(c,row,files[j],"doc",A.Select,i32(j),selected,130)
            ui.label(c,{row.x+row.w-115,row.y,104,row.h},sizes[j],.Detail,.Muted,.Right)
        }
        ui.menu_item(c,"Copy file name",A.Copy,0)
    }
    if per==3 {
        ui.label(c,{b.x,b.y+276,168,34},s.step==0 ? "Files 1–3 of 6" : "Files 4–6 of 6",.Detail,.Muted)
        ui.button(c,A.Step,{b.x+b.w-202,b.y+276,108,34},"Previous",.Ghost,disabled=s.step==0,value=-1)
        ui.button(c,A.Step,{b.x+b.w-86,b.y+276,86,34},"Next",.Ghost,disabled=s.step!=0,value=1)
    }
}
