// The 3D cinema seat step, in five formats. The page is light; the theatre itself loads lazily.
export { default as TheatrePage } from './TheatrePage'
export { FORMATS, FORMAT_KEYS, formatConfig, formatKeyOf, pricesFrom } from './config/formats'
export { DEFAULT_4DX_EVENTS } from './effects/fourdxTimeline'
export type { TheatreProps, TheatreMovie, TheatreShow, ChosenSeat, Prices, FormatConfig, FormatKey, FourDXEvent, FourDXProgramme, FourDXScene, FourDXTrack, SideScreenCue } from './types'
