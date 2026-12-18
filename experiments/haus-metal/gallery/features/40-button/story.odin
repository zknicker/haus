package button
import "kit:ui"
import "gallery:catalog"

A :: catalog.Action
styles := [?]cstring{"Primary","Secondary","Outline","Danger","Ghost","Soft danger","Tertiary","Split","Copy"}
tones := [?]ui.Button{.Primary,.Secondary,.Outline,.Danger,.Ghost,.Danger_Soft,.Tertiary,.Primary}
actions := [?]cstring{"Continue","Save draft","Preview","Remove","More","Archive","Later","Save"}
receipts := [?]cstring{"Done","Saved","Opened","Removed","Less","Undo","Set","Saved"}
SPLIT :: 7
COPY :: 8

story :: proc() -> catalog.Example {
    return {"Buttons","cursorarrow.click","Actions with immediate feedback, disabled states and clear hierarchy.",.Controls,draw}
}
draw :: proc(c:^ui.Canvas,r:catalog.Regions,s:catalog.State) {
    i := s.variant
    if i == COPY {
        h := button_box(c,r.preview,"Copy",s.size).h
        link := cstring("https://haus.chat")
        width := c.measure(link,14*c.text_scale)+2
        row := ui.center(r.preview,width+ui.SPACE*2+h,h)
        ui.label(c,{row.x,row.y,width,h},link,.Body,.Text,.Center)
        ui.copy_button(c,{row.x+row.w-h,row.y,h,h},A.Copy,i32(catalog.Copy.Link),s.toggle != 0)
    } else if i == SPLIT {
        // The label keeps its identity through a press. The receipt is a status below it, cleared by any mode choice.
        share := s.selection == 1
        split(c,r.preview,share ? "Save and share" : "Save",s.size,s.toggle == 0,s.selection)
        if s.trigger != 0 {
            ui.label(c,ui.center(r.preview,240,24,40),share ? "Shared" : "Saved",.Detail,.Muted,.Center)
        }
    } else {
        name := s.trigger == 0 ? actions[i] : receipts[i]
        b := button_box(c,r.preview,name,s.size)
        ui.button(c,A.Trigger,b,name,tones[i],s.toggle == 0)
    }
    catalog.options(c,r,s,"Enabled",styles[:])
    for _,j in styles {
        tile := catalog.variant(c,r,s,styles[:],j)
        if j == COPY {
            ui.symbol(c,ui.center(tile,22,22),"square.on.square",.Muted,16)
            continue
        }
        if j == SPLIT {
            split_sample(c,tile)
            continue
        }
        sample := button_box(c,tile,actions[j],1)
        ui.button(c,A.Trigger,sample,actions[j],tones[j],interactive=false)
    }
}

// The primary button does the task. The chevron is its own target and anchors a menu of other ways to do it.
split :: proc(c:^ui.Canvas, region:ui.Box, title:cstring, size:i32, disabled:bool, selection:i32) {
    main := button_box(c,region,title,size)
    gap := f32(2)
    left := ui.center(region,main.w+gap+main.h,main.h).x
    ui.button(c,A.Trigger,{left,main.y,main.w,main.h},title,.Primary,disabled)
    chevron := ui.box(left+main.w+gap,main.y,main.h,main.h)
    ui.icon_button(c,chevron,"More save options","chevron.down",A.Menu,1,enabled=!disabled,role=.Popup,style=.Primary)
    if disabled { return }
    ui.menu_item(c,"Save",A.Save_Mode,0,selection == 0)
    ui.menu_item(c,"Save and share",A.Save_Mode,1,selection == 1)
    ui.menu_item(c,"Save as template",A.Save_Mode,2,enabled=false)
}

// A narrow variant tile shows the shape only: a primary icon beside its chevron.
split_sample :: proc(c:^ui.Canvas, tile:ui.Box) {
    b := ui.center(tile,min(tile.w,56),ui.BUTTON_MD)
    radius := min(b.h/2,f32(ui.BUTTON_RADIUS))
    main := ui.box(b.x,b.y,b.w-b.h-2,b.h)
    chevron := ui.box(b.x+b.w-b.h,b.y,b.h,b.h)
    ui.fill(c,main,.Accent,radius)
    ui.symbol(c,main,"square.and.arrow.down",.On_Accent,14)
    ui.fill(c,chevron,.Accent,radius)
    ui.symbol(c,chevron,"chevron.down",.On_Accent,16)
}

button_box :: proc(c:^ui.Canvas, region:ui.Box, title:cstring, size:i32) -> ui.Box {
    heights := [?]f32{ui.BUTTON_SM,ui.BUTTON_MD,ui.SPACE*10}
    padding := [?]f32{ui.SPACE*2.25,ui.SPACE*2.75,ui.SPACE*4}
    width := min(region.w, c.measure(title,13*c.text_scale)+2*padding[size])
    return ui.center(region,width,heights[size])
}
