// 배경의 빛과 움직임을 계산할 그래픽 셰이더를 구성한다.

const COMMON = `
precision highp float;
uniform sampler2D painting;
uniform vec2 cropScale;
uniform vec2 cropStart;
uniform float time;
varying vec2 uv;

float band(float x, float start, float end, float feather) {
  return smoothstep(start, start + feather, x) * (1.0 - smoothstep(end - feather, end, x));
}

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float warm(vec3 c) { return smoothstep(0.045, 0.23, c.r - c.b); }

float oval(vec2 p, vec2 center, vec2 radii) {
  return 1.0 - smoothstep(0.38, 1.0, length((p - center) / radii));
}

float windAt(vec2 p, float speed) {
  return 0.76 * sin(time * speed - p.x * 11.0 + p.y * 2.4)
       + 0.24 * sin(time * speed * 1.91 - p.x * 24.0 + p.y * 5.0);
}

vec3 grainSafeWarp(vec2 p, vec2 shift, float strength) {
  return mix(texture2D(painting, p).rgb, texture2D(painting, p + shift).rgb, clamp(strength, 0.0, 1.0));
}
`;

// 선택한 풍경의 픽셀 색상을 계산하는 셰이더를 구성한다.
function fragment(effect) {
  return COMMON + `
void main() {
  vec2 p = cropStart + uv * cropScale;
  vec3 color = texture2D(painting, p).rgb;
  ${effect}
  gl_FragColor = vec4(color, 1.0);
}
`;
}

// 풍경마다 원본 그림의 좌표로 범위를 지정한다. 카메라의 잘림과 별개로 같은 영역만 움직인다.
export const SCENERY_FRAGMENTS = {
  MAPLE_HANOK: fragment(`
    float canopy = oval(p, vec2(.54,.235), vec2(.29,.235));
    canopy += .65 * oval(p, vec2(.708,.338), vec2(.128,.17));
    float beamEdge = smoothstep(.077,.134,p.y);
    float reach = 1.0 - smoothstep(.64,.805,p.x);
    float foliage = smoothstep(.105,.27,color.r-color.g) * smoothstep(.20,.39,luma(color));
    float gust = windAt(p, 1.03);
    color = grainSafeWarp(p, vec2(.012,.009) * gust * reach, canopy * beamEdge * (.36 + .64 * foliage));
    // 마루에 그려진 나뭇잎 그림자만 바람에 따라 밝기가 변한다. 기둥과 담장은 고정한다.
    float floor = band(p.y,.695,.975,.055) * band(p.x,.12,.87,.075);
    float shade = .35 + .65 * sin(p.x*31.0+p.y*11.0+time*.84) * sin(p.y*38.0-p.x*9.0);
    color *= 1.0 + floor * warm(color) * shade * gust * .10;
  `),
  TEA_FIELDS: fragment(`
    float foliage = smoothstep(-.035,.075,color.g-color.b) * (1.0-smoothstep(.56,.85,luma(color)));
    float crown = oval(p,vec2(.68,.10),vec2(.28,.18)) + .72*oval(p,vec2(.825,.242),vec2(.13,.117));
    float leafTips = (1.0-smoothstep(.865,.955,p.x)) * crown;
    float left = oval(p,vec2(.14,.94),vec2(.214,.21));
    float right = oval(p,vec2(.91,.865),vec2(.242,.24));
    float gust = windAt(p, 1.33);
    color = grainSafeWarp(p, vec2(.013,.006)*gust, leafTips * (.34+.66*foliage));
    color = mix(color, texture2D(painting,p+vec2(.012,-.004)*windAt(p,1.77)).rgb, clamp((left+right)*.78,0.0,1.0));
    // 골짜기의 안개는 산을 샘플링하지 않고 얇은 빛으로 합성한다.
    float valley = oval(p,vec2(.317,.515),vec2(.355,.112));
    float wisp = sin(p.x*19.0+p.y*55.0-time*.47) * sin(p.x*10.0-p.y*40.0-time*.25);
    color = mix(color,vec3(.91,.88,.80),valley * (.041 + .034*wisp));
    float dew = oval(p,vec2(.738,.906),vec2(.0053,.0060))
              + oval(p,vec2(.335,.919),vec2(.0040,.0045))
              + oval(p,vec2(.889,.796),vec2(.0032,.0040));
    color += vec3(.39,.40,.31) * dew * pow(max(0.0,sin(time*1.67+p.x*17.0)),8.0);
  `),
  LAVENDER_HILL: fragment(`
    float foreground = oval(p,vec2(.18,.913),vec2(.25,.265));
    float purple = smoothstep(.017,.117,.45*color.r+.55*color.b-color.g);
    float rows = band(p.y + .26*p.x,.65,.985,.055) * (1.0-smoothstep(.78,1.0,p.y));
    float ledge = smoothstep(.285,.373,p.x)*smoothstep(.758,.82,p.y);
    float flower = (foreground + rows * purple * .72) * (1.0-ledge);
    float front = pow(.5+.5*sin(time*.96-p.x*14.0-p.y*3.0),3.0);
    float tremble = sin(time*2.2-p.x*33.0);
    color = grainSafeWarp(p,vec2(-.017*front+.003*tremble,.004*front),flower);
  `),
  COAST: fragment(`
    // 먼 바다와 전경 바위 사이의 웅덩이를 각각 제한하고, 짙은 바위 픽셀은 제외한다.
    float horizon = smoothstep(.455,.466,p.y);
    float farSea = horizon * (1.0-smoothstep(.517,.543,p.y));
    float channel = oval(p,vec2(.25,.596),vec2(.32,.106))
                  + oval(p,vec2(.63,.592),vec2(.284,.075));
    float pools = oval(p,vec2(.208,.772),vec2(.217,.173));
    float coolWater = smoothstep(-.025,.043,min(color.g-color.r + .045,color.b-color.r + .028));
    float protectedRock = (1.0-smoothstep(.29,.49,p.x))*smoothstep(.64,.73,p.y);
    float water = min(1.0,farSea+channel+protectedRock*pools) * coolWater;
    water *= smoothstep(.21,.44,luma(color));
    float approach = (p.y-.456)*(.98-p.y*.46);
    float phase = approach*158.0 - time*1.95 + sin(p.x*18.0)*.85;
    float ripple = sin(phase)+.38*sin(phase*1.63+time*.47+p.x*15.0);
    color = grainSafeWarp(p,vec2(ripple*.004,ripple*.008),water);
    float group = .61+.39*sin(time*.57+p.x*9.0);
    float foam = pow(max(0.0,sin(phase+.46*sin(p.x*110.0))),13.0);
    float lace = .54+.46*sin(p.x*295.0+p.y*208.0+time*.71)*sin(p.x*91.0-p.y*397.0);
    float near = (channel+.68*protectedRock*pools)*(1.0-.73*farSea);
    color = mix(color,vec3(.97,.96,.86),min(.36,water*foam*lace*group*near*.60));
    float recede = pow(max(0.0,sin(phase-1.35)),5.0);
    color += vec3(.11,.071,.019)*recede*water*(channel+protectedRock*pools)*.85;
  `),
  BAMBOO_GROVE: fragment(`
    float middle = oval(p,vec2(.42,.20),vec2(.24,.43));
    float right = oval(p,vec2(.831,.18),vec2(.20,.50));
    float height = pow(1.0-smoothstep(.055,.61,p.y),1.55);
    float tops = (middle+right)*height;
    float grass = oval(p,vec2(.074,.87),vec2(.22,.19))+oval(p,vec2(.93,.87),vec2(.20,.213));
    vec2 bend = vec2(.022,.004)*tops*windAt(p,.71) + vec2(.015,-.004)*grass*windAt(p,2.14);
    color = grainSafeWarp(p,bend,smoothstep(.009,.12,color.g-color.b));
    float ground = oval(p,vec2(.406,.78),vec2(.15,.26)) * (1.0-smoothstep(.515,.56,p.x));
    float sunlight = sin(p.x*57.0-p.y*34.0 + .60*sin(time*.71));
    color += vec3(.092,.080,.035)*ground*sunlight*warm(color);
  `),
  HYDRANGEA_GREENHOUSE: fragment(`
    // 나무 프레임은 네 영역 밖으로 남기고, 빗줄기가 유리 뒤에만 지나가게 한다.
    float leftPane = band(p.x,.516,.646,.025) * band(p.y,.402,.701,.022);
    float middlePane = band(p.x,.672,.803,.020) * band(p.y,.246,.579,.020);
    float rightPane = band(p.x,.86,.923,.016) * band(p.y,.255,.492,.018);
    float openView = (1.0-smoothstep(.305,.36,p.x))*(1.0-smoothstep(.48,.57,p.y));
    float glass = (leftPane+middlePane+rightPane)*(1.0-band(p.y,.369,.408,.011));
    float slant = p.x-p.y*.135;
    float column = floor(slant*210.0);
    float slot = fract(slant*210.0);
    float fall = fract(p.y*8.8-time*(2.7+.75*sin(column*23.3))+fract(sin(column*96.3)*715.3));
    float rain = smoothstep(.035,.09,fall)*(1.0-smoothstep(.19,.32,fall)) * (1.0-smoothstep(.02,.21,abs(slot-.5)));
    color += vec3(.15,.19,.20) * rain * (glass*.85+openView*.58);
  `),
  AURORA_SNOWFIELD: fragment(`
    float sky = 1.0-smoothstep(.433,.484,p.y);
    float treetop = smoothstep(.912,.967,p.x) * smoothstep(.285,.332,p.y);
    float curtainArea = oval(p,vec2(.698,.197),vec2(.495,.344));
    float skyMask = sky * (1.0-treetop);
    vec2 drift = vec2(
      .061*sin(time*.54+p.y*8.0) + .022*sin(time*.99-p.x*7.0),
      .032*sin(time*.73-p.x*9.5) + .011*sin(time*1.19+p.x*16.0)
    );
    vec3 displaced = texture2D(painting,p+drift).rgb;
    // 원본의 옅은 오로라 붓질에 휘어지는 두 겹의 빛을 얹는다.
    float originalGlow = max(0.0,color.g-color.r-.024);
    float shiftedGlow = max(0.0,displaced.g-displaced.r-.022);
    float swell = .55 + .45*sin(time*.61-.85);
    float wave = .96+.62*sin(time*.69+p.x*10.5+p.y*11.0);

    float arc = .425-.285*p.x + .039*sin(p.x*12.0-time*.73) + .020*sin(p.x*22.0+time*.97);
    float edge = p.y-arc;
    float fold = .64+.36*sin(p.x*58.0+p.y*14.0-time*1.16);
    float paleEdge = exp(-abs(edge)*83.0)*(.65+.35*fold);
    float rays = band(edge,-.160,.009,.029)*exp(min(0.0,edge)*15.0)*fold;
    float ribbon = (.077*paleEdge+.113*rays) * band(p.x,.282,.965,.15) * (.42+.9*swell);

    float outerArc = arc + .079 + .022*sin(p.x*15.0+time*.71);
    float outerEdge = (p.y-outerArc);
    float secondRibbon = .082 * exp(-abs(outerEdge)*62.0)
                       * band(p.x,.457,.995,.128) * (.52+.43*sin(time*.73+p.x*11.0));
    color += skyMask * (
      vec3(.22,1.0,.73) * curtainArea * (shiftedGlow*wave-originalGlow*.81)
      + vec3(.26,1.0,.74) * ribbon
      + vec3(.39,.73,.96) * secondRibbon
    );

    // 하늘이 밝아질 때 눈의 밝기만 바꾼다. 벤치와 능선 모양은 고정한다.
    float snowSides = 1.0-band(p.x,.37,.76,.055);
    float snow = band(p.y,.703,.988,.068) * snowSides * (1.0-warm(color));
    float snowLight = (.19+.81*swell)*(.76+.24*sin(p.x*9.0-time*.51));
    color += vec3(-.022,.067,.052)*snow*snowLight;
  `),
  RED_DUNES: fragment(`
    // 해가 진 뒤 밤에 잠시 머물고, 다시 해가 올라오는 주기를 반복한다.
    const float sunsetSeconds = 20.0;
    const float nightSeconds = 8.0;
    const float sunriseSeconds = 10.0;
    float sunriseStart = sunsetSeconds + nightSeconds;
    float cycleLength = sunriseStart + sunriseSeconds;
    float cycle = mod(time, cycleLength);
    float lightTime = min(cycle, sunsetSeconds) * (1.0-smoothstep(sunriseStart, cycleLength, cycle));
    float dusk = smoothstep(0.0,11.5,lightTime);
    float evening = smoothstep(7.5,sunsetSeconds,lightTime);
    float ridge = .542 - smoothstep(.28,1.04,p.x)*.45;
    float sky = (1.0-smoothstep(ridge-.055,ridge+.035,p.y));
    sky *= 1.0-smoothstep(.05,.27,color.r-color.b)*smoothstep(.57,.82,p.x);
    float sunY = mix(.482,.558,dusk);
    vec2 ray = (p-vec2(.285,sunY))*vec2(1.5,1.0);
    float disk = (1.0-smoothstep(.013,.016,length(ray))) * (1.0-smoothstep(.53,.538,p.y));
    float glow = exp(-length(ray)*14.0) * (1.0-dusk)*sky;
    float starDensity = (1.0-smoothstep(.196,.25,p.y))*smoothstep(.44,.57,p.x);
    float star = starDensity*smoothstep(.53,.80,luma(color));
    color -= vec3(.24,.22,.18)*star*(1.0-evening);
    vec3 early = color + vec3(.20,.092,.015)*glow + disk*(1.0-dusk)*vec3(.42,.31,.09);
    vec3 twilight = color*mix(vec3(.79,.64,.68),vec3(.62,.69,.91),sky)+vec3(.042,.021,.041);
    vec3 night = color*mix(vec3(.49,.43,.57),vec3(.38,.49,.79),sky)+vec3(.025,.019,.066);
    float shadowEdge = .96-.53*dusk + .07*sin(p.x*12.0+p.y*7.0);
    float rockShadow = smoothstep(shadowEdge-.12,shadowEdge+.1,p.x) * (1.0-sky)*dusk;
    color = mix(mix(early,twilight,dusk),night,evening);
    color *= 1.0-rockShadow*.18;
    color += star*evening*vec3(.59,.55,.45);
  `),
  RAINY_ALLEY: fragment(`
    // 원래 그려진 창과 젖은 바닥의 반사를 같은 밝기 변화로 움직인다.
    float warmLight = warm(color)*smoothstep(.33,.57,luma(color));
    float trees = oval(p,vec2(.079,.879),vec2(.139,.158))+oval(p,vec2(.965,.856),vec2(.112,.188));
    color = grainSafeWarp(p,vec2(.011,.004)*windAt(p,1.41),trees*.88);
    float nearWindow = band(p.x,.88,1.02,.027)*band(p.y,.225,.438,.047);
    float nearLantern = oval(p,vec2(.807,.383),vec2(.04,.052));
    float firstWindow = oval(p,vec2(.449,.547),vec2(.016,.028));
    float secondWindow = oval(p,vec2(.356,.553),vec2(.021,.041));
    float thirdWindow = oval(p,vec2(.334,.575),vec2(.023,.033));
    float firstReflection = oval(p,vec2(.449,.678),vec2(.028,.041));
    float secondReflection = oval(p,vec2(.356,.658),vec2(.029,.065));
    float thirdReflection = oval(p,vec2(.332,.625),vec2(.018,.055));
    float a = smoothstep(-.19,.19,sin(time*.46+.63));
    float b = smoothstep(-.18,.18,sin(time*.29-1.10));
    float c = smoothstep(-.17,.17,sin(time*.43+2.23));
    float d = smoothstep(-.20,.20,sin(time*.31+.28));
    float strength = (a-.69)*(firstWindow+firstReflection) + (b-.69)*(secondWindow+secondReflection)
                   + (c-.69)*(thirdWindow+thirdReflection) + (d-.73)*(nearWindow+.84*nearLantern);
    color *= 1.0 + .93*strength*warmLight;
    vec2 puddle = (p - vec2(.350,.651))*vec2(1.0,3.0);
    float rippleTime = fract(time/4.7);
    float ring = 1.0-smoothstep(.001,.004,abs(length(puddle)-.045*rippleTime));
    color += vec3(.18,.17,.14)*ring*(1.0-rippleTime)*oval(p,vec2(.35,.651),vec2(.049,.035));
  `),
};
