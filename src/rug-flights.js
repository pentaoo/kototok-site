// Metres in the Blender camera plane, degrees around the rug's own axes.
// The same tracks drive the four mobile portraits and the offline cloth rigs.
function rugFlight(take, i, time) {
  const smooth = t => t * t * (3 - 2 * t);
  const ramp = (t, a, b) => smooth(Math.max(0, Math.min(1, (t - a) / (b - a))));
  const lane = (i - 1.5) * .69;
  if (take === 'arc') {
    // The top rug leads the toss. Each trailing corner peels away a little later.
    const delay = (3 - i) * .052;
    const t = (time - delay) / (1 - delay);
    const lift = 1 - (1 - Math.min(1, t / .49)) ** 2;
    const spread = ramp(t, .11, .87);
    const land = ramp(t, .53, .92);
    const crest = ramp(t, .05, .46) * (1 - land);
    const flick = ramp(t, .71, .88) * (1 - ramp(t, .88, 1));
    return {
      x: (-.76 + 1.02 * lift) * (1 - spread) + lane * spread,
      y: -1.32 + 1.405 * lift + .105 * land + .108 * crest - .018 * flick,
      z: (.245 + .225 * i) * (1 - ramp(time, .64, .94)) + .015 * flick,
      yaw: -24 * (1 - lift) + (12 - 24 * lane) * crest - 2 * flick,
      pitch: 24 * (1 - lift) - 11 * crest + 2 * flick,
      roll: 12 * (1 - spread) - 7 * crest,
      scale: 1 + .53 * (1 - ramp(t, 0, .44)) + .08 * crest,
      curl: .034 * (1 - land) + .069 * crest + .033 * flick,
      lag: -.034 * crest + .012 * flick,
    };
  }

  // A travelling wave: launch the dark edge first, land heels before tips.
  const t = (time - (3 - i) * .113) / .66;
  const lift = 1 - (1 - Math.min(1, t / .54)) ** 2;
  const land = ramp(t, .54, .9);
  const crest = ramp(t, 0, .4) * (1 - land);
  const flick = ramp(t, .68, .85) * (1 - ramp(t, .85, 1));
  return {
    x: lane - .14 * (1 - lift) + .048 * crest,
    y: -1.125 + 1.415 * lift - .10 * land - .032 * flick,
    z: .43 * (1 - ramp(t, .48, .92)) + .009 * flick,
    yaw: -9 * (1 - lift) + 5 * crest - 1.2 * flick,
    pitch: 42 * (1 - lift) - 18 * crest + 1.5 * flick,
    roll: 13 * (1 - lift) + 6 * crest,
    scale: 1,
    curl: .105 * (1 - ramp(t, .08, .62)) + .075 * flick,
    lag: .023 * crest,
  };
}
