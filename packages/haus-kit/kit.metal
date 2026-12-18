#include <metal_stdlib>
using namespace metal;
struct Quad { float4 rect, params, color; };
struct Vertex { float4 position [[position]]; float2 uv; float4 params; float2 size; float4 color; };

#include "activity-motion.h"

vertex Vertex place(uint id [[vertex_id]], uint index [[instance_id]],
                    constant Quad *items [[buffer(0)]], constant float4 &frame [[buffer(1)]]) {
    float2 uv = float2(id & 1,id >> 1);
    Quad q = items[index];
    float2 pos = (q.rect.xy + uv*q.rect.zw)/frame.xy;
    return {float4(pos*float2(2,-2)+float2(-1,1),0,1),uv,q.params,q.rect.zw,q.color};
}

float3 tint(float u, int palette) {
    float3 a,b,c;
    switch (palette) {
        case 1: a=float3(.02,.20,.84); b=float3(.02,.98,.84); c=float3(.65,1,.77); break;
        case 2: a=float3(.10,.55,.25); b=float3(.75,1,.10); c=float3(1,.77,.15); break;
        case 3: a=float3(.81,.03,.22); b=float3(1,.4,.04); c=float3(1,.91,.54); break;
        case 4: a=float3(.44,.08,.87); b=float3(.97,.22,.62); c=float3(1,.71,.63); break;
        default: a=float3(.27,.09,.98); b=float3(.14,.61,1); c=float3(.27,1,.97);
    }
    return mix(mix(a,b,smoothstep(.0,.55,u)),c,smoothstep(.55,1.,u));
}

float4 globe(float2 p, int palette, int state, float t, float gain, float light) {
    float a = atan2(p.y,p.x);
    float r = length(p);
    if (state == 3) t *= .05;
    if (state == 1) r *= 1 + .055*sin(t*2.3);
    if (state == 2) r *= 1 + .06*sin(a*6+t*7)*sin(t*4);
    float radius = .64 + .04*gain;
    float d = r/radius;
    float z = sqrt(saturate(1-d*d));
    float3 n = normalize(float3(p/radius,z));
    float3 refl = reflect(float3(0,0,-1),n);
    float f = sin(3*n.x+t*.61+cos(5*n.y-t*.58)) + cos(3*n.y-t*.55+1.6*n.z);
    float k = .5+.5*sin(3*f+2*n.z+2*n.x);
    float3 hue = tint(k,palette);
    float3 spec = float3(.9,.97,1);
    float shine = pow(saturate(dot(n,normalize(float3(-.43,-.66,.7)))),46.);
    float rim = pow(1-z,2.);
    float3 col = hue*(.32+.55*gain)*(.48+.55*k)+spec*(.72*shine+.65*rim);
    float edge = smoothstep(.0,.015,1-d);
    if (state < 4) {
        // Fine caustics across a curved field, with separate rim and interior light.
        float v = n.y*.9 + .39*sin(n.x*3.3+n.z*2+t*.8) + .19*cos(t*.6+5*n.x-3*n.y);
        float arc = exp(-abs(v)*4);
        float filament = pow(.5+.5*cos(123*v+4*f),4.);
        col = col*.57 + tint(.5+.5*cos(3.2*f+t*.46),palette)*(.24+gain)*(.28+.72*arc);
        col += arc*(.26+.57*filament)*spec + .55*shine + pow(d,6.)*.24*hue;
        if (state == 1) col += .8*exp(-abs(d-.65-.2*sin(t*2.3))*30);
        if (state == 2) col += .42*exp(-abs(n.y-.13*sin(n.x*13+t*7))*20);
        if (state == 3) col = mix(col,float3(.51,.58,.7),.62)*.8;
    } else {
        float band = .5+.5*sin(6*refl.y + 3*refl.x + t + f);
        if (state==4) col = spec*(.12+rim+shine) + hue*(.24+.76*band)*gain;
        if (state==5) col = mix(float3(.03),spec,smoothstep(.42,.54,band))*.8 + .28*hue*gain;
        if (state==6) col = mix(spec,hue,.28+.23*f)*(.61+.33*z)+.4*shine;
        if (state==7) { col = hue*gain + .18; edge = 1-smoothstep(.55,1.3,d); }
    }
    float aura = .39 * exp(-max(d-1,0.)*6.) * (1-smoothstep(.83,1.,r))*gain;
    if(state==1) aura += .22*exp(-abs(d-1.18)*78.);
    float alpha = saturate(edge+aura);
    return float4(mix(tint(.44,palette),col,edge)*alpha,alpha);
}

// Signed distance in points. CSS superellipse(1.5) raises each axis to 2^1.5.
// Use the gradient length to keep outlines equally thin around the diagonal.
float edgeDistance(float2 uv, float2 size, float2 radii, float roundness) {
    radii = min(radii, size.x*.5f);
    radii *= min(1.f, size.y/max(.001f,radii.x+radii.y));
    float y = uv.y*size.y;
    bool top = y < (size.y+radii.x-radii.y)*.5f;
    float r = top ? radii.x : radii.y;
    float2 side = float2(abs(uv.x-.5f)*size.x-size.x*.5f,top ? -y : y-size.y) + r;
    float axis = max(side.x,side.y);
    if (min(side.x,side.y) <= 0 || r == 0) return axis-r;
    if (roundness >= 1) return length(side)-r;
    float n = mix(2.82842712f, 2.f, roundness);
    float2 q = side/axis;
    float2 p = pow(q,float2(n-1));
    float norm = pow(dot(q,p),1.f/n);
    return (axis*norm-r) * pow(norm,n-1) / length(p);
}

fragment float4 paint(Vertex v [[stage_in]], constant float4 &frame [[buffer(1)]],
                      constant float4 &shimmerBounds [[buffer(2)]],
                      texture2d<float> page [[texture(0)]], texture2d<float> previous [[texture(1)]],
                      texture2d<float> foreground [[texture(2)]], texture2d<float> shimmer [[texture(3)]]) {
    constexpr sampler s(filter::linear);
    int kind = int(v.params.x);
    if (kind == 8) return chatDots(v, frame.z);
    if (kind == 9) return textShimmer(v, frame.z, shimmer, shimmerBounds);
    if (kind == -8) {
        return v.uv.y < v.params.y ? foreground.sample(s,v.uv) * v.params.y : float4(0);
    }
    if (kind == -6 || kind == -7 || kind == -9) {
        float2 size = v.size-2.f;
        float2 uv = (v.uv*v.size-1.f)/size;
        float d = edgeDistance(uv,size,v.params.zw,v.params.y);
        float pixel = max(length(float2(dfdx(d),dfdy(d))),.001);
        if (kind == -6) return v.color*saturate(.5-d/pixel);
        // A faint moving catchlight traces the top bend while the capsule unfolds.
        float travel = v.params.y;
        float offset = uv.x - .09f - .8f*(1.f-travel);
        float bend = exp(-180.f*offset*offset);
        float gleam = .13f * bend * sinpi(travel) * (1.f-uv.y);
        float inset = kind == -9 ? .5f : .25f;
        float line = saturate(.5+(inset-abs(d+inset))/pixel);
        return v.color * (line*(1.f+gleam));
    }
    if (kind == -5) return foreground.sample(s,v.uv);
    if (kind == -4 || kind == -3) {
        float d = edgeDistance(v.uv,v.size,float2(v.params.w),v.params.y);
        float pixel = max(fwidth(d),.001);
        float a = saturate(.5-d/pixel);
        if (kind == -3) a = saturate(.5-(d+.5)/pixel)*saturate(.5+(d+2.)/pixel);
        return v.color*a;
    }
    if (kind == -2) {
        // The open texture supplies the revealed rows. Move the closed texture's siblings below them.
        bool expanded = v.uv.y * v.size.y < v.params.y;
        float2 pt = v.position.xy / float2(page.get_width(),page.get_height());
        if (!expanded && v.params.w > 0) pt.y -= v.params.y / frame.y;
        return expanded == (v.params.z == 1) ? page.sample(s,pt) : previous.sample(s,pt);
    }
    if (kind < 0) return page.sample(s,v.uv);
    float2 uv = v.uv, p = uv*2-1;
    int palette = int(v.params.y), state = int(v.params.z);
    float gain = v.params.w, t = frame.z;
    if (kind == 5) {
        float a = atan2(p.y,p.x) * 1.27323954;
        float angle = round(a) * 0.78539816;
        float2 dir = float2(cos(angle),sin(angle));
        float d = length(p-dir*clamp(dot(p,dir),.49,.84));
        float alpha = (.23+.77*fract((round(a)-floor(t*10.))/8.))*(1.-smoothstep(.07,.16,d));
        return float4(float3(1-frame.w)*alpha,alpha);
    }
    if (kind == 6) {
        float k = round(p.x*1.5);
        float a = .5+.5*sin(t*5.-k*1.4);
        float d = length(float2(3.*(p.x-k/1.5),p.y+.18*a));
        float alpha = (.36+.64*a)*(1.-smoothstep(.38,.53,d));
        return float4(float3(1-frame.w)*alpha,alpha);
    }
    if (kind == 7) {
        float dist = -edgeDistance(uv,v.size,float2(gain+3.),v.color.x);
        if (palette > 0 && dist < 2.5) {
            float ink = palette == 2 ? 1-frame.w : mix(.68, .30, frame.w);
            float edge = saturate(dist*2.) * saturate((2.5-dist)*2.);
            return float4(float3(ink),1)*edge;
        }
        float alpha = saturate((dist-3.)*2.)*(state == 1 ? .15 : palette > 0 ? 0. : .065);
        return float4(float3(1-frame.w)*alpha,alpha);
    }
    if (kind == 0) return globe(p,palette,state,t,gain,frame.w);
    if (kind == 2) {
        float a = 1-smoothstep(.93,1.,length(p));
        return float4(tint(uv.x*.67+uv.y*.33,palette)*a,a);
    }
    if (kind == 3) {
        float point = length(fract((uv-.5)*v.size/18.)-.5);
        float a = (1-smoothstep(.024,.06,point))*.21*(1-smoothstep(.56,1.2,length(p)));
        return float4(float3((1-frame.w)*a),a);
    }
    if (kind == 4) {
        float a = exp(-abs(uv.x-fract(t*.55))*9.)*.75;
        return float4(a);
    }
    float x = uv.x*8, y = p.y;
    float envelope = sin(uv.x*3.14159);
    float amplitude = gain*(state==3?.06:.76)*envelope;
    float3 sum = 0;
    for (int i=0;i<24;i++) {
        float f = float(i)/23.;
        float offset = sin(x*1.3+t*1.4+f*1.7)*cos(x*.71-t*.6+f*2);
        if (state==1) offset = sin(x*4+t*3+f*.4);
        if (state==2) offset = (2*f-1)*sin(x*2+t*2);
        float d = abs(y-offset*amplitude);
        sum += tint(f,palette)*(.36*exp(-d*v.size.y*.46)+.025*exp(-d*16.));
    }
    float a = saturate(max(max(sum.x,sum.y),sum.z))*smoothstep(0.,.18,envelope);
    return float4(saturate(sum)*a,a);
}
