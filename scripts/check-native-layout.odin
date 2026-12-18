// Emit assertions for Clang, whose C records Swift imports directly.
package main

import "core:fmt"
import "core:reflect"
import "kit:ui"
import "gallery:catalog"
import "nova:shell"
import "feature:sidebar"

main :: proc() {
    fmt.println(`
#include <stddef.h>
#include "apps/nova/Sources/Bridge/include/nova.h"
#include "experiments/haus-metal/gallery/bridge.h"
#define LAYOUT(T,S,A) _Static_assert(sizeof(T)==S && _Alignof(T)==A, #T " size/alignment")
#define FIELD(T,M,O,S,A) _Static_assert(offsetof(T,M)==O, #T "." #M " offset"); \
    LAYOUT(__typeof__(((T*)0)->M),S,A)
#define SCALAR(T,M,C) _Static_assert(__builtin_types_compatible_p(__typeof__(((T*)0)->M),C), #T "." #M " type")
`)
    check("Command", ui.Command)
    check("RectF", ui.Box)
    check("MessageRect", ui.Box)
    check("SidebarRow", sidebar.Row)
    check("Workspace", shell.Workspace)
    check("GalleryState", catalog.State)
    check("GalleryCalendar", ui.Calendar_View)
}

check :: proc(name: string, t: typeid) {
    info := type_info_of(t)
    fmt.printf("LAYOUT(%s,%d,%d);\n", name, info.size, info.align)
    fields(name, "", t, 0)
}

fields :: proc(root, prefix: string, t: typeid, base: uintptr) {
    for _, i in reflect.struct_field_names(t) {
        field := reflect.struct_field_at(t, i)
        offset := base + field.offset
        path := fmt.tprintf("%s%s", prefix, field.name)
        info := field.type
        if reflect.is_struct(info) {
            // Workspace flattens Nova's feature projections into one C record.
            if root != "Workspace" {
                member(root, path, offset, info.id)
            }
            fields(root, fmt.tprintf("%s.", path), info.id, offset)
        } else {
            member(root, root == "Workspace" ? workspace_name(path, field.name) : path, offset, info.id)
        }
    }
}

member :: proc(root, path: string, offset: uintptr, t: typeid) {
    info := type_info_of(t)
    fmt.printf("FIELD(%s,%s,%d,%d,%d);\n", root, path, offset, info.size, info.align)
    if reflect.is_struct(info) { return }
    scalar := reflect.type_info_core(info)
    element := path
    #partial switch a in scalar.variant {
    case ^reflect.Type_Info_Array:
        scalar = reflect.type_info_core(a.elem)
        element = fmt.tprintf("%s[0]", path)
    case ^reflect.Type_Info_Enumerated_Array:
        scalar = reflect.type_info_core(a.elem)
        element = fmt.tprintf("%s[0]", path)
    }
    name: string
    switch scalar.id {
    case i32: name = "int32_t"
    case u64: name = "uint64_t"
    case f32: name = "float"
    case cstring: name = "const char *"
    case: panic("Unsupported bridge scalar")
    }
    fmt.printf("SCALAR(%s,%s,%s);\n", root, element, name)
}

workspace_name :: proc(path, leaf: string) -> string {
    switch path {
    case "tabs.count": return "tabs"
    case "chat.notice": return "chat_notice"
    case "browser.loading": return "page_loading"
    case "browser.failed": return "page_failed"
    case "home.widths": return "picker_widths"
    case "section.count": return "section_rows"
    case "section.first": return "section_first"
    case "section.failed": return "section_failed"
    }
    return leaf
}
