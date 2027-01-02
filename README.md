# MoodWave

![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white) ![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=white)

A listening space that treats mood, sound, and interaction as one experience.

### The Idea

Music discovery often separates playback from the way a listener feels. MoodWave brings mood-based navigation, a persistent player, personal collections and interactive instrument interfaces together into a browser experience with an Express-backed catalog.

### Core Capabilities

- **Mood navigation:** Dedicated chill, focus, energetic, happy, night and sad pages present distinct browsing contexts rather than one generic track list.
- **Continuous playback:** The shared player maintains track identity, playback position and volume preferences, with resumable state across browser navigation.
- **Personal collections:** Favorites, ratings and playlists are managed with browser-side state and account synchronization; the account module handles local and remote state separately.
- **Discovery:** Recommendation ranking uses track metadata and preferences, alongside search and mood-oriented browsing, without claiming a trained recommendation model.
- **Instrument studio:** Separate guitar, piano, tab and practice modules maintain interactive controls while playback and visualization remain independent.

![MoodWave turntable render](public/assets/moodwave-turntable-preview.png)

### System Architecture

![MoodWave system architecture](docs/portfolio-architecture.svg)

```mermaid
flowchart TD
 A["Browser mood views"] --> B
 B["Shared playback and collection state"] --> C
 C["Express catalog and account routes"] --> D
 D["Database and authorized audio"]
```

### Engineering Decisions

The player clamps volume and playback time, and normalizes track identifiers before persisting state. Separating playback from page-level visual effects lets each mood view reuse the same library behavior. The instrument studio is similarly modular; its practice and display logic does not have to be mixed into the general music queue.

### User Journey

A listener can choose a mood, browse the catalog, play an authorized track, mark a favorite and return to the session. The UI can preserve listening preferences while the backend handles catalog/account requests. The tracked turntable preview illustrates the actual 3D asset used by the experience.

### Key Source

- [public/mw-player.js](public/mw-player.js)
- [public/mw-account.js](public/mw-account.js)
- [public/mw-recommend.js](public/mw-recommend.js)
- [server/app.js](server/app.js)
- [docs/GUITAR_STUDIO.md](docs/GUITAR_STUDIO.md)

### Scope and Next Steps

This project is a listening interface, not a music distribution service. Use only locally supplied or otherwise authorized audio. See the [sample attribution notes](public/samples/CREDITS.md) for the repository's sample materials; no rights in third-party music are implied.
