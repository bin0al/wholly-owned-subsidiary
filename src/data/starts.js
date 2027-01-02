// The machines a run can begin with. Each is a floor of belts with one machine on it, so none has a head start.
// A cell is a belt and the way it points, or `machine` and the way that points.
export const STARTS = {
  mower: {
    name: "The Mower",
    does: "Fires left and right, and mends itself.",
    floor: ["v . v . v", "v . v . repairv", "< . > > >", ". . . . .", ". . . . ."],
  },
  edger: {
    name: "The Edger",
    does: "Fires everything out of its right side, in packs of three. Mends nothing.",
    floor: ["v . v . v", "> > > bundle> >", ". . . . .", ". . . . .", ". . . . ."],
  },
  blower: {
    name: "The Leaf Blower",
    does: "Fires everything out of the back, and the protein explodes. Mends nothing.",
    floor: ["v . v . v", "v . fizzv . v", "> > v < <", ". . v . .", ". . v . ."],
  },
  // Its floor is the first one of your last run, as you left it.
  used: {
    name: "The Second-Hand Mower",
    does: "The belts are where you left them last time. The machines were repossessed.",
  },
};
