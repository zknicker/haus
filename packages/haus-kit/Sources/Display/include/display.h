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
