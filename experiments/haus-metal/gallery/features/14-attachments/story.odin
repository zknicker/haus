package feature_14_attachments
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
names := [?]cstring{"Files","Image","Uploading","Failed","Media strip"}
icons := [?]cstring{"doc.on.doc","photo","arrow.up.doc","exclamationmark.circle","rectangle.grid.1x2"}
files := [?]cstring{"Launch brief.pdf","Cove.png","Checklist.md"}
details := [?]cstring{"PDF · 1.2 MB","PNG · 160 KB","Markdown · 2 KB"}
symbols := [?]cstring{"doc.text","photo","checklist"}
remove := [?]cstring{"Remove brief","Remove image","Remove checklist"}

story :: proc() -> catalog.Example {
    return {"Attachments","paperclip","Open a file preview, copy a name or remove a file from the strip.",.Chat,draw}
}

draw :: proc(c:^ui.Canvas, r:catalog.Regions, s:catalog.State) {
    catalog.variants(c,r,s,names[:],icons[:])
    p := catalog.inspector(c,r,s,names[:],"Attachment",s.variant == 4 ? "Show all media" : nil)
    catalog.hint(c,p,"↩","Preview")
    catalog.hint(c,p,"Esc","Close preview",1)
    catalog.hint(c,p,"⌃↩","File menu",2)
    if s.variant == 4 {
        media_strip(c,r,s)
        return
    }
    b := ui.center(r.preview,min(r.preview.w-50,f32(418)),228)
    if s.variant >= 2 && s.trigger == 0 {
        failed := s.variant == 3
        ui.item(c,{b.x,b.y+44,b.w-112,54},"Launch brief.pdf",failed ? "Upload failed" : "Uploading…","doc",failed ? .Danger : .Accent)
        ui.button(c,A.Trigger,{b.x+b.w-108,b.y+56,108,ui.BUTTON_MD},failed ? "Retry" : "Finish",.Secondary)
        if !failed { ui.progress(c,{b.x,b.y+115,b.w,5},"Upload progress",s.amount) }
        return
    }
    if s.variant == 1 {
        if s.removed == 0 {
            image := ui.center(b,240,180)
            ui.photo(c,image,"cove-avatar-experiment",ui.RADIUS*1.5)
            ui.target(c,image,"Cove.png",A.Panel,2,radius=ui.RADIUS*1.5)
            ui.menu_item(c,"Preview",A.Panel,2)
            ui.menu_item(c,"Copy name",A.Copy,0)
            ui.menu_item(c,"Remove",A.Remove,1)
        } else { ui.empty(c,b,"photo","Image removed","Reset to restore it.") }
    } else {
        y := b.y+8
        for file,i in files {
            bit := i32(1)<<uint(i)
            if s.removed & bit != 0 { continue }
            row := ui.box(b.x,y,b.w-38,62)
            ui.attachment(c,row,file,details[i],symbols[i],A.Panel,i32(i)+1)
            ui.menu_item(c,"Preview",A.Panel,i32(i)+1)
            ui.menu_item(c,"Copy name",A.Copy,0)
            ui.menu_item(c,"Remove",A.Remove,bit)
            ui.icon_button(c,{b.x+b.w-34,y+14,34,34},remove[i],"xmark",A.Remove,bit,.Muted)
            y += 72
        }
        if s.removed == 7 { ui.empty(c,b,"paperclip","No attachments","Reset to restore the files.") }
    }
    if s.panel != 0 {
        i := s.panel-1
        d := catalog.dialog(c,r,files[i],440,360)
        ui.label(c,{d.x,d.y,d.w-46,32},files[i],.Subtitle)
        ui.icon_button(c,{d.x+d.w-32,d.y,32,32},"Close preview","xmark",A.Panel)
        if i==1 { ui.photo(c,ui.center(d,240,240,20),"cove-avatar-experiment",ui.RADIUS*0.75) }
        else {
            ui.empty(c,d,symbols[i],files[i],details[i])
            ui.label(c,{d.x,d.y+240,d.w,25},i==0 ? "Prepare the beta invitation for Friday." : "• Check contrast    • Test the menu",.Body,.Text,.Center)
        }
    }
}
