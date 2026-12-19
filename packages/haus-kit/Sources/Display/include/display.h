#pragma once
#include <stdint.h>
typedef struct { float x,y,w,h; } RectF;
typedef struct {
    RectF box;
    int32_t kind, ink, option, value;
    float radius;
    int32_t curve;
    const char *text;
    int32_t role, selected, control_key;
} Command;
int32_t kit_message_actions(int32_t mode, RectF viewport, RectF anchor, uint64_t selected,
                             int32_t link, int32_t writable, int32_t details, void *commands, int32_t capacity);
const char *kit_reaction(int32_t index);
