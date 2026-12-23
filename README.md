# Achievement Customizer

Achievement Customizer is a [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader)
plugin that gives your Steam Deck achievement pop-ups the look and feel of a console unlock.
It styles Steam’s own notification. You can preview an unlock in Quick Access or send a test
through Steam to see it in its in-game position.

![Achievement Customizer presets](assets/store.png)

## Animations that feel like home

Pick the entrance you grew up with. **Xbox One** pops the achievement icon in as a disc in the
middle of the toast, then the banner grows out of it while the text slides up, and it all shrinks
back into the disc when it leaves. **Drop** settles in like on a PlayStation, with a sweep of light
around the icon. There's also Slide, Pop, Bounce, Fade, Flip and **Retro**, a 16-bit text box that
opens in chunky steps.

Every entrance comes with its own matching exit, and they always come in from the nearest edge of
the screen.

## Position

Put toasts in any corner or in the middle of the top or bottom edge. Steam shows all of its
notifications in the same spot, so friend and download notifications move there too.

## Themes

The 13 presets include Xbox, PlayStation, Steam, Nintendo, Gold, Midnight, Sky Day, Sky
Night, Pixel Day, Pixel Night, Cherry Blossom, Halloween and Hoth. Each one brings its own colors, shape
and entrance.

![Pixel Day, Pixel Night, Cherry Blossom, Halloween, Gold and a progress toast](docs/screenshots/themes.png)

Add an animated scene to any theme. **Pixel Day** puts a turning windmill on a grassy hill
under drifting clouds. In **Pixel Night**, smoke rises from a lakeside cabin and light
from its windows ripples across the water.

In **Sky Day**, a distant airliner climbs away from the sun, trailing two fading contrails.
In **Sky Night**, a satellite with blue solar panels crosses the stars and sets behind the
clouds by the moon. Primary and Secondary change the sky colors.

[Watch all four scenes together](docs/screenshots/animated-scenes.mp4) or
[see the native Steam Deck notifications](docs/screenshots/scenes-deck.png).

Cherry Blossom fills the card with flowering branches and drifting petals. Bats and ghosts
move through Halloween’s moonlit graveyard. In Hoth, two X-wings dive toward a walker firing
across the snow. For a quieter effect, try the Sparkles overlay.

## Trophy tiers and progress

Toasts show what share of players have the achievement and turn it into a trophy: gold under 15%,
silver under 50% and bronze for the rest. Platinum is saved for the achievement that completes a
game (100%), like on PlayStation. Every trophy glows in its own metal for as long as its toast is
up: **Trophy Glow** sets how much (Off, Subtle, Classic or Brilliant). Platinum takes the same glow
around its icon on top of the white glow its card always has. Gold also has a light that travels
around its icon; **Icon Light Trace** switches that light off, along with the pass the PlayStation
entrance makes around the icon (platinum keeps its ring). The
achievement icon then turns into its trophy: halfway through a short toast, and about three seconds
in on a longer one, so the trophy never keeps you waiting. You can choose how: it can spin, get eaten from corner
to corner by a swarm of little pixel aliens, get blasted by lasers and blown apart in a pixel explosion
or drown in dripping blood that slowly turns into the colors of its tier. **Show trophy only** skips the icon and shows the trophy right away. You can switch the reveal or the tiers off, and both choices stay put when you switch presets.

The platinum gets its own moment whenever a reveal is on: the toast arrives as usual, then all of
it is pulled into a single point of light (its words, its artwork, and the card itself, crushed
to a line). The point has to hold it all for a couple of seconds, a mass of light heaving against its shell harder and faster, until it bursts and the toast comes back platinum,
with a jewelled platinum chalice growing white-hot out of the light in the middle. The chalice then takes the icon's
place, with a brighter platinum glow. The full celebration lasts at least 12 seconds.
With Reduce Motion, the card fades in and uses your selected duration. When you make progress on an achievement
without unlocking it yet, the toast is labelled **Progress** and shows a progress bar instead of the
description. It keeps its tier's colors and rarity, but only an unlock gets the tier's name and its trophy.

An unlock never waits behind progress. Steam shows one toast at a time, so when an achievement
unlocks, its toast moves ahead of any progress toasts that are still waiting, and progress for that
same achievement is dropped as out of date. A progress toast that is on screen fades out to make
room. If it belongs to another achievement and you had less than 2.5 seconds to read it, it comes
back silently after the unlock. Unlocks never interrupt each other, and with no
unlock waiting a progress toast stays for its whole time.

## Make it yours

![The Achievement Customizer panel in the Quick Access menu](docs/screenshots/quick-access.png)

Everything lives in the Quick Access menu. You can change the primary, secondary, accent, title and
description colors, choose a gradient, solid or glass banner, and tweak the icon shape and border,
corner rounding, glow strength, shine sweep and how long the toast stays on screen.

Under **Colors → Label Border**, choose **Outline** or **Filled** to frame the trophy
label and unlock percentage separately. **Label Border Color** changes both. The default is
**Off**. Save the look as a preset in Achievement Creation to keep it when switching themes.

Select **Preview** to replay the entrance. The five **Test Toasts** buttons below it send
notifications through Steam. Choose **Platinum** to see the celebration. Tests follow your
sound and screenshot settings and stay out of the notification tray.

New installations follow Steam’s **Reduce Motion** setting under Settings › Accessibility.
With Reduce Motion enabled, use **Animate anyway** to restore full animation. Updating keeps
your saved choice.

If a toast ever goes missing, the plugin's log tells you where: every achievement notification
leaves a line as Steam hands it over, as it is shown, as its trophy lands and as it leaves
(`~/homebrew/logs/Achievement Customizer/`, lines starting with `toast #`). Nothing leaves the Deck.

## Achievement Creation

Want a different layout, like the PS3's trophy icon, "You have earned a trophy" on top and a cup next
to the title? Tap **Achievement Creation** in the Quick Access menu to open a full-screen editor with
the toast blown up over a grid. Tap a part (icon, badge, label, title, description or the card
itself) to select it, drag it along the grid with a finger and pinch to make it bigger or smaller.
The sliders below set exact sizes and positions, and you can tap their numbers to type a value, so
everything also works with the controller when your Deck is docked. The badge, label and
description can be hidden. **Reset layout** brings back the standard layout.

From the same page you can:

- rename the line above the title for each tier ("Bronze trophy", "Achievement unlocked" and so on),
- replace the trophy the icon turns into with your own picture, a different one for bronze, silver,
  gold and platinum if you like (PNG, JPG, WebP or GIF up to 1 MB; Trophy Reveal has to be on),
- play your own sound instead of Steam's achievement sound (MP3, OGG or WAV up to 2 MB). It follows
  Steam's own setting for notification sounds and stops when the toast leaves.

### Your own presets

The built-in presets (Xbox, PlayStation, Hoth and the rest) never change. If you tweak anything
while one of them is picked, the preset list shows **Custom** and the built-in one stays exactly as
it was. To keep your version, tap **Save as new preset** in Achievement Creation and give it a name:
it becomes your very own preset, listed in the Quick Access preset menu next to the built-in ones.
While your preset is picked, every change saves into it, and you can rename or delete it there too.
Picking a built-in preset always brings back its original look.

## Screenshot on unlock

Turn on **Screenshot on Unlock** in the Quick Access menu and every unlock saves a picture of your
game with the achievement pop-up on it, named after the game and the achievement, in
`Pictures/Achievement Screenshots`. Steam doesn't let plugins add pictures to its own Media, so they
stay in that folder: open it in Desktop Mode or copy it to your PC. Test toasts take one too, so you
can check it works.

## Compatibility

Works in Game Mode on both the stable and beta versions of SteamOS. If you're on the beta, make sure
Decky Loader is on version 3.3.0 or newer, since older versions can't show any plugins there.

## Installation

The plugin hasn't been reviewed by the Decky plugin team yet, so it isn't in the plugin store. Until
it is, you can install it yourself in a couple of minutes, right from Game Mode. You'll need
[Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) installed first.

### Turn on Developer mode

Open the Quick Access menu, go to the Decky tab and tap the gear icon. Under **General**, switch on
**Developer mode**. A new **Developer** page shows up in the same settings menu, and that's where
both install options live.

### Install from a URL

This is the quickest way, since there's nothing to download yourself.

1. In Decky's settings, open **Developer**.
2. Under **Install Plugin from URL**, enter this address:

   ```
   https://github.com/Hector2242/decky-plugin/releases/latest/download/achievement-customizer.zip
   ```

3. Tap **Install**, then tap **Install** again when Decky asks you to confirm.

### Install from a ZIP file

1. Download `achievement-customizer.zip` from the
   [latest release](https://github.com/Hector2242/decky-plugin/releases/latest). If you grab it on
   another computer, copy it over to your Deck first (the Downloads folder is a good spot).
2. In Decky's settings, open **Developer** and tap **Browse** next to **Install Plugin from ZIP
   File**.
3. Pick the zip, then tap **Install** when Decky asks you to confirm.

Either way, Achievement Customizer shows up in your Decky plugin list a few seconds later, ready to
go.

### Updating

When a new version comes out, install it the same way you installed the first one. If you used the
URL, that's the very same address again, since it always points at the newest release. Decky swaps
the old version out for the new one and your colors and theme stay just the way you left them, so
there's no need to uninstall anything first.

Decky doesn't announce updates for plugins installed this way. If you'd like to hear about new
versions, click **Watch** on the [GitHub repo](https://github.com/Hector2242/decky-plugin) and choose
**Custom → Releases**.

## License

BSD-3-Clause. Built on the [decky-plugin-template](https://github.com/SteamDeckHomebrew/decky-plugin-template),
and the original template license is kept in `LICENSE`.
