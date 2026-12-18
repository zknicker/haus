package feature_25_drive
import "kit:ui"
import "gallery:catalog"

// File keys are the preview IDs. The folder keys double as independent collapse flags.
RELEASE :: 4
ASSETS :: 8

tree :: proc(c:^ui.Canvas, b:ui.Box, s:catalog.State) {
    expanded := (RELEASE | ASSETS) &~ s.flags
    ui.icon_button(c,{b.x+b.w-32,b.y,32,32},expanded==0 ? "Expand all" : "Collapse all",
        expanded==0 ? "arrow.up.left.and.arrow.down.right" : "arrow.down.right.and.arrow.up.left",A.Flag,
        expanded==0 ? RELEASE|ASSETS : expanded)
    left := ui.box(b.x,b.y+52,218,34)
    folder(c,left,s,"Release",RELEASE)
    nested := !catalog.flag(s,ASSETS)
    ui.disclosure_body(c,{left.x,left.y+34,left.w,nested ? 136 : 102},A.Flag,RELEASE)
    if !catalog.flag(s,RELEASE) {
        child := ui.box(left.x+18,left.y+34,left.w-18,34)
        folder(c,child,s,"Assets",ASSETS)
        child.y += 34
        ui.disclosure_body(c,{left.x,child.y,left.w,34},A.Flag,ASSETS,68)
        if nested {
            leaf(c,{child.x+42,child.y,child.w-42,34},s,1)
            child.y += 34
        }
        documents_in_release := [?]int{0,2}
        for i in documents_in_release {
            leaf(c,{child.x+24,child.y,child.w-24,34},s,i)
            child.y += 34
        }
    }
    d := ui.box(b.x+232,b.y+52,b.w-232,220)
    ui.card(c,d,ink=.Surface)
    box := ui.inset(d,16)
    if s.selection==0 || s.selection==RELEASE || s.selection==ASSETS {
        name:cstring = s.selection==0 ? "Product" : s.selection==RELEASE ? "Release" : "Assets"
        ui.item(c,{box.x,box.y,box.w,52},name,
            s.selection==0 ? "1 folder" : s.selection==RELEASE ? "3 items" : "1 file","folder",.Accent)
        return
    }
    index := s.selection-1
    ui.label(c,{box.x,box.y,box.w,22},files[index],.Label)
    ui.label(c,{box.x,box.y+23,box.w,22},details[index],.Caption,.Muted)
    if index==1 { ui.photo(c,ui.center(box,126,126,28),"cove-avatar-experiment",ui.RADIUS*0.75) }
    else {
        ui.readable(c,{box.x,box.y+60,box.w,122},documents[index],A.Copy,0)
        ui.menu_item(c,"Copy contents",A.Copy)
    }
}

folder :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State,name:cstring,key:i32) {
    open := !catalog.flag(s,key)
    caret := ui.box(b.x,b.y,24,b.h)
    ui.symbol(c,caret,open ? "chevron.down" : "chevron.right",.Muted,11)
    ui.target(c,caret,name,A.Flag,key,.Disclosure,open,radius=ui.RADIUS*0.75)
    ui.list_row(c,{b.x+24,b.y,b.w-24,b.h},name,"folder",A.Select,key,s.selection==key,tone=.Accent)
}

leaf :: proc(c:^ui.Canvas,b:ui.Box,s:catalog.State,index:int) {
    key := i32(index+1)
    ui.list_row(c,b,files[index],index==1 ? "photo" : "doc.text",A.Select,key,s.selection==key)
    ui.menu_item(c,"Quick Look",A.Panel,key)
    ui.menu_item(c,"Copy name",A.Copy)
}
