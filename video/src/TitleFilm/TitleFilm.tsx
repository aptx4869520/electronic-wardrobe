import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { color, fontFamily, garments, grid, headline, label, outfit } from "./tokens";
import { canvas, quadTransform, sceneBox, screenCentre, screenQuad, screenRect, type Point } from "./screen";

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const FRAME_CENTRE: Point = { x: 960, y: 540 };

// The store becomes the wardrobe (ADR 0034). Seconds:
// 0.0–2.0   the quiet store from the page's hero, the camera drifting in
// 2.0–3.2   a scan line passes; behind it a monitor stands on the stone table
// 3.2–5.2   the camera moves up to the monitor
// 5.2–7.0   the store is drawn into the screen; the camera backs off into an empty white room
// 7.0–9.6   on the screen the store becomes the archive grid, then the grid clears
// 9.6–11.2  the camera goes into the screen as the Evening Column composes
// 11.2–13   title settles and holds (the last frame is the page poster)
const T = {
  scan: [2, 3.2],
  approach: [3.2, 5.2],
  draw: [5.2, 7],
  enter: [9.6, 11.2],
  // Screen clock: seconds after the store has gone into the screen.
  tiles: 0.35,
  gridOut: [2.2, 2.6],
  compose: 2.6,
  title: 3.9,
} as const;

// The camera scale at which the screen, squared up, covers the whole frame.
const COVER = Math.max(1920 / screenRect.width, 1080 / screenRect.height);
// How much the store shrinks to sit in the screen, covering it like the screen's own picture.
const STORE_FIT = Math.max(canvas.width / 1920, canvas.height / sceneBox.height);
const SCENE_CENTRE: Point = { x: 960, y: sceneBox.top + sceneBox.height / 2 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPoint = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
// Zooms read as even when the scale moves geometrically.
const zoom = (a: number, b: number, t: number) => a * Math.pow(b / a, t);
const span = (range: readonly number[]) => [range[0], range[1]];

export const TitleFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = frame / fps;
  const at = (range: readonly number[], easing = inOut) => interpolate(s, span(range), [0, 1], { ...clamp, easing });

  const drift = at([0, T.approach[0]], Easing.linear);
  const approach = at(T.approach);
  const draw = at(T.draw);
  const hold = at([T.draw[1], T.enter[0]], Easing.linear);
  const enter = at(T.enter);

  // Camera: a scale, and the scene point held at the frame's centre.
  const room: Point = { x: 980, y: 600 };
  let scale = zoom(1, 1.08, drift);
  let focus = lerpPoint(FRAME_CENTRE, screenCentre, drift * 0.15);
  if (s >= T.approach[0]) {
    scale = zoom(1.08, 2.2, approach);
    focus = lerpPoint(lerpPoint(FRAME_CENTRE, screenCentre, 0.15), screenCentre, approach);
  }
  if (s >= T.draw[0]) {
    scale = zoom(2.2, 1.25, draw);
    focus = lerpPoint(screenCentre, room, draw);
  }
  if (s >= T.draw[1]) {
    scale = zoom(1.25, 1.4, hold);
    focus = lerpPoint(room, { x: 975, y: 580 }, hold);
  }
  if (s >= T.enter[0]) {
    scale = zoom(1.4, COVER, enter);
    focus = lerpPoint({ x: 975, y: 580 }, screenCentre, Math.min(1, enter * 1.6));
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

  return (
    <AbsoluteFill style={{ backgroundColor: color.canvas, color: color.ink, fontFamily, overflow: "hidden" }}>
      {/* The empty white room: only the monitor on its block. */}
      <AbsoluteFill style={{ transformOrigin: "0 0", transform: camera, opacity: square > 0.98 ? 0 : 1 }}>
        <Img src={staticFile("film/monitor-plinth.webp")} style={sceneStyle} />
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

      {s < T.draw[1] && <Store s={s} camera={camera} draw={draw} />}
    </AbsoluteFill>
  );
};

const sceneStyle: React.CSSProperties = {
  position: "absolute",
  left: 0,
  top: sceneBox.top,
  width: 1920,
  height: sceneBox.height,
};

// The store, on top until it has been drawn into the screen.
const Store: React.FC<{ s: number; camera: string; draw: number }> = ({ s, camera, draw }) => {
  const scan = interpolate(s, span(T.scan), [0, 1], { ...clamp, easing: inOut });
  const line = interpolate(scan, [0, 1], [-4, 1924]);

  // Drawn in: the store shrinks into the screen and is cut to its outline.
  const shrink = zoom(1, STORE_FIT * (screenRect.width / canvas.width), draw);
  const centre = lerpPoint(SCENE_CENTRE, screenCentre, draw);
  const outer: Point[] = [
    { x: -400, y: -400 },
    { x: 2320, y: -400 },
    { x: 2320, y: 1480 },
    { x: -400, y: 1480 },
  ];
  const cut = interpolate(draw, [0.35, 1], [0, 1], clamp);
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
            filter: draw > 0 ? `blur(${Math.sin(draw * Math.PI) * 6}px)` : undefined,
          }}
        >
          <StoreScene />
          {/* Before the scan the store is the page's hero photograph, without the monitor. */}
          <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 0 0 ${line}px)` }}>
            <Img src={staticFile("editorial/quiet-store-hero.webp")} style={{ ...sceneStyle, objectFit: "cover" }} />
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
      {scan > 0 && scan < 1 && (
        <div
          style={{
            position: "absolute",
            left: line - 1,
            top: -200,
            width: 2,
            height: 1480,
            backgroundColor: "#ffffff",
            boxShadow: "0 0 24px 6px rgb(255 255 255 / 55%)",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

// The store with the monitor; its own screen shows the wordmark.
const StoreScene: React.FC = () => (
  <>
    <Img src={staticFile("film/store-monitor.webp")} style={sceneStyle} />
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
        display: "grid",
        placeItems: "center",
      }}
    >
      <div style={{ ...label, fontSize: 120, letterSpacing: "0.04em" }}>E Wardrobe</div>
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
