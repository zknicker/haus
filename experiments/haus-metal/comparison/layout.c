#define CLAY_IMPLEMENTATION
#include "clay.h"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <time.h>

typedef Clay_BoundingBox Box;
extern void custom_layout(float, float, Box *);
#define F(x) CLAY_SIZING_FIXED(x)
#define G CLAY_SIZING_GROW()
#define VISIBLE .backgroundColor = {255,255,255,255}

static void clay_layout(float w, float h, Box *out) {
    int compact = h < 800;
    Clay_SetLayoutDimensions((Clay_Dimensions){w,h});
    Clay_BeginLayout();
    CLAY({.layout = {.sizing = {G,G}}}) {
        CLAY({.layout = {.sizing = {F(208),G}}, VISIBLE}) {}
        CLAY({.layout = {.sizing = {G,G}, .layoutDirection = CLAY_TOP_TO_BOTTOM}}) {
            CLAY({.layout = {.sizing = {G,F(50)}}, VISIBLE}) {}
            CLAY({.layout = {.sizing = {G,G}, .padding = {32,32,compact ? 48 : 86,24},
                .layoutDirection = CLAY_TOP_TO_BOTTOM, .childGap = compact ? 18 : 56}}) {
                CLAY({.layout = {.sizing = {G,G}, .childGap = 20}}) {
                    CLAY({.layout = {.sizing = {G,G}}, VISIBLE}) {}
                    CLAY({.layout = {.sizing = {F(256),G}}, VISIBLE}) {}
                }
                CLAY({.layout = {.sizing = {G,F(compact ? 106 : 134)}}, VISIBLE}) {}
            }
        }
    }
    Clay_RenderCommandArray cmds = Clay_EndLayout();
    if (cmds.length != 5) abort();
    for(int i=0;i<5;i++) out[i] = cmds.internalArray[i].boundingBox;
}

static double run(void (*layout)(float,float,Box*)) {
    Box boxes[5];
    volatile float sum = 0;
    uint64_t start = clock_gettime_nsec_np(CLOCK_UPTIME_RAW);
    for(int i=0;i<50000;i++) {
        layout(1080+i%460, 800+i%200, boxes);
        sum += boxes[i%5].width;
    }
    return (clock_gettime_nsec_np(CLOCK_UPTIME_RAW)-start)/50000.0;
}

int main(void) {
    uint32_t size = Clay_MinMemorySize();
    void *memory = malloc(size);
    Clay_Initialize(Clay_CreateArenaWithCapacityAndMemory(size,memory),
        (Clay_Dimensions){1200,820},(Clay_ErrorHandler){0});
    for(int i=0;i<4600;i++) {
        Box a[5], b[5];
        custom_layout(1080+i%460,700+i%300,a);
        clay_layout(1080+i%460,700+i%300,b);
        if(memcmp(a,b,sizeof(a))) return 1;
    }
    printf("Matched 4600 layouts, Clay default arena %u bytes\n",size);
    for(int i=0;i<5;i++) {
        printf("ns/layout   Odin %.2f   Clay %.2f\n",run(custom_layout),run(clay_layout));
    }
    free(memory);
}
