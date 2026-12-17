#pragma once
#include <stdint.h>
typedef struct { float x,y,w,h; } RectF;
typedef struct {
    RectF box;
    int32_t kind, ink, option, value;
    float radius;
    const char *text;
    int32_t role, selected;
} Command;
