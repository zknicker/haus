#include <metal_stdlib>
using namespace metal;

struct Vertex {
    float4 position [[position]];
    float2 uv;
};

vertex Vertex surfaceVertex(uint id [[vertex_id]], constant float4 &box [[buffer(0)]]) {
    float2 uv = float2(id & 1, id >> 1);
    float2 xy = (box.xy + uv * box.zw) / float2(1080, 700);
    return {float4(xy * float2(2, -2) + float2(-1, 1), 0, 1), uv};
}

float3 spectrum(float phase) {
    return 0.56 + 0.44 * cos(phase + float3(2.4, 0.75, 0));
}

// A folded sheet of fine filaments. Antialias in screen space as the sheet turns edge-on.
float3 silk(float2 uv, float time, float seed) {
    float x = uv.x * 6 + seed * 0.45;
    float t = time * 0.54;
    float3 light = 0;
    float y = 0.57 + 0.115 * sin(x + t) + 0.09 * cos(1.63*x - t);
    float spread = 0.18 * sin(x*1.24 - t*0.72) + 0.05;
    for (int i = 0; i < 32; ++i) {
        float f = i/31.0;
        float d = uv.y - y - spread * (2*f-1) - 0.07 * sin(x*2 + t + 4*f);
        float width = max(fwidth(d), 0.002);
        float3 tint = spectrum(2*f + 1.5*cos(x*0.8+t) + seed*0.13);
        light += tint * (0.42 * exp(-abs(d)/width) + 0.024 * exp(-abs(d)*16));
    }
    return float3(0.036) + (1-exp(-light)) * smoothstep(0.0,0.25,1-uv.y);
}

fragment float4 material(Vertex v [[stage_in]], constant float4 &info [[buffer(0)]],
                         texture2d<float> glyph [[texture(0)]]) {
    float2 uv = v.uv;
    int kind = int(info.x);
    float seed = info.y, time = info.z;
    if (kind == 1) {
        constexpr sampler s(filter::linear, address::clamp_to_edge);
        return glyph.sample(s, uv);
    }
    if (kind == 2) return float4(silk(uv, time, seed), 1);
    if (kind == 3) {
        float2 p = uv*2-1;
        float z = sqrt(saturate(1-dot(p,p)));
        float gleam = dot(float3(p,z),normalize(float3(-0.4,-0.65,0.72)));
        float3 ink = spectrum(seed*1.73 + 2*z + p.y + 0.25*sin(time+seed));
        float3 col = ink*(0.35+0.6*z) + 0.65*pow(saturate(gleam),14.0) + 0.24*pow(1-z,3.0);
        return float4(col,1)*(1-smoothstep(0.94,1.0,length(p)));
    }
    if (kind == 4) return float4(mix(float3(0.19,0.45,0.85),float3(0.53,0.95,1),seed),1);
    if (info.w == 1) return float4(float3(0.086),1);
    float2 size = info.w == 2 ? float2(216,42) : float2(112,34);
    float2 q = abs((uv-0.5)*size) - size*0.5 + 10;
    float coverage = saturate(10.5-length(max(q,0.0)));
    return float4(float3(0.17),1)*coverage;
}
