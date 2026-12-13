// Who may publish a film's trailer. A video is only used when TMDB lists it for that film AND it
// comes from one of these channels AND its title names the film. Channel names can be faked, so the
// list uses YouTube handles, which can't be shared by two channels.
//
// A new film from a studio that isn't here shows up as "rejected: channel not on the list" when you
// run `npm run sync:trailers`. Check that the channel really is the studio's, then add a line.

/** YouTube handle: who they are. */
export const CHANNELS = {
  // Studios and distributors
  '@sonypictures': 'Sony Pictures',
  '@SonyPicturesIndia': 'Sony Pictures India',
  '@SonyPicsUK': 'Sony Pictures UK',
  '@SonyPicturesSG': 'Sony Pictures Singapore',
  '@LionsgateMovies': 'Lionsgate',
  '@lionsgateuk': 'Lionsgate UK',
  '@TheHungerGamesMovies': 'The Hunger Games', // by Lionsgate
  '@LAIKAStudios': 'LAIKA', // made Wildwood
  '@BlackBearUK': 'Black Bear UK', // UK distributor of Wildwood
  '@A24': 'A24',
  '@VVSFilms': 'VVS Films', // Canadian distributor of A24 films
  '@UniversalPictures': 'Universal Pictures',
  '@paramountpictures': 'Paramount Pictures',
  '@ParamountPicturesUK': 'Paramount Pictures UK',
  '@ParamountPicturesAU': 'Paramount Pictures Australia',
  '@paramountpicsphilippines': 'Paramount Pictures International',
  '@AmazonMGMStudios': 'Amazon MGM Studios',
  '@EntertainmentFilmDistributors': 'Entertainment Film Distributors', // UK distributor
  '@WarnerBros': 'Warner Bros.',
  '@warnerbrosuktrailers': 'Warner Bros. UK',
  '@neonrated': 'NEON',
  '@marvel': 'Marvel',
  '@marvelin': 'Marvel India',
  '@Disney': 'Disney',
  '@DisneyStudiosIE': 'Walt Disney Studios Ireland',
  '@AngryBirds': 'Angry Birds', // by Rovio
  '@Netflix': 'Netflix',
  '@NetflixIndiaOfficial': 'Netflix India',
  // Indian producers
  '@WorldOfRamayana': 'World of Ramayana', // the film's own channel, by Prime Focus Studios
  '@SriVenkateswaraCineChitra': 'Sri Venkateswara Cine Chitra', // produced Vrushakarma
  '@MythriMovieMakers': 'Mythri Movie Makers',
  '@WhatNextEnts': 'What Next Entertainments', // produced Itllu Arjuna
  '@BHAVANASTUDIOS': 'Bhavana Studios', // distributes Bouma in Kerala
  '@MaddockFilms': 'Maddock Films',
  '@VriddhiCinemas': 'Vriddhi Cinemas', // produced Dada
  '@RedChilliesEntertainment': 'Red Chillies Entertainment', // produced King
  '@UnFormulaFilms': 'UnFormula Films', // produced Mysaa
  '@neelamproductionsoffl': 'Neelam Productions', // produced Vettuvam
  '@BhansaliMusic': 'Bhansali Music', // label of Bhansali Productions
  // Record labels that release the trailers of the films they hold the music of
  '@VelsMusicInternational': 'Vels Music International', // label of Vels Film International
  '@SonyMusicIndia': 'Sony Music India',
  '@SonyMusicSouthOfficial': 'Sony Music South',
  '@SonyMusicMalayalamOfficial': 'Sony Music Malayalam',
  '@tseries': 'T-Series',
  '@TseriesTelugu': 'T-Series Telugu',
  '@divomusicofficial': 'Divo Music',
}

/** Other names a film goes by in video titles, for when TMDB doesn't list them. TMDB number: names. */
export const ALSO_KNOWN_AS = {
  1641520: ['Donga Naa Koduku'],
  1494621: ['NBK111'],
  1384528: ['O.M'],
}

/** Videos TMDB lacks or ranks badly, found and checked by hand. TMDB number: YouTube keys, best first. They must pass the same checks. */
export const PREFERRED = {
  1765072: ['HvW_N5p1q44'], // A24, the producer, rather than the Canadian distributor
}
