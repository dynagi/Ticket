import { Page } from '../ui/kit'
import ChooseCity from './ChooseCity'
import Lobby from './Lobby'
import MovieDetails from './MovieDetails'
import Movies from './Movies'

const soon = (name: string) => () => (
  <Page>
    <h1 className="font-sora text-3xl font-bold">{name}</h1>
  </Page>
)

export const SCREENS = {
  Lobby,
  ChooseCity,
  Movies,
  MovieDetails,
  Theatres: soon('Theatres'),
  Seats: soon('Seats'),
}
