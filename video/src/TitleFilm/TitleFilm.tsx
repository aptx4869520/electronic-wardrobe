import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { color, fontFamily, garments, grid, headline, label, outfit } from "./tokens";
import {
  canvas,
  clipBox,
  quadTransform,
  sceneBox,
  screenCentre,
  screenQuad,
  screenRect,
  whiteBox,
  type Box,
  type Point,
} from "./screen";

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const FRAME_CENTRE: Point = { x: 960, y: 540 };

// The store becomes the wardrobe (ADR 0034). Seconds:
// 0.0–5.1    a camera move through a quiet Kyoto-style shop, ending in front of a dark monitor
// 5.1–6.0    the monitor wakes
// 6.0–7.8    the shop is drawn into the screen; the camera backs off into an empty white room
// 7.8–10.4   on the screen the shop becomes the archive grid, then the grid clears
// 10.4–12.0  the camera goes into the screen as the Evening Column composes
// 12.0–13.8  title settles and holds (the last frame is the page's after-playback frame)
const T = {
  clipEnd: 122 / 24,
  wake: [5.1, 5.9],
  draw: [6, 7.8],
  enter: [10.4, 12],
  // Screen clock: seconds after the shop has gone into the screen.
  tiles: 0.35,
  gridOut: [2.2, 2.6],
  compose: 2.6,
  title: 3.9,
} as const;

// The camera scale at which the screen, squared up, covers the whole frame.
const COVER = Math.max(1920 / screenRect.width, 1080 / screenRect.height);
// How much the shop is scaled to cover the screen's picture, as the screen's own content.
const STORE_FIT = Math.max(canvas.width / sceneBox.width, canvas.height / sceneBox.height);
const SCENE_CENTRE: Point = { x: sceneBox.left + sceneBox.width / 2, y: sceneBox.top + sceneBox.height / 2 };
const ROOM: Point = { x: whiteBox.left + whiteBox.width / 2, y: whiteBox.top + whiteBox.height * 0.47 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPoint = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
// Zooms read as even when the scale moves geometrically.
const zoom = (a: number, b: number, t: number) => a * Math.pow(b / a, t);
const span = (range: readonly number[]) => [range[0], range[1]];
const boxStyle = (box: Box): React.CSSProperties => ({
  position: "absolute",
  left: box.left,
  top: box.top,
  width: box.width,
  height: box.height,
});

export const TitleFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = frame / fps;
  const at = (range: readonly number[], easing = inOut) => interpolate(s, span(range), [0, 1], { ...clamp, easing });

  const wake = at(T.wake, ease);
  const settle = at([T.clipEnd, T.draw[0]], Easing.linear);
  const draw = at(T.draw);
  const hold = at([T.draw[1], T.enter[0]], Easing.linear);
  const enter = at(T.enter);

  // Camera on the stills: a scale, and the scene point held at the frame's centre.
  const near = lerpPoint(FRAME_CENTRE, screenCentre, 0.3);
  let scale = zoom(1, 1.05, settle);
  let focus = lerpPoint(FRAME_CENTRE, near, settle);
  if (s >= T.draw[0]) {
    scale = zoom(1.05, 0.62, draw);
    focus = lerpPoint(near, ROOM, draw);
  }
  if (s >= T.draw[1]) {
    scale = zoom(0.62, 0.7, hold);
    focus = ROOM;
  }
  if (s >= T.enter[0]) {
    scale = zoom(0.7, COVER, enter);
    focus = lerpPoint(ROOM, screenCentre, Math.min(1, enter * 1.6));
  }
  const toFrame = (p: Point): Point => ({
    x: FRAME_CENTRE.x + (p.x - focus.x) * scale,
    y: FRAME_CENTRE.y + (p.y - focus.y) * scale,
  });
  const camera = `translate(${FRAME_CENTRE.x - focus.x * scale}px, ${FRAME_CENTRE.y - focus.y * scale}px) scale(${scale})`;

  // As the camera reaches the screen it squares up to it.
  const square = interpolate(enter, [0.55, 1], [0, 1], { ...clamp, easing: inOut });
  const rectCorners: Point[] = [
    { x: screenRect.left, y: screenRect.top },
    { x: screenRect.left + screenRect.width, y: screenRect.top },
    { x: screenRect.left + screenRect.width, y: screenRect.top + screenRect.height },
    { x: screenRect.left, y: screenRect.top + screenRect.height },
  ];
  const screenOnFrame = screenQuad.map((p, i) => toFrame(lerpPoint(p, rectCorners[i], square)));
  const clipOut = interpolate(s, [T.clipEnd - 0.2, T.clipEnd], [1, 0], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: color.canvas, color: color.ink, fontFamily, overflow: "hidden" }}>
      {/* The empty white room: only the monitor on its table. */}
      <AbsoluteFill style={{ transformOrigin: "0 0", transform: camera, opacity: square > 0.98 ? 0 : 1 }}>
        <div
          style={{
            position: "absolute",
            left: whiteBox.left - whiteBox.width * 0.1,
            top: whiteBox.top + whiteBox.height * 0.9,
            width: whiteBox.width * 1.2,
            height: whiteBox.height * 0.22,
            background: "radial-gradient(closest-side, rgb(60 50 40 / 22%), rgb(60 50 40 / 0%))",
          }}
        />
        <Img src={staticFile("film/kyoto-white.webp")} style={boxStyle(whiteBox)} />
      </AbsoluteFill>

      {/* The screen, drawn at full size and mapped onto the monitor so it stays sharp up close. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: canvas.width,
          height: canvas.height,
          overflow: "hidden",
          transformOrigin: "0 0",
          transform: quadTransform(canvas.width, canvas.height, screenOnFrame),
        }}
      >
        <ScreenCanvas clock={s - T.draw[1]} fps={fps} />
      </div>

      {s < T.draw[1] && <Store camera={camera} draw={draw} wake={wake} />}

      {/* The opening camera move, ending exactly on the still above. */}
      {clipOut > 0 && (
        <AbsoluteFill style={{ opacity: clipOut }}>
          <OffthreadVideo src={staticFile("film/kyoto-move.mp4")} muted style={boxStyle(clipBox)} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// The shop, on top until it has been drawn into the screen.
const Store: React.FC<{ camera: string; draw: number; wake: number }> = ({ camera, draw, wake }) => {
  // Drawn in: the shop shrinks into the screen and is cut to its outline.
  const shrink = zoom(1, STORE_FIT * (screenRect.width / canvas.width), draw);
  const centre = lerpPoint(SCENE_CENTRE, screenCentre, draw);
  const outer: Point[] = [
    { x: -3000, y: -3000 },
    { x: 4920, y: -3000 },
    { x: 4920, y: 4080 },
    { x: -3000, y: 4080 },
  ];
  const cut = interpolate(draw, [0.3, 1], [0, 1], { ...clamp, easing: inOut });
  const clip = outer
    .map((p, i) => lerpPoint(p, screenQuad[i], cut))
    .map((p) => `${p.x}px ${p.y}px`)
    .join(", ");

  return (
    <AbsoluteFill style={{ transformOrigin: "0 0", transform: camera }}>
      <AbsoluteFill style={{ clipPath: draw > 0 ? `polygon(${clip})` : undefined }}>
        <AbsoluteFill
          style={{
            transformOrigin: "0 0",
            transform: `translate(${centre.x}px, ${centre.y}px) scale(${shrink}) translate(${-SCENE_CENTRE.x}px, ${-SCENE_CENTRE.y}px)`,
            filter: draw > 0 ? `blur(${Math.sin(draw * Math.PI) * 5}px)` : undefined,
          }}
        >
          <StoreScene wake={wake} />
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// The shop still; its monitor wakes to the wordmark.
const StoreScene: React.FC<{ wake?: number }> = ({ wake = 1 }) => (
  <>
    <Img src={staticFile("film/kyoto-close.webp")} style={boxStyle(sceneBox)} />
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: canvas.width,
        height: canvas.height,
        transformOrigin: "0 0",
        transform: quadTransform(canvas.width, canvas.height, screenQuad),
        backgroundColor: color.canvas,
        opacity: wake,
        display: "grid",
        placeItems: "center",
      }}
    >
      <div style={{ ...label, fontSize: 96, letterSpacing: "0.08em", opacity: interpolate(wake, [0.5, 1], [0, 1], clamp) }}>
        E Wardrobe
      </div>
    </div>
  </>
);

// What the monitor shows once the store is inside it: the store, then the archive, then the look.
const ScreenCanvas: React.FC<{ clock: number; fps: number }> = ({ clock, fps }) => {
  const frame = clock * fps;
  const storeOut = interpolate(clock, [T.tiles + 0.2, T.tiles + 1.4], [1, 0], clamp);
  const gridOut = interpolate(clock, span(T.gridOut), [1, 0], { ...clamp, easing: ease });

  return (
    <AbsoluteFill style={{ backgroundColor: color.canvas }}>
      {storeOut > 0 && (
        <AbsoluteFill
          style={{
            opacity: storeOut,
            transformOrigin: "0 0",
            transform: `translate(${canvas.width / 2}px, ${canvas.height / 2}px) scale(${STORE_FIT}) translate(${-SCENE_CENTRE.x}px, ${-SCENE_CENTRE.y}px)`,
          }}
        >
          <StoreScene />
        </AbsoluteFill>
      )}
      {/* The original 1920 × 1080 layout, centred in the taller screen. */}
      <div style={{ position: "absolute", left: 0, top: (canvas.height - 1080) / 2, width: 1920, height: 1080 }}>
        <Header frame={frame} fps={fps} />
        <AbsoluteFill style={{ opacity: gridOut }}>
          <GridLines frame={frame} fps={fps} />
          {garments.map((id, index) => (
            <ArchiveTile key={id} id={id} index={index} frame={frame} fps={fps} />
          ))}
        </AbsoluteFill>
        {clock >= T.compose - 0.5 && (
          <Compose frame={frame - T.compose * fps} fps={fps} titleIn={(T.title - T.compose) * fps} />
        )}
        {clock >= T.title - 0.5 && <Title frame={frame - T.title * fps} fps={fps} />}
      </div>
    </AbsoluteFill>
  );
};

const Header: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const revealed = garments.filter((_, i) => frame >= tileStart(i, fps) + 6).length;
  const archiveOpacity = interpolate(
    frame,
    [T.tiles * fps, (T.tiles + 0.4) * fps, T.gridOut[0] * fps, T.gridOut[1] * fps],
    [0, 1, 1, 0],
    clamp,
  );
  const composeOpacity = interpolate(frame, [T.compose * fps, (T.compose + 0.5) * fps], [0, 1], clamp);

  return (
    <>
      <div style={{ ...label, position: "absolute", left: grid.left, top: 100, opacity: archiveOpacity }}>
        Electronic Wardrobe / Archive
      </div>
      <div
        style={{
          ...label,
          position: "absolute",
          right: grid.left,
          top: 100,
          opacity: archiveOpacity,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        Pieces recorded {String(revealed).padStart(2, "0")} / {String(garments.length).padStart(2, "0")}
      </div>
      <div style={{ ...label, position: "absolute", left: grid.left, top: 100, opacity: composeOpacity }}>
        Electronic Wardrobe / Compose
      </div>
    </>
  );
};

const GridLines: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const step = grid.tileWidth + grid.gap;
  const height = 2 * grid.tileHeight + grid.gap + grid.gap;
  const width = grid.columns * step;
  const half = grid.gap / 2;

  return (
    <>
      {Array.from({ length: grid.columns + 1 }, (_, c) => (
        <div
          key={`v${c}`}
          style={{
            position: "absolute",
            left: grid.left - half + c * step,
            top: grid.top - half,
            width: 1,
            height,
            backgroundColor: color.line,
            transformOrigin: "top",
            scale: `1 ${interpolate(frame, [c * 2, c * 2 + 0.7 * fps], [0, 1], { ...clamp, easing: ease })}`,
          }}
        />
      ))}
      {[0, 1, 2].map((r) => (
        <div
          key={`h${r}`}
          style={{
            position: "absolute",
            left: grid.left - half,
            top: grid.top - half + r * (grid.tileHeight + grid.gap),
            width,
            height: 1,
            backgroundColor: color.line,
            transformOrigin: "left",
            scale: `${interpolate(frame, [4 + r * 3, 4 + r * 3 + 0.7 * fps], [0, 1], { ...clamp, easing: ease })} 1`,
          }}
        />
      ))}
    </>
  );
};

const tileStart = (index: number, fps: number) => T.tiles * fps + index * 4;

const ArchiveTile: React.FC<{ id: string; index: number; frame: number; fps: number }> = ({
  id,
  index,
  frame,
  fps,
}) => {
  const start = tileStart(index, fps);
  const reveal = interpolate(frame, [start, start + 0.7 * fps], [0, 1], { ...clamp, easing: ease });
  const column = index % grid.columns;
  const row = Math.floor(index / grid.columns);

  return (
    <div
      style={{
        position: "absolute",
        left: grid.left + column * (grid.tileWidth + grid.gap),
        top: grid.top + row * (grid.tileHeight + grid.gap),
        width: grid.tileWidth,
        height: grid.tileHeight,
        overflow: "hidden",
        clipPath: `inset(${(1 - reveal) * 100}% 0 0 0)`,
      }}
    >
      <Img
        src={staticFile(`garments/${id}.webp`)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          scale: String(interpolate(reveal, [0, 1], [1.12, 1])),
        }}
      />
    </div>
  );
};

// Cutout placement for the composed outfit, left half of the frame.
const pieces = {
  "column-dress": { left: 250, top: 150, size: 820, z: 1 },
  "structural-tote": { left: 640, top: 470, size: 470, z: 2 },
  "square-toe-boots": { left: 110, top: 600, size: 420, z: 3 },
} as const;

const Compose: React.FC<{ frame: number; fps: number; titleIn: number }> = ({ frame, fps, titleIn }) => {
  // The list yields to the title; the outfit stays as the title's image.
  const listOut = interpolate(frame, [titleIn - 0.4 * fps, titleIn], [1, 0], clamp);

  return (
    <>
      {outfit.map((piece, i) => {
        const start = i * 5;
        const t = interpolate(frame, [start, start + 0.9 * fps], [0, 1], { ...clamp, easing: ease });
        const place = pieces[piece.id];
        return (
          <Img
            key={piece.id}
            src={staticFile(`garments/cutouts/${piece.id}.png`)}
            style={{
              position: "absolute",
              left: place.left,
              top: place.top,
              width: place.size,
              height: place.size,
              objectFit: "contain",
              zIndex: place.z,
              opacity: t,
              translate: `0px ${interpolate(t, [0, 1], [60, 0])}px`,
            }}
          />
        );
      })}
      <div style={{ position: "absolute", left: 1140, top: 300, width: 660, opacity: listOut }}>
        <div style={{ ...label, color: color.muted, marginBottom: 36 }}>Evening Column</div>
        {outfit.map((piece, i) => {
          const start = 0.3 * fps + i * 5;
          const t = interpolate(frame, [start, start + 0.8 * fps], [0, 1], { ...clamp, easing: ease });
          return (
            <div
              key={piece.id}
              style={{
                display: "grid",
                gridTemplateColumns: "72px 1fr auto",
                alignItems: "baseline",
                padding: "30px 0",
                borderTop: `1px solid ${color.line}`,
                opacity: t,
                translate: `0px ${interpolate(t, [0, 1], [24, 0])}px`,
              }}
            >
              <span style={{ ...label, color: color.muted }}>{String(i + 1).padStart(2, "0")}</span>
              <span style={{ fontSize: 46, fontWeight: 500, letterSpacing: "-0.03em" }}>{piece.name}</span>
              <span style={{ ...label, color: color.muted }}>{piece.category}</span>
            </div>
          );
        })}
      </div>
    </>
  );
};

const Title: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const lines = ["Your wardrobe,", "composed."];
  const bar = interpolate(frame, [0.7 * fps, 1.5 * fps], [0, 1], { ...clamp, easing: ease });

  return (
    <div style={{ position: "absolute", left: 1140, top: 380, ...headline, fontSize: 132 }}>
      {lines.map((text, i) => {
        const t = interpolate(frame, [i * 5, i * 5 + 1.1 * fps], [0, 1], { ...clamp, easing: ease });
        return (
          // Each line rises out of its own mask, matching the site's GSAP hero reveal.
          <div key={text} style={{ overflow: "hidden", paddingBottom: "0.08em" }}>
            <div style={{ translate: `0px ${interpolate(t, [0, 1], [110, 0])}%` }}>{text}</div>
          </div>
        );
      })}
      {/* The single accent moment of the film. */}
      <div
        style={{
          marginTop: 36,
          width: 220,
          height: 12,
          backgroundColor: color.accent,
          transformOrigin: "left",
          scale: `${bar} 1`,
        }}
      />
    </div>
  );
};
