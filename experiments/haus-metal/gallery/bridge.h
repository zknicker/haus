#include "../../../packages/haus-kit/Sources/Display/include/display.h"
typedef struct {
    int32_t month, days, previous_days, leading, first_weekday, today, selected, focused, navigation, right_to_left;
} GalleryCalendar;

typedef struct {
    int32_t page, light, paused, variant, palette, amount, toggle, trigger, size, speed, type_size;
    int32_t selection, flags, panel, notice, model, project, device, effort, reply, order, removed, step;
    int32_t typed, editor_height, attached, sent, matches, split;
    struct { int32_t rows[3], before[3], lifted; } sorting;
    uint64_t reactions;
    int32_t reaction_order[64];
    int32_t preview, copied, receipt_height, has_context;
    float anchor_x, anchor_y;
    struct { int32_t rgb; float hue, saturation, brightness; } color;
    struct { int32_t lanes[3], lifted, destination; } board;
    GalleryCalendar due_calendar;
    int32_t reduce_motion;
} GalleryState;
void gallery_event(GalleryState *, int32_t action, int32_t value);
int32_t gallery_index(Command *, int32_t capacity);
int32_t gallery_scene(const GalleryState *, float width, float height, const int32_t *rows, int32_t count, int32_t first,
                      Command *, int32_t capacity, float (*measure)(const char *, float));
