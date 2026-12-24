# Captain's Wheel

A pretend pirate ship for toddlers. Hold the iPad like a ship's wheel and turn it to steer. The ship, sea and creatures are 3D, with every model built in Blender (see `3d/README.md`). The original 2D game is still in `2d/`.

- **Steer by turning the iPad.** The sea stays level while the iPad tilts, like looking out of a window. You can also spin the wheel with a finger.
- **Something new happens every 10–15 seconds**, and a pirate voice says what it is: jumping dolphins, a shark attack, a volcano eruption, a storm, the Kraken, a giant squid that squirts ink, enemy pirates, a whale, sea turtles, glowing jellyfish, flying fish, an iceberg with penguins, a message in a bottle, a mermaid, a rainbow, or a treasure island to steer into for gold.
- **Fire on the ship!** Flames break out on deck. Tap them to pour a bucket, press the blue **SPLASH!** button (BOOM! turns into it while the ship is burning), or shout "water".
- **Wild weather:** storms, hurricanes that rock the ship, tornadoes to steer around (or get spun around by), and blizzards that pile snow on the deck.
- **Holidays:** in December, Santa flies over dropping presents, the rail gets Christmas lights and the parrot wears a Santa hat. October brings a friendly ghost ship and glowing pumpkins; around Easter, the Easter bunny's island and painted eggs; New Year's and the Fourth of July have fireworks. Add `?holiday=halloween` (or `christmas`, `easter`, `newyear`, `july4`) to the address to try one early.
- **Tap things:** tap the parrot and it talks back in a speech bubble; tap sea creatures and they jump and say hello; tap presents, eggs, pumpkins and bottles to scoop them up.
- **BOOM!** fires the cannon and **ARRR!** blows the horn. Nobody ever loses.
- **Voice orders:** tap 🎤 and shout "fire", "left", "right", "straight" or "arr", or call up a "shark", "squid", "turtles", "jellyfish", "iceberg" and the rest.
- **A parrot in a pirate hat** sits on a perch and squawks along, and a ship's lantern swings as the iPad turns.
- **Pirate voices:** every line is pre-recorded (the captain is Apple's Jamie voice, a little deeper; the parrot is Zoe, pitched up), so it sounds the same on every iPad. The music dips while they talk. 🗣️ switches to the iPad's own voices instead. Anything without a recording falls back to the iPad's speech.
- **A day at sea** lasts five minutes, from blue sky through sunset to a starry night and back.
- A sea shanty and ocean waves play throughout. 🎵 turns the music off.

## Playing on an iPad

1. Lock screen rotation in Control Center, or the picture flips when the wheel turns past 45°.
2. Open the page in Safari, then **Share → Add to Home Screen** so it opens full-screen.
3. Hold the iPad upright, tap **Set sail**, and allow motion (and microphone, for voice orders) when Safari asks.

Turning the iPad and voice orders need the page served over https. If steering feels backwards, tap ⇄. ⚓ straightens the wheel.

## Re-recording the voices

After adding or changing a spoken line, run `python3 tools/make_voices.py` on a Mac with the Jamie (Premium) and Zoe (Premium) voices installed (System Settings → Accessibility → Spoken Content → System voice → Manage Voices). It records only new lines into `voices/` and needs `ffmpeg`. The voices are Apple's, so keep this for personal, non-commercial use.
