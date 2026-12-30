// Cosmetic finishes leave the size, mass and inertia of the ball alone.
export const MARBLES=[
  ['Polished steel',0,'#c9deff','#778a9a','#2a3646',.72],
  ['Cherry enamel',3,'#ed231d','#e5452f','#4d0b19',.16],
  ['Lagoon glass',12,'#0ca697','#22cfc9','#083d4a',.26],
  ['Cobalt blue',24,'#1852be','#3987ef','#091963',.21],
  ['Plum agate',36,'#972f96','#ca5acb','#520751',.17],
  ['Black pearl',48,'#101520','#344355','#030411',.22],
  ['Clockmaker’s gold',60,'#ffad21','#ffb522','#713208',.4]
];
export const finishIndex=(choice,total)=>Number.isInteger(choice)&&MARBLES[choice]?.[1]<=total?choice:0;
export const newlyEarned=(before,after)=>MARBLES.findIndex(([,cost])=>cost>before&&cost<=after);
