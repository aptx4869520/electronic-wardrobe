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

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// 0.0–1.2 s  hairline grid draws
// 1.2–4.4 s  ten archive pieces fill the grid, counter 01 → 10
// 5.0–6.0 s  grid clears
// 6.0–8.0 s  three pieces compose the Evening Column outfit
// 8.0–10 s   title settles and holds (the last frame is the page poster)
export const TitleFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const gridOut = interpolate(frame, [5 * fps, 5.8 * fps], [1, 0], { ...clamp, easing: ease });
  const composeIn = 6 * fps;
  const titleIn = 8 * fps;

  return (
    <AbsoluteFill style={{ backgroundColor: color.canvas, color: color.ink, fontFamily }}>
      <Header frame={frame} fps={fps} />
      <AbsoluteFill style={{ opacity: gridOut }}>
        <GridLines frame={frame} fps={fps} />
        {garments.map((id, index) => (
          <ArchiveTile key={id} id={id} index={index} frame={frame} fps={fps} />
        ))}
      </AbsoluteFill>
      {frame >= composeIn - fps && <Compose frame={frame - composeIn} fps={fps} titleIn={titleIn - composeIn} />}
      {frame >= titleIn - fps && <Title frame={frame - titleIn} fps={fps} />}
    </AbsoluteFill>
  );
};

const Header: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const revealed = garments.filter((_, i) => frame >= tileStart(i, fps) + 6).length;
  const archiveOpacity = interpolate(frame, [0.2 * fps, 0.8 * fps, 5 * fps, 5.6 * fps], [0, 1, 1, 0], clamp);
  const composeOpacity = interpolate(frame, [6 * fps, 6.6 * fps], [0, 1], clamp);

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
            scale: `1 ${interpolate(frame, [c * 2, c * 2 + 1.1 * fps], [0, 1], { ...clamp, easing: ease })}`,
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
            scale: `${interpolate(frame, [4 + r * 3, 4 + r * 3 + 1.1 * fps], [0, 1], { ...clamp, easing: ease })} 1`,
          }}
        />
      ))}
    </>
  );
};

const tileStart = (index: number, fps: number) => 1.2 * fps + index * 8;

const ArchiveTile: React.FC<{ id: string; index: number; frame: number; fps: number }> = ({
  id,
  index,
  frame,
  fps,
}) => {
  const start = tileStart(index, fps);
  const reveal = interpolate(frame, [start, start + 0.9 * fps], [0, 1], { ...clamp, easing: ease });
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
  const listOut = interpolate(frame, [titleIn - 0.6 * fps, titleIn], [1, 0], clamp);

  return (
    <>
      {outfit.map((piece, i) => {
        const start = i * 6;
        const t = interpolate(frame, [start, start + 1.1 * fps], [0, 1], { ...clamp, easing: ease });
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
          const start = 0.4 * fps + i * 6;
          const t = interpolate(frame, [start, start + 0.9 * fps], [0, 1], { ...clamp, easing: ease });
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
