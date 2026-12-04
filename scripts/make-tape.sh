#!/usr/bin/env bash
# make-tape.sh: renders the Seven Days VHS tape (FR-TAPE-001) from nothing but ffmpeg's built-in generators.
#
# Outputs (apps/web/public/tape/):
#   tape-720x1280.mp4   H.264 High, yuv420p, 25 fps, 15 s, AAC mono, +faststart, two-pass to stay <= 2.5 MB
#   tape-720x1280.webm  VP9 + Opus, two-pass, <= 2.5 MB
#   tape-poster.jpg     the poster frame (CRT snow)
#   tape-loop-3s.mp4    silent 3 s static loop bundled with the offline shell (§17.2.2 "offline")
#
# Originality: every pixel and every sample is synthesised here, from the lavfi sources `color`, `anoisesrc`
# and `aevalsrc` shaped by filters (`noise`, `geq`, `blend`, ...). No footage, stills, fonts or sound files are
# read (the cassette still is drawn by this script into a temp dir), and nothing references
# The Ring/Ringu. The cassette is a generic flat VHS shell with a hand-written label: two scribbled "handwriting"
# strokes and a small heart doodle, deliberately with no letters or words. The video carries NO text (captions,
# the tape counter, "DAY n OF 7" and the OSD are DOM overlays per FR-TAPE-003), so it is caption-free.
#
# Timeline (15 s):
#   0.0-0.7   fade up from black into CRT snow
#   0.7-2.4   full snow; the tracking band starts its first sweep
#   2.4-3.8   a labelled cassette surfaces through the snow (static density 1 -> 0.5)
#   3.8-8.3   the cassette holds behind the grain; one soft tracking tear at 4.2 s and one at 8.8 s
#   8.3-9.6   the snow swallows the cassette again
#   9.8-12.8  the static thins to 7% and a warm lantern glow (#FFB347 halo, #FFD27A core) rises in the
#             centre-lower third, with a gentle 1.3/2.9 Hz flicker of a few percent
#   14.2-15.0 fade to black so the muted preview loops seamlessly (frame 0 is black too)
#
# Look: the picture is built at 360x640 (VHS-like resolution) and scaled up; the snow is 120x320 random grain
# changing at 12.5 fps (the in-app NoiseCanvas runs at 12-15 fps), drawn from a cycled pool of 8 frames so the
# encoders can afford it; a tracking band 12% of the height sweeps once per 5 s with horizontal displacement,
# a +14 luma lift and sparse bright dashes; head-switching noise in the bottom 4%; per-line jitter; chroma bleed
# (chromashift); 3 px scanlines at ~12%; a vignette.
#
# Flash safety (WCAG 2.3.1, FR-TAPE-006, §17.6): nothing in the picture switches abruptly. The band is a soft
# triangle 12% of the frame high that brightens by 14/219 of the luma range (plus sparse thin dashes), so its
# effect on mean luminance is about 1%, and it moves smoothly. The two "tears" only shift pixels sideways (they don't change
# luminance). Every fade lasts at least 0.7 s. No red is used. The script measures this: it computes the
# per-frame mean luma (signalstats YAVG) of the final MP4 and FAILS if any frame-to-frame change exceeds 10%
# of the range, or if more than 3 such transitions fall in any 1 s window.
#
# Audio (synthesised, mono 48 kHz, about -30 dBFS overall): pink-noise tape hiss low-passed at 6 kHz
# (~ -30 dBFS RMS, ducking as the static clears), 50 Hz mains hum with 100/150 Hz harmonics (~ -36 dBFS peak),
# a 110 Hz sawtooth motor whir with a slow wow LFO, low-passed at 700 Hz, and a very quiet C4+G4 sine pad
# under the glow. Fades in over 0.5 s and out over the last 0.8 s.
#
# Usage: scripts/make-tape.sh            (FFMPEG=/path/to/ffmpeg overrides the binary; KEEP_WORK=1 keeps temp files)
# Needs an ffmpeg build with libx264, libvpx-vp9, libopus, the aac encoder, geq and signalstats.
set -euo pipefail

FFMPEG="${FFMPEG:-$HOME/.local/bin/ffmpeg}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT="$REPO_ROOT/apps/web/public/tape"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/make-tape.XXXXXX")"
[ "${KEEP_WORK:-0}" = 1 ] || trap 'rm -rf "$WORK"' EXIT   # KEEP_WORK=1 keeps the intermediates for inspection
mkdir -p "$OUT"

FF=("$FFMPEG" -hide_banner -nostdin -loglevel error -y)
DUR=15
FPS=25
POOL=8              # distinct snow frames, cycled (see "Snow pool" below)
P="mod(floor(N/2),$POOL)"   # snow-frame index inside geq (snow changes every 2nd frame = 12.5 fps)
MAX_BYTES=2500000   # FR-TAPE-001: <= 2.5 MB each

echo "make-tape: work dir $WORK"

# ---------------------------------------------------------------------------------------------------------
# 1. The cassette still (360x640, rendered at 2x and downscaled with area filtering for anti-aliasing).
#    A geq pass writes a "material id" per pixel; lutrgb turns ids into Tape & Lantern colours.
#    Ids: 0 void, 1 shell, 2 rim/window frame, 3 label paper, 4 label stripe (lantern), 5 ruled line,
#         6 ink, 7 masking tape, 8 window, 10 tape pack, 11 hub, 12 hub hole, 13 screw.
# ---------------------------------------------------------------------------------------------------------
U='ld(4)'
V='ld(5)'
stroke() { # a wobbly hand-written line with word gaps: baseline, u-from, u-to, phase
  echo "lt(abs($V-($1+5*sin($U*0.12+$4)*sin($U*0.029+0.6)+2.5*sin($U*0.31+1.3+$4))),2.0+0.7*sin($U*0.07+$4))*between($U,$2,$3)*gt(sin($U*0.052+$4),-0.8)"
}
INK1=$(stroke -6 -215 110 0)
INK2=$(stroke 32 -215 20 2.1)
HX="(($U-190)/11)"; HY="(-($V+2)/11)"; HX2="(($U-190)/8)"; HY2="(-($V+2)/8)"
HEART="lte(pow(pow($HX,2)+pow($HY,2)-1,3)-pow($HX,2)*pow($HY,3),0)*gt(pow(pow($HX2,2)+pow($HY2,2)-1,3)-pow($HX2,2)*pow($HY2,3),0)"
LABEL="if(gt($INK1+$INK2+$HEART,0),6,if(lt($V,-46),4,if(lt(mod($V+66,26),2)*gt($V,-40),5,3)))"
reel() { # centre-x, squared radius of the tape pack, fallback id
  local d="pow(ld(0)-($1),2)+pow(ld(1)-60,2)"
  echo "if(lte($d,36),12,if(lte($d,225),11,if(lte($d,$2),10,$3)))"
}
WINDOW=$(reel -70 1764 "$(reel 70 484 8)")
SCREW="lte(pow(abs(ld(0))-270,2)+pow(abs(ld(1))-135,2),36)"
REST="if(between(ld(0),-134,134)*between(ld(1),11,109),2,if(ld(3),1,if(ld(2),2,0)))"
# 0,1: coords relative to the shell centre; 2: inside the rounded shell; 3: inside the shell minus its rim;
# 4,5: label coords (rotated -1.8 deg, "stuck on by hand"); 6: inside label; 7,8,9: masking-tape strip.
PRE='st(0,X-360);st(1,Y-545);'\
'st(2,lte(pow(max(abs(ld(0))-278,0),2)+pow(max(abs(ld(1))-143,0),2),484));'\
'st(3,lte(pow(max(abs(ld(0))-280,0),2)+pow(max(abs(ld(1))-145,0),2),324));'\
'st(4,ld(0)*cos(0.031)+(ld(1)+72)*sin(0.031));st(5,-ld(0)*sin(0.031)+(ld(1)+72)*cos(0.031));'\
'st(6,lte(abs(ld(4)),250)*lte(abs(ld(5)),66));'\
'st(7,(ld(4)-236)*cos(0.62)+(ld(5)+60)*sin(0.62));st(8,-(ld(4)-236)*sin(0.62)+(ld(5)+60)*cos(0.62));'\
'st(9,lte(abs(ld(7)),42)*lte(abs(ld(8)),12)*ld(2));'
MAT="${PRE}18*(if(ld(9),7,if(ld(6),$LABEL,if($SCREW,13,if(between(ld(0),-130,130)*between(ld(1),15,105),$WINDOW,$REST)))))"
lutc() { # id -> channel value lookup, ids 0..13 in order
  local e="" c="" i=0 v
  for v in "$@"; do e+="if(eq(round(val/18),$i),$v,"; c+=")"; i=$((i + 1)); done
  echo "${e}0${c}"
}
#          void shell rim label stripe ruled ink tape window - pack hub hole screw
LUT_R=$(lutc 11   42    63  237   255    201   46  214  16     0 74   216 23   77)
LUT_G=$(lutc 10   38    58  230   179    191   53  197  14     0 52   210 21   72)
LUT_B=$(lutc 15   51    76  214   71     169   80  151  21     0 38   196 29   89)
"${FF[@]}" -f lavfi -i "color=c=black:s=720x1280:d=1,format=gray,geq=lum='$MAT',format=rgb24,lutrgb=r='$LUT_R':g='$LUT_G':b='$LUT_B',scale=360:640:flags=area" \
  -frames:v 1 "$WORK/cassette.png"

# ---------------------------------------------------------------------------------------------------------
# 2. Picture master (lossless intermediate).
# ---------------------------------------------------------------------------------------------------------
SM() { echo "($1)*($1)*(3-2*($1))"; } # smoothstep of an expression already clipped to 0..1
# UI overhaul (docs/design/ui-brief.md §0.1, 2026-12-04): no code-drawn cassette and no drawn lantern glow in the
# footage. The tape is pure signal now (snow, tracking band, tears, head-switching); the cassette is the photographed
# V1 object in the DOM, and the warmth arrives with the lift (H2), not on the tape. Set K / G back to the old
# expressions to restore the 2026-12-02 cut.
K="0"   # cassette visibility (was: surfaces 2.4-9.6 s)
G="0"   # glow rise / static fall (was: from 9.8 s)
D="(1-0.5*$K)*(1-0.93*$G)"                                        # static density
# Snow: base 0x484848 +- uniform noise; values below 42 read as black so roughly a third of grains are dark.
BLEND_Y="st(0,$K);st(1,$D);st(2,25+(A-25)*ld(0));ld(2)*(1-0.45*ld(1))+ld(1)*clip((B-42)*1.2,0,150)"
BLEND_C="st(0,$K);st(1,$D);st(2,128+(A-128)*ld(0));ld(2)+(B-128)*ld(1)"

# Shared geq prelude: 0 x/W, 1 y/H, 2 plane scale, 3 static density, 5 glow ramp, 6 band, 7 head switch,
# 8 tear, 9 horizontal displacement (pixels in this plane).
PRE2="st(0,X/W);st(1,Y/H);st(2,W/360);st(5,$G);st(3,$D);"\
"st(6,max(0,1-abs(ld(1)-(-0.12+1.24*mod(T,5)/5))/0.06)*ld(3));"\
"st(7,gt(ld(1),0.96)*ld(3));"\
"st(8,between(T,4.2,4.36)+between(T,8.8,8.92));"\
"st(9,ld(2)*(ld(6)*(7+5*sin(ld(1)*140+T*23))+ld(8)*6*sin(ld(1)*25+T*40)+ld(7)*(9+7*sin(Y/ld(2)*0.7+$P*1.3))+ld(3)*0.7*sin(Y/ld(2)*12.9898+$P*78.233)));"
# Glow: 6 = flickering intensity, 7 = halo, 6 then becomes the flame core (a teardrop: taller and narrower upwards).
GLOW="st(6,ld(5)*(1+0.035*sin(2*PI*1.3*T)+0.02*sin(2*PI*2.9*T+1)));"\
"st(7,ld(6)*exp(-(pow((ld(0)-0.5)/0.2,2)+pow((ld(1)-0.645)/0.15,2))));"\
"st(6,ld(6)*exp(-(pow((ld(0)-0.5)/(0.042*(1-0.55*clip((0.66-ld(1))/0.09,0,1))),2)+pow((ld(1)-0.66)/if(lt(ld(1),0.66),0.08,0.04),2))));"
FADE="clip(T/0.7,0,1)*clip((15-T)/0.8,0,1)"
# Band streaks: sparse bright horizontal dashes inside the band, refreshed at 12.5 fps.
STREAKS="55*ld(6)*gt(sin(Y*0.9+$P*0.7)*sin(X*0.045+Y*3.1+$P*2.3),0.55)"
GEQ_Y="${PRE2}st(8,lum(X-ld(9),Y)+14*ld(6)+$STREAKS+16*ld(7));${GLOW}clip(16+(ld(8)*(1-0.35*ld(7))+150*ld(7)+75*ld(6)-16)*$FADE,16,235)"
geq_c() { # plane function, halo target, core target  (#FFB347 halo, #FFD27A core, BT.601 limited range)
  echo "${PRE2}st(8,$1(X-ld(9),Y));${GLOW}st(8,ld(8)+($2-ld(8))*min(1,1.15*ld(7)));st(8,ld(8)+($3-ld(8))*min(1,ld(6)));clip(128+(ld(8)-128)*$FADE,16,240)"
}
GEQ_CB=$(geq_c cb 69 83)
GEQ_CR=$(geq_c cr 169 154)

FINISH="setsar=1,scale=720:1280:flags=bicubic,chromashift=cbh=-2:crh=2:edge=smear,drawgrid=w=4000:h=3:t=1:c=black@0.12,vignette=angle=PI/4.6:eval=init:dither=0,format=yuv420p,setsar=1"

# Snow pool: 8 random 120x320 frames shown at 12.5 fps and cycled (a 0.64 s period, which reads as random
# snow). Every displacement term that varies per frame uses the same index ($P), so a repeated snow frame is
# bit-identical to one 16 frames earlier and H.264 (refs=16) / VP9 can predict it instead of re-coding pure
# noise. Without this, 1.1 Mbit/s H.264 smears the snow into "worms".
POOL_DUR=$(awk -v n=$POOL 'BEGIN { printf "%.2f", n / 12.5 }')
SNOW="format=yuv420p,noise=c0s=100:c0f=t+u:c1s=8:c1f=t+u:c2s=8:c2f=t+u:all_seed=20261202,loop=loop=-1:size=$POOL"

echo "make-tape: rendering picture master (geq, ~1 min)"
"${FF[@]}" \
  -loop 1 -framerate $FPS -t $DUR -i "$WORK/cassette.png" \
  -f lavfi -i "color=c=0x484848:s=120x320:r=12.5:d=$POOL_DUR" \
  -filter_complex "\
[0:v]format=yuv420p,setsar=1[cas];\
[1:v]$SNOW,trim=duration=$DUR,scale=360:640:flags=neighbor,fps=$FPS,setsar=1[snow];\
[cas][snow]blend=c0_expr='$BLEND_Y':c1_expr='$BLEND_C':c2_expr='$BLEND_C':shortest=1,\
geq=lum='$GEQ_Y':cb='$GEQ_CB':cr='$GEQ_CR',$FINISH[v]" \
  -map "[v]" -t $DUR -c:v libx264 -preset veryfast -qp 0 "$WORK/master.mkv"

# ---------------------------------------------------------------------------------------------------------
# 3. Audio master (48 kHz mono WAV).
# ---------------------------------------------------------------------------------------------------------
HISS_VOL="2.4*(1-0.7*$(SM "clip((t-9.8)/3,0,1)"))"
"${FF[@]}" \
  -f lavfi -i "anoisesrc=d=$DUR:c=pink:r=48000:a=0.1:seed=1414" \
  -f lavfi -i "aevalsrc=0.0158*sin(2*PI*50*t)+0.007*sin(2*PI*100*t)+0.005*sin(2*PI*150*t):s=48000:d=$DUR" \
  -f lavfi -i "aevalsrc=0.03*(2*(110*t+0.6*sin(2*PI*0.4*t)-floor(110*t+0.6*sin(2*PI*0.4*t)))-1):s=48000:d=$DUR" \
  -f lavfi -i "aevalsrc=0.006*sin(2*PI*261.63*t)+0.004*sin(2*PI*392*t):s=48000:d=$DUR" \
  -filter_complex "\
[0:a]highpass=f=120,lowpass=f=6000,volume='$HISS_VOL':eval=frame[hiss];\
[1:a]anull[hum];\
[2:a]lowpass=f=700,lowpass=f=700,tremolo=f=0.7:d=0.25,volume='1-0.5*$(SM "clip((t-9.8)/3,0,1)")':eval=frame[whir];\
[3:a]volume='$(SM "clip((t-10)/3,0,1)")':eval=frame[pad];\
[hiss][hum][whir][pad]amix=inputs=4:normalize=0:duration=first,afade=t=in:d=0.5,afade=t=out:st=14.2:d=0.8,aformat=sample_fmts=s16:channel_layouts=mono[a]" \
  -map "[a]" -t $DUR "$WORK/audio.wav"

# ---------------------------------------------------------------------------------------------------------
# 4. Delivery encodes.
# ---------------------------------------------------------------------------------------------------------
echo "make-tape: encoding MP4 (x264 two-pass)"
# 16 reference frames reach back one snow-pool period (level 5.0 is declared only because 4.x caps the DPB at
# 9 frames for 720x1280). Scene-cut detection is off, otherwise x264 sees every new snow frame as a cut and
# spends the budget on I-frames. One keyframe every 12 s (the player only ever seeks to 0).
X264=(-c:v libx264 -preset slow -profile:v high -level:v 5.0 -refs 16 -sc_threshold 0 -pix_fmt yuv420p)
X264_RC=(-g 300 -keyint_min 300 -b:v 1150k -maxrate 1800k -bufsize 3600k)
"${FF[@]}" -i "$WORK/master.mkv" "${X264[@]}" "${X264_RC[@]}" -pass 1 -passlogfile "$WORK/x264" -an -f null /dev/null
"${FF[@]}" -i "$WORK/master.mkv" -i "$WORK/audio.wav" -map 0:v -map 1:a "${X264[@]}" "${X264_RC[@]}" -pass 2 -passlogfile "$WORK/x264" \
  -c:a aac -b:a 64k -ac 1 -ar 48000 -movflags +faststart -t $DUR "$OUT/tape-720x1280.mp4"

echo "make-tape: encoding WebM (VP9 two-pass)"
# Alt-ref frames are off: their temporal noise reduction (ARNR) smooths the snow away.
VP9=(-c:v libvpx-vp9 -b:v 1200k -maxrate 1800k -minrate 300k -row-mt 1 -tile-columns 1 -g 125 -auto-alt-ref 0 -deadline good -pix_fmt yuv420p)
"${FF[@]}" -i "$WORK/master.mkv" "${VP9[@]}" -cpu-used 4 -pass 1 -passlogfile "$WORK/vp9" -an -f null /dev/null
"${FF[@]}" -i "$WORK/master.mkv" -i "$WORK/audio.wav" -map 0:v -map 1:a "${VP9[@]}" -cpu-used 2 -pass 2 -passlogfile "$WORK/vp9" \
  -c:a libopus -b:a 48k -ac 1 -t $DUR "$WORK/tape-opus.webm"
# Opus priming (pre-skip) starts the audio 7 ms before the first VP9 frame, which pushes the declared WebM Duration to
# ~15.008 s. Remux (stream copy: every video frame is bit-identical) with the timestamps moved back by those 7 ms and
# the final 20 ms audio packet (inside the silent fade-out) dropped, so the file declares <= 15.000 s (FR-TAPE-001,
# checked by apps/web/src/components/tape/media.test.ts).
"${FF[@]}" -i "$WORK/tape-opus.webm" -map 0 -c copy -avoid_negative_ts disabled -output_ts_offset -0.007 -t 14.98 \
  "$OUT/tape-720x1280.webm"

echo "make-tape: poster"
# VHS-resolution still (360x640): the LCP image on /t and /demo, ~35 KB (brief §7 phone hero budget)
"${FF[@]}" -ss 6.2 -i "$WORK/master.mkv" -frames:v 1 -vf scale=360:640:flags=area -q:v 6 "$OUT/tape-poster.jpg"

# ---------------------------------------------------------------------------------------------------------
# 5. The offline 3 s loop: snow + band only, band period 3 s so it enters and leaves off-frame (seamless).
# ---------------------------------------------------------------------------------------------------------
echo "make-tape: offline loop"
LOOP_Y="st(0,Y/H);st(6,max(0,1-abs(ld(0)-(-0.12+1.24*T/3))/0.06));st(7,gt(ld(0),0.96));st(9,(W/360)*(ld(6)*(7+5*sin(ld(0)*140+T*23))+ld(7)*(9+7*sin(Y*0.7+$P*1.3))+0.7*sin(Y*12.9898+$P*78.233)));"
"${FF[@]}" -f lavfi -i "color=c=0x484848:s=120x320:r=12.5:d=$POOL_DUR" -filter_complex "\
[0:v]$SNOW,trim=duration=3,scale=360:640:flags=neighbor,fps=$FPS,\
geq=lum='${LOOP_Y}clip(25*0.55+clip((lum(X-ld(9),Y)-42)*1.2,0,150)+14*ld(6)+55*ld(6)*gt(sin(Y*0.9+$P*0.7)*sin(X*0.045+Y*3.1+$P*2.3),0.55)+16*ld(7),16,235)':cb='${LOOP_Y}cb(X-ld(9),Y)':cr='${LOOP_Y}cr(X-ld(9),Y)',\
$FINISH[v]" -map "[v]" -t 3 -c:v libx264 -preset veryfast -qp 0 "$WORK/loop.mkv"
LOOP_RC=(-g 75 -keyint_min 75 -b:v 850k -maxrate 1500k -bufsize 3000k)
"${FF[@]}" -i "$WORK/loop.mkv" "${X264[@]}" "${LOOP_RC[@]}" -pass 1 -passlogfile "$WORK/loop" -an -f null /dev/null
"${FF[@]}" -i "$WORK/loop.mkv" "${X264[@]}" "${LOOP_RC[@]}" -pass 2 -passlogfile "$WORK/loop" \
  -an -movflags +faststart "$OUT/tape-loop-3s.mp4"

# ---------------------------------------------------------------------------------------------------------
# 6. Checks: sizes, durations, flash safety.
# ---------------------------------------------------------------------------------------------------------
fail=0
for f in tape-720x1280.mp4 tape-720x1280.webm; do
  size=$(stat -c %s "$OUT/$f")
  if [ "$size" -gt "$MAX_BYTES" ]; then echo "FAIL: $f is $size bytes (> $MAX_BYTES)"; fail=1; fi
done
for f in tape-720x1280.mp4 tape-720x1280.webm tape-loop-3s.mp4; do
  t=$("$FFMPEG" -hide_banner -nostdin -i "$OUT/$f" -f null - 2>&1 | grep -o 'time=[0-9:.]*' | tail -1)
  echo "decoded $f: $t"
done
ls -l "$OUT"

# Mean luma per frame of the delivered MP4 (what users actually see).
"$FFMPEG" -hide_banner -nostdin -loglevel error -i "$OUT/tape-720x1280.mp4" \
  -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=$WORK/yavg.txt" -f null -
awk -v fps=$FPS '
  /lavfi.signalstats.YAVG=/ { split($0, kv, "="); y[n++] = kv[2] + 0 }
  END {
    max = 0; big = 0; worst = 0
    for (i = 1; i < n; i++) {
      d = y[i] - y[i-1]; if (d < 0) d = -d
      if (d > max) max = d
      flag[i] = (d > 25.5)            # 10% of the 0..255 range
      big += flag[i]
    }
    for (i = 1; i < n; i++) {         # most >10% transitions inside any 1 s window
      c = 0; for (j = i; j < n && j < i + fps; j++) c += flag[j]
      if (c > worst) worst = c
    }
    printf "flash check: %d frames, max frame-to-frame YAVG change %.2f (%.2f%% of range), >10%% transitions %d, worst 1 s window %d\n", n, max, max / 2.55, big, worst
    if (worst > 3 || max > 25.5) exit 1
  }' "$WORK/yavg.txt" || { echo "FAIL: flash budget exceeded"; fail=1; }

exit $fail
