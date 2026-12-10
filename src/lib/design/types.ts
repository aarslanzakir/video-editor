// Data model of the Design studio (splash screens, end screens, posters).
// A design is a stack of layers drawn on a canvas; it is saved as a PNG in the media
// library together with this JSON so it can be re-opened and edited later.

export interface Shadow {
  color: string;
  blur: number;
  x: number;
  y: number;
}

interface LayerBase {
  id: string;
  name: string;
  /** top-left corner and size in design pixels (text height is measured, not stored) */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number; // degrees, around the layer centre
  opacity: number; // 0..1
  hidden?: boolean;
  locked?: boolean;
  shadow?: Shadow | null;
}

export interface TextLayer extends LayerBase {
  type: "text";
  text: string;
  font: string; // key from FONT_OPTIONS
  weight: 400 | 700 | 900;
  italic: boolean;
  size: number;
  color: string;
  color2?: string | null; // vertical gradient fill when set
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  stroke?: { color: string; width: number } | null;
  bg?: { color: string; padX: number; padY: number; radius: number } | null;
}

export interface ImageLayer extends LayerBase {
  type: "image";
  mediaId: string;
  fit: "cover" | "contain";
  radius: number;
  mask: "none" | "circle";
  border?: { color: string; width: number } | null;
  flip?: boolean;
}

export type ShapeKind = "rect" | "ellipse" | "triangle" | "star" | "hexagon" | "line" | "ribbon" | "arch";

export interface ShapeLayer extends LayerBase {
  type: "shape";
  shape: ShapeKind;
  fill: string;
  fill2?: string | null; // linear gradient end colour
  angle: number; // gradient angle, degrees
  radius: number; // corner radius for rect
  stroke?: { color: string; width: number } | null;
}

export type IconName =
  | "phone"
  | "whatsapp"
  | "pin"
  | "mail"
  | "globe"
  | "clock"
  | "star"
  | "heart"
  | "check"
  | "bag"
  | "printer"
  | "arrow"
  | "moon"
  | "gift"
  | "camera"
  | "home";

export interface IconLayer extends LayerBase {
  type: "icon";
  icon: IconName;
  color: string;
  strokeWidth: number;
  bg?: string | null; // filled circle behind the icon
}

export type Layer = TextLayer | ImageLayer | ShapeLayer | IconLayer;

export type Pattern = "none" | "dots" | "lines" | "grid" | "stars" | "waves" | "rays" | "confetti" | "party";

export interface DesignBackground {
  color: string;
  color2?: string | null; // gradient when set
  angle: number;
  radial?: boolean;
  mediaId?: string | null; // background photo
  blur: number; // px, photo only
  dim: number; // 0..1 dark overlay over the photo
  pattern: Pattern;
  patternColor: string;
  patternOpacity: number;
  vignette: number; // 0..1
}

export interface Design {
  version: 1;
  name: string;
  width: number;
  height: number;
  background: DesignBackground;
  layers: Layer[]; // index 0 = bottom
}

export type DesignPurpose = "intro" | "outro" | "poster";
