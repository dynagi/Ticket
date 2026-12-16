import type { ComponentType } from 'react'
import { use3D } from '../nav'
import ChooseCity from './ChooseCity'
import City3D from './City3D'
import Lobby from './Lobby'
import MovieDetails from './MovieDetails'
import Movies from './Movies'
import Movies3D from './Movies3D'
import Seats from './Seats'
import { Theatre2DPage } from '../../features/theatre3d'
import Theatres from './Theatres'
import Theatres3D from './Theatres3D'

/** Panels over a 3D world, or the same step as a plain page where 3D is off or not available. */
const either = (Over3D: ComponentType, Plain: ComponentType) =>
  function Step() {
    return use3D() ? <Over3D /> : <Plain />
  }

export const SCREENS = {
  Lobby,
  ChooseCity: either(City3D, ChooseCity),
  Movies: either(Movies3D, Movies),
  MovieDetails,
  Theatres: either(Theatres3D, Theatres),
  Seats: either(Theatre2DPage, Seats),
}
