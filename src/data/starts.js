// The machines a run can begin with. They all mend. Two fire from one side only, so they have something to hit harder with.
// A cell is a belt and the way it points, or `machine` and the way that points.
export const STARTS = {
  mower: {
    name: "The Mower",
    does: "Fires left and right, and mends itself.",
    floor: ["v . v . v", "v . v . repairv", "< . > > >", ". . . . .", ". . . . ."],
  },
  edger: {
    name: "The Edger",
    does: "Fires everything out of its right side, in packs of three.",
    floor: ["v . v . repairv", "> > > bundle> >", ". . . . .", ". . . . .", ". . . . ."],
  },
  blower: {
    name: "The Leaf Blower",
    does: "Fires everything out of the back, and it finds its own way round to them.",
    floor: ["v . v . v", "v . v . repairv", "> > v < <", ". . brandv . .", ". . v . ."],
  },
  // Its floor is the first one of your last run, as you left it.
  used: {
    name: "The Second-Hand Mower",
    does: "The belts are where you left them last time. Everything was repossessed but the Warranty Desk.",
  },
};
