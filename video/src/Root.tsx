import { Composition } from "remotion";
import { TitleFilm } from "./TitleFilm/TitleFilm";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="TitleFilm"
        component={TitleFilm}
        durationInFrames={414}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
