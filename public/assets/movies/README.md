# Preview videos for the cinema lobby

Short clips that play inside the floating posters of Raj Mahal Talkies.

## Add your videos

1. Put the files in `public/assets/movies/previews/`.
2. Name them `movie-01.mp4`, `movie-02.mp4`, and so on. Each name is already reserved for one film:

   | File | Film |
   | --- | --- |
   | `movie-01.mp4` | Avengers: Doomsday |
   | `movie-02.mp4` | The Hunger Games: Sunrise on the Reaping |
   | `movie-03.mp4` | Scene |
   | `movie-04.mp4` | Dune: Part Three |
   | `movie-05.mp4` | Wildwood |
   | `movie-06.mp4` | Ramayana: Rise of a Legend |
   | `movie-07.mp4` | You Can See Everything |
   | `movie-08.mp4` | Ghost Soldier |
   | `movie-09.mp4` | Jumanji: Open World |
   | `movie-10.mp4` | King |

3. That's all. With `npm run dev` running, the page refreshes by itself. For the live site, run `npm run build` again.

You don't need all ten. A film without a video keeps its TMDB poster, and so does a film whose video is missing, broken or blocked by the browser.

## What works best

- MP4 with H.264 video, 5 to 7 seconds, looping cleanly.
- 720p is plenty. Aim for under 3 MB each.
- Any shape works: the video is cropped to fill the upright poster. Upright clips (2:3 or 9:16) lose the least.
- They always play muted, so the file needs no sound.
- Use only clips you have the right to show.

## Give a video to another film

Open `src/config/moviePreviews.ts` and change or add a line:

```ts
{ movieId: 'dune-part-three-1170608', video: 'movie-04.mp4' },
```

- `movieId` is the last part of the film's page address, for example `/cinema/mumbai/movie/dune-part-three-1170608`. The TMDB number alone (`'1170608'`) works too.
- `focus: [0.3, 0.5]` is optional. It keeps that part of the video in view when the sides are cropped: 0 is left or top, 1 is right or bottom.
- `poster: 'my-poster.jpg'` is optional. It replaces the TMDB poster; put the picture in `public/assets/movies/posters/`.

There is no limit of ten. Add as many lines as you like.

You can also skip the list: a file named after the film's id or TMDB number, such as `1170608.mp4`, is matched by itself.

A file that no film is matched to is simply not used. It is never given to a film it doesn't belong to.
