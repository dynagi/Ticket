import { Page } from '../ui/kit'

const soon = (name: string) => () => (
  <Page>
    <h1 className="font-sora text-3xl font-bold">{name}</h1>
  </Page>
)

export const SCREENS = {
  Lobby: soon('Lobby'),
  ChooseCity: soon('Choose city'),
  Movies: soon('Movies'),
  MovieDetails: soon('Movie details'),
  Theatres: soon('Theatres'),
  Seats: soon('Seats'),
}
