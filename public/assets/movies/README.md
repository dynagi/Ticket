# Preview videos for the cinema lobby

Short clips that play inside the posters of Raj Mahal Talkies. Official trailers are separate: see the end of this page.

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

You don't need all ten. A film without a video gets a short teaser made from its own TMDB pictures: a slow camera, moving light and drifting dust. A video that is missing or won't play is replaced by the teaser too.

Use plain file names. A name with `#`, `?`, `%` or an emoji in it won't load.

The videos are not uploaded to GitHub (see `.gitignore`), so they exist only on your computer. Keep a copy somewhere safe.

## What works best

- MP4 with H.264 video. 720p is plenty.
- 8 to 12 seconds and under 5 MB is best for a live site. A long video works too: choose the seconds to show with `parts` (below), and the browser fetches only what it needs.
- Any shape works: the video is cropped to fill the upright poster. Upright clips (2:3 or 9:16) lose the least.
- They always play muted, so the file needs no sound. "Watch trailer" plays the official YouTube trailer with sound.
- Use only clips you have the right to show.

## Give a video to another film

Open `src/config/moviePreviews.ts` and change or add a line:

```ts
{ movieId: 'dune-part-three-1170608', video: '/assets/movies/previews/movie-04.mp4' },
```

- `movieId` is the last part of the film's page address, for example `/cinema/mumbai/movie/dune-part-three-1170608`. The TMDB number alone (`'1170608'`) works too.
- `focus: [0.3, 0.5]` is optional. It keeps that part of the video in view when the sides are cropped: 0 is left or top, 1 is right or bottom.
- `parts: [[96.2, 101.3]]` is optional. It plays only those seconds, shows the poster for a moment, then starts over. List several to play them in turn, with a dissolve between them: `[[6.2, 7.4], [13.3, 14.9]]`.
- `frame: [0, 0.22, 1, 0.49]` is optional. It says where the picture is in a video with black bars or captions: left, top, width and height, each from 0 to 1.
- `screen: { parts: [[0.3, 10.4]], height: 0.36 }` is optional. The same video also plays, muted, on the big screen of the film's own page, cropped to a wide shape. `parts` gives it its own (longer) choice of seconds; leave out long black moments. `height` picks the band of an upright video to show: 0 is the top, 1 the bottom. A widescreen video looks sharper there.
- `poster: '/assets/movies/posters/my-poster.jpg'` is optional. It replaces the TMDB poster; put the picture in `public/assets/movies/posters/`.

There is no limit of ten. Add as many lines as you like.

You can also skip the list: a file named after the film's id or TMDB number, such as `1170608.mp4`, is matched by itself.

A file that no film is matched to is simply not used. It is never given to a film it doesn't belong to.

## Official trailers

`npm run sync:trailers` finds each film's trailer again. Run it when a new trailer comes out; `npm run sync:tmdb` does it too. It asks TMDB which YouTube videos belong to the film, then keeps only those that

1. can be shown on other sites,
2. come from a channel listed in `scripts/trailer-channels.mjs`, and
3. name the film in their title.

The result is `src/data/cinema/generated/trailers.json`: for every film its TMDB number, poster, preview video, trailers with their YouTube key and publisher, its status, and what was turned down and why. The site shows only trailers from this file.

If a studio's trailer is turned down with "channel not on the list", check that the channel is really theirs and add it to `scripts/trailer-channels.mjs`. The same file has `PREFERRED`, for choosing a video by hand.
